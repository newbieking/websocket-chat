import type { Server as HttpServer } from 'node:http'
import { Server as IOServer } from 'socket.io'
import type { Socket } from 'socket.io'
import { config } from '../config/index.js'
import { verifyAccessToken } from '../auth/jwt.js'
import { prisma } from '../lib/prisma.js'
import { logger } from '../lib/logger.js'
import { bus } from '../lib/events.js'
import { registerHandlers } from './handlers.js'
import {
  addConnection,
  removeConnection,
  getUserStatus,
  isOnline,
} from './presence.js'

// ════════════════════════════════════════════════════════════════════════════
//  SOCKET.IO SERVER
//
//  Transport: Socket.IO (websocket with HTTP long-poll fallback). It gives
//  us reconnection, rooms, and a clean auth handshake for free — exactly the
//  primitives an IM server needs.
//
//  Auth: clients pass { token } in the handshake auth payload. The middleware
//  verifies the JWT access token; sockets without a valid token are rejected.
//
//  Rooms: each user joins `user:<id>` (for direct delivery of DMs + presence
//  updates). On viewing a conversation the client joins `conv:<id>` so group
//  typing / receipts can be scoped per conversation.
// ════════════════════════════════════════════════════════════════════════════

interface ServerSocket extends Socket {
  userId?: string
  username?: string
}

export function createSocketServer(httpServer: HttpServer) {
  const allowedOrigins = config.clientOrigin.split(',').map((o) => o.trim())
  const io = new IOServer(httpServer, {
    cors: {
      origin: (origin, cb) => {
        // No origin = same-origin / server-side — allow.
        if (!origin || allowedOrigins.includes(origin)) return cb(null, true)
        return cb(new Error(`Origin ${origin} not allowed`), false)
      },
      credentials: true,
    },
    pingInterval: 20_000,
    pingTimeout: 40_000,
  })

  // ── Auth handshake ──────────────────────────────────────────────────
  io.use(async (socket: ServerSocket, next) => {
    const token = (socket.handshake.auth as { token?: string })?.token
    if (!token) return next(new Error('auth_required'))

    try {
      const payload = verifyAccessToken(token)
      socket.userId = payload.sub
      socket.username = payload.username
      next()
    } catch {
      next(new Error('auth_invalid'))
    }
  })

  io.on('connection', async (socket: ServerSocket) => {
    const userId = socket.userId!
    const username = socket.username!
    logger.info(`socket connected: ${username} (${socket.id})`)

    // Personal room for direct delivery + presence.
    socket.join(`user:${userId}`)

    const wasFirst = await addConnection(userId, socket.id)
    if (wasFirst) {
      // Just came online — notify friends/conversations.
      const status = await getUserStatus(userId)
      broadcastPresence(userId, status, io)
    }

    // Load the user's conversations and auto-join their rooms so messages
    // reach them even without an explicit "join" (mobile background tabs).
    const memberships = await prisma.conversationMember.findMany({
      where: { userId },
      select: { conversationId: true },
    })
    for (const m of memberships) socket.join(`conv:${m.conversationId}`)

    registerHandlers(io, socket)

    socket.on('disconnect', async () => {
      logger.debug(`socket disconnected: ${username} (${socket.id})`)
      const wentOffline = await removeConnection(userId, socket.id)
      if (wentOffline) {
        broadcastPresence(userId, 'offline', io)
      }
    })
  })

  // ── Wire domain events → socket fan-out ──────────────────────────────
  bus.on('message:created', ({ message, recipientIds }) => {
    // Deliver to each recipient's personal room (all their devices).
    for (const uid of recipientIds) {
      io.to(`user:${uid}`).emit('message:new', message)
    }
    // Also notify the conversation room (for typing/receipts of others).
    io.to(`conv:${message.conversationId}`).emit('message:broadcast', message)
  })

  bus.on('conversation:updated', ({ conversationId, userIds }) => {
    for (const uid of userIds) io.to(`user:${uid}`).emit('conversation:updated', { conversationId })
  })

  bus.on('message:read', ({ conversationId, userId, lastReadSeq, recipientIds }) => {
    io.to(`conv:${conversationId}`).emit('message:read', {
      conversationId,
      userId,
      lastReadSeq,
    })
    // Also poke recipients' personal rooms in case they're not in the conv room.
    for (const uid of recipientIds) {
      io.to(`user:${uid}`).emit('message:read', { conversationId, userId, lastReadSeq })
    }
  })

  bus.on('presence:update', ({ userId, status }) => {
    broadcastPresence(userId, status, io)
  })

  return io
}

// Tell everyone who cares about this user's presence. We notify members of
// the user's conversations (cheap enough; presence changes are infrequent).
async function broadcastPresence(userId: string, status: string, io: IOServer) {
  const myConvos = await prisma.conversationMember.findMany({
    where: { userId },
    select: { conversationId: true },
  })
  if (!myConvos.length) return
  const others = await prisma.conversationMember.findMany({
    where: {
      conversationId: { in: myConvos.map((c) => c.conversationId) },
      userId: { not: userId },
    },
    select: { userId: true },
    distinct: ['userId'],
  })
  const payload = { userId, status, online: status !== 'offline' }
  for (const m of others) io.to(`user:${m.userId}`).emit('presence:update', payload)
}

export { isOnline }
