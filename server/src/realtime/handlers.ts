import type { Server as IOServer } from 'socket.io'
import type { Socket } from 'socket.io'
import { z } from 'zod'
import { sendMessage, markRead } from '../message/service.js'
import { assertMember } from '../conversation/service.js'
import { logger } from '../lib/logger.js'
import { prisma } from '../lib/prisma.js'
import { getUserStatus } from './presence.js'

// ════════════════════════════════════════════════════════════════════════════
//  SOCKET EVENT HANDLERS
//
//  The socket is the primary send path for chat (low latency). It reuses the
//  exact same messageService the REST endpoint uses — persistence + fan-out
//  are identical, so there is one source of truth for message writes.
//  Every handler validates input with zod and checks conversation membership.
// ════════════════════════════════════════════════════════════════════════════

interface AuthedSocket extends Socket {
  userId?: string
  username?: string
}

const typingTimers = new Map<string, NodeJS.Timeout>()

const sendSchema = z.object({
  conversationId: z.string(),
  type: z.enum(['text', 'image', 'file', 'emoji', 'voice']).default('text'),
  content: z.string().max(10000).default(''),
  clientId: z.string().max(64).optional(),
  fileName: z.string().max(255).optional(),
  fileSize: z.number().int().nonnegative().optional(),
  fileUrl: z.string().optional(),
  duration: z.number().int().nonnegative().max(3600).optional(),
})

export function registerHandlers(io: IOServer, socket: AuthedSocket) {
  const userId = socket.userId!

  // ── message:send ────────────────────────────────────────────────────
  // Client sends a message. We persist via the service and ack with the
  // stored message (incl. assigned seq + id). The domain bus handles fan-out.
  socket.on('message:send', async (payload: unknown, ack?: (m: unknown) => void) => {
    try {
      const data = sendSchema.parse(payload)
      const message = await sendMessage({ ...data, senderId: userId })
      ack?.({ ok: true, message })
    } catch (e) {
      logger.warn('message:send failed', e instanceof Error ? e.message : e)
      ack?.({ ok: false, error: e instanceof Error ? e.message : 'failed' })
    }
  })

  // ── message:read ────────────────────────────────────────────────────
  socket.on('message:read', async (conversationId: unknown, ack?: (r: unknown) => void) => {
    try {
      if (typeof conversationId !== 'string') throw new Error('conversationId required')
      const result = await markRead(conversationId, userId)
      ack?.({ ok: true, ...result })
    } catch (e) {
      ack?.({ ok: false, error: e instanceof Error ? e.message : 'failed' })
    }
  })

  // ── typing ──────────────────────────────────────────────────────────
  socket.on('typing', async (payload: unknown) => {
    try {
      const p = z.object({ conversationId: z.string(), isTyping: z.boolean() }).parse(payload)
      await assertMember(p.conversationId, userId)

      // Debounce "stopped" so quick keystrokes don't flicker the indicator.
      const key = `${userId}:${p.conversationId}`
      const existing = typingTimers.get(key)
      if (existing) {
        clearTimeout(existing)
        typingTimers.delete(key)
      }
      if (p.isTyping) {
        socket.to(`conv:${p.conversationId}`).emit('typing', {
          conversationId: p.conversationId,
          userId,
          isTyping: true,
        })
        // Auto-stop after a pause (client usually sends isTyping:false).
        const t = setTimeout(() => {
          typingTimers.delete(key)
          socket.to(`conv:${p.conversationId}`).emit('typing', {
            conversationId: p.conversationId,
            userId,
            isTyping: false,
          })
        }, 5_000)
        typingTimers.set(key, t)
      } else {
        socket.to(`conv:${p.conversationId}`).emit('typing', {
          conversationId: p.conversationId,
          userId,
          isTyping: false,
        })
      }
    } catch {
      /* ignore malformed typing payloads */
    }
  })

  // ── conversation:join ────────────────────────────────────────────────
  // Client joins a conversation room when opening it (for typing/receipts).
  socket.on('conversation:join', async (conversationId: unknown, ack?: (r: unknown) => void) => {
    try {
      if (typeof conversationId !== 'string') throw new Error('conversationId required')
      await assertMember(conversationId, userId)
      socket.join(`conv:${conversationId}`)
      // Mark as read on open.
      await markRead(conversationId, userId)
      ack?.({ ok: true })
    } catch (e) {
      ack?.({ ok: false, error: e instanceof Error ? e.message : 'failed' })
    }
  })

  socket.on('conversation:leave', (conversationId: unknown) => {
    if (typeof conversationId === 'string') socket.leave(`conv:${conversationId}`)
  })

  // ── presence:request ─────────────────────────────────────────────────
  // Client asks for the live status of one or more users.
  socket.on('presence:request', async (userIds: unknown, ack?: (r: unknown) => void) => {
    try {
      const ids = z.array(z.string()).parse(userIds)
      const result: Record<string, string> = {}
      for (const id of ids) result[id] = await getUserStatus(id)
      ack?.(result)
    } catch {
      ack?.({})
    }
  })

  // ── status:set ──────────────────────────────────────────────────────
  socket.on('status:set', async (status: unknown, ack?: (r: unknown) => void) => {
    try {
      const s = z.enum(['online', 'busy', 'away', 'offline']).parse(status)
      await prisma.user.update({ where: { id: userId }, data: { status: s } })
      ack?.({ ok: true })
    } catch (e) {
      ack?.({ ok: false, error: e instanceof Error ? e.message : 'failed' })
    }
  })
}
