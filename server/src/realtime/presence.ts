import { cache } from '../cache/index.js'
import { prisma } from '../lib/prisma.js'
import { logger } from '../lib/logger.js'

// ════════════════════════════════════════════════════════════════════════════
//  PRESENCE & CONNECTION REGISTRY
//
//  Backed by the shared cache (memory in dev, Redis-ready). A user may have
//  multiple sockets (multiple devices/tabs); presence is "online" while at
//  least one socket is connected. We track the socket-id set per user so:
//    • direct message delivery can fan out to all of a user's devices
//    • presence flips to offline only when the LAST socket leaves
//
//  Status (online/busy/away) is a user preference persisted to the DB; the
//  online/offline boolean is derived from the live socket set. A short
//  debounce avoids flapping on quick reconnects.
// ════════════════════════════════════════════════════════════════════════════

const SOCKETS_KEY = (userId: string) => `presence:sockets:${userId}`
const ONLINE_USERS_KEY = 'presence:online' // a Redis SET of userIds
const OFFLINE_DEBOUNCE_MS = 4_000

const debouncers = new Map<string, NodeJS.Timeout>()

export async function addConnection(userId: string, socketId: string): Promise<boolean> {
  await cache.sAdd(SOCKETS_KEY(userId), socketId)
  await cache.sAdd(ONLINE_USERS_KEY, userId)
  const wasFirst = (await cache.sCard(SOCKETS_KEY(userId))) === 1
  return wasFirst
}

// Returns true if this was the user's last socket (=> should go offline).
export async function removeConnection(userId: string, socketId: string): Promise<boolean> {
  await cache.sRem(SOCKETS_KEY(userId), socketId)
  const remaining = await cache.sCard(SOCKETS_KEY(userId))
  if (remaining === 0) {
    // Debounce the offline transition — quick reconnects shouldn't flap.
    return new Promise((resolve) => {
      const existing = debouncers.get(userId)
      if (existing) clearTimeout(existing)
      const t = setTimeout(async () => {
        debouncers.delete(userId)
        const still = await cache.sCard(SOCKETS_KEY(userId))
        if (still === 0) {
          await cache.sRem(ONLINE_USERS_KEY, userId)
          logger.debug(`presence: ${userId} -> offline`)
          resolve(true)
        } else {
          resolve(false)
        }
      }, OFFLINE_DEBOUNCE_MS)
      debouncers.set(userId, t)
    })
  }
  return false
}

export async function getUserStatus(userId: string): Promise<string> {
  const online = await isOnline(userId)
  if (!online) return 'offline'
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { status: true } })
  return user?.status ?? 'online'
}

export async function isOnline(userId: string): Promise<boolean> {
  return (await cache.sCard(SOCKETS_KEY(userId))) > 0
}

export async function getOnlineUserIds(): Promise<string[]> {
  return cache.sMembers(ONLINE_USERS_KEY)
}

// Force-flush any pending offline transition (used on shutdown).
export function flushDebounce(userId: string) {
  const t = debouncers.get(userId)
  if (t) {
    clearTimeout(t)
    debouncers.delete(userId)
  }
}
