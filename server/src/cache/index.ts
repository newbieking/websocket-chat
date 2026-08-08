import { config } from '../config/index.js'

// ════════════════════════════════════════════════════════════════════════════
//  CACHE DESIGN
//
//  A minimal interface matching the subset of Redis primitives this app
//  needs. The default `memory` driver runs in-process for zero-dependency
//  dev. Swapping in Redis only requires implementing this interface with
//  ioredis — call sites don't change. Used for: presence, online users,
//  rate limiting, idempotency buckets, and short-lived caches.
//
//  Why not just use a Map in presence.ts? Centralising here keeps the
//  persistence boundary explicit and makes the Redis upgrade path obvious.
// ════════════════════════════════════════════════════════════════════════════

export interface Cache {
  get(key: string): Promise<string | null>
  set(key: string, value: string, ttlSeconds?: number): Promise<void>
  del(key: string): Promise<void>
  incr(key: string): Promise<number>
  // Set operations for presence (online sockets per user, etc.)
  sAdd(key: string, ...members: string[]): Promise<number>
  sRem(key: string, ...members: string[]): Promise<number>
  sMembers(key: string): Promise<string[]>
  sCard(key: string): Promise<number>
  expire(key: string, ttlSeconds: number): Promise<void>
}

// ── In-memory driver ──────────────────────────────────────────────────────
class MemoryCache implements Cache {
  private store = new Map<string, string>()
  private sets = new Map<string, Set<string>>()
  private expirers = new Map<string, NodeJS.Timeout>()

  private touchExpiry(key: string, ttl: number) {
    const existing = this.expirers.get(key)
    if (existing) clearTimeout(existing)
    this.expirers.set(
      key,
      setTimeout(() => {
        this.store.delete(key)
        this.sets.delete(key)
        this.expirers.delete(key)
      }, ttl * 1000),
    )
  }

  async get(key: string) {
    return this.store.get(key) ?? null
  }
  async set(key: string, value: string, ttl?: number) {
    this.store.set(key, value)
    if (ttl) this.touchExpiry(key, ttl)
  }
  async del(key: string) {
    this.store.delete(key)
    this.sets.delete(key)
  }
  async incr(key: string) {
    const n = Number(this.store.get(key) ?? '0') + 1
    this.store.set(key, String(n))
    return n
  }
  async sAdd(key: string, ...members: string[]) {
    let set = this.sets.get(key)
    if (!set) {
      set = new Set()
      this.sets.set(key, set)
    }
    let added = 0
    for (const m of members) if (!set.has(m)) {
      set.add(m)
      added++
    }
    return added
  }
  async sRem(key: string, ...members: string[]) {
    const set = this.sets.get(key)
    if (!set) return 0
    let removed = 0
    for (const m of members) if (set.delete(m)) removed++
    return removed
  }
  async sMembers(key: string) {
    return Array.from(this.sets.get(key) ?? [])
  }
  async sCard(key: string) {
    return this.sets.get(key)?.size ?? 0
  }
  async expire(key: string, ttl: number) {
    this.touchExpiry(key, ttl)
  }
}

// ── Redis driver (stub) ───────────────────────────────────────────────────
// Drop-in target. Implement with ioredis in production:
//
//   import Redis from 'ioredis'
//   class RedisCache implements Cache { ... }
//
class RedisCache implements Cache {
  constructor() {
    throw new Error(
      'Redis cache driver not configured. Set CACHE_DRIVER=memory or implement src/cache/redis.ts',
    )
  }
  async get(): Promise<string | null> { return null }
  async set(): Promise<void> {}
  async del(): Promise<void> {}
  async incr(): Promise<number> { return 0 }
  async sAdd(): Promise<number> { return 0 }
  async sRem(): Promise<number> { return 0 }
  async sMembers(): Promise<string[]> { return [] }
  async sCard(): Promise<number> { return 0 }
  async expire(): Promise<void> {}
}

export function createCache(): Cache {
  switch (config.cache.driver) {
    case 'redis':
      return new RedisCache()
    case 'memory':
    default:
      return new MemoryCache()
  }
}

export const cache = createCache()
