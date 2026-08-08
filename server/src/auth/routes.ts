import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { ok, asyncHandler, HttpError } from '../lib/http.js'
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  hashToken,
} from './jwt.js'
import { authenticate } from './middleware.js'
import { config } from '../config/index.js'

export const authRouter = Router()

const registerSchema = z.object({
  username: z.string().min(3).max(20).regex(/^[a-zA-Z0-9_]+$/),
  email: z.string().email(),
  password: z.string().min(6).max(72),
  displayName: z.string().min(1).max(40).optional(),
})

const loginSchema = z.object({
  // Login accepts username or email in the `login` field.
  login: z.string().min(1),
  password: z.string().min(1),
})

// ── POST /auth/register ──────────────────────────────────────────────────
authRouter.post(
  '/register',
  asyncHandler(async (req, res) => {
    const body = registerSchema.parse(req.body)

    const exists = await prisma.user.findFirst({
      where: { OR: [{ username: body.username }, { email: body.email }] },
      select: { id: true },
    })
    if (exists) throw new HttpError(409, 'Username or email already in use')

    const passwordHash = await bcrypt.hash(body.password, 10)
    const user = await prisma.user.create({
      data: {
        username: body.username,
        email: body.email,
        displayName: body.displayName ?? body.username,
        passwordHash,
      },
    })

    const { accessToken, refreshToken } = await issueTokens(user.id, user.username)
    ok(res, {
      user: publicUser(user),
      accessToken,
      refreshToken,
    }, 201)
  }),
)

// ── POST /auth/login ─────────────────────────────────────────────────────
authRouter.post(
  '/login',
  asyncHandler(async (req, res) => {
    const body = loginSchema.parse(req.body)
    const user = await prisma.user.findFirst({
      where: { OR: [{ username: body.login }, { email: body.login }] },
    })
    if (!user) throw new HttpError(401, 'Invalid credentials')

    const valid = await bcrypt.compare(body.password, user.passwordHash)
    if (!valid) throw new HttpError(401, 'Invalid credentials')

    const { accessToken, refreshToken } = await issueTokens(user.id, user.username)
    ok(res, { user: publicUser(user), accessToken, refreshToken })
  }),
)

// ── POST /auth/refresh ──────────────────────────────────────────────────
// Rotates the refresh token: old one is revoked, a fresh pair is issued.
authRouter.post(
  '/refresh',
  asyncHandler(async (req, res) => {
    const { refreshToken } = req.body ?? {}
    if (!refreshToken || typeof refreshToken !== 'string') {
      throw new HttpError(400, 'refreshToken required')
    }

    let payload
    try {
      payload = verifyRefreshToken(refreshToken)
    } catch {
      throw new HttpError(401, 'Invalid refresh token')
    }

    const stored = await prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(refreshToken) },
    })
    if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
      throw new HttpError(401, 'Refresh token revoked or expired')
    }

    // Revoke the consumed token (rotation) to prevent replay.
    await prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    })

    const tokens = await issueTokens(payload.sub, payload.username)
    ok(res, tokens)
  }),
)

// ── POST /auth/logout ───────────────────────────────────────────────────
authRouter.post(
  '/logout',
  authenticate,
  asyncHandler(async (req, res) => {
    const { refreshToken } = req.body ?? {}
    if (refreshToken && typeof refreshToken === 'string') {
      await prisma.refreshToken.updateMany({
        where: { tokenHash: hashToken(refreshToken), userId: req.user!.id },
        data: { revokedAt: new Date() },
      })
    }
    ok(res, { ok: true })
  }),
)

// ── GET /auth/me ────────────────────────────────────────────────────────
authRouter.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.user!.id } })
    if (!user) throw new HttpError(404, 'User not found')
    ok(res, publicUser(user))
  }),
)

// ── helpers ────────────────────────────────────────────────────────────
async function issueTokens(userId: string, username: string) {
  const payload = { sub: userId, username }
  const accessToken = signAccessToken(payload)
  const refreshToken = signRefreshToken(payload)

  // Persist hashed refresh token for revocation/rotation.
  await prisma.refreshToken.create({
    data: {
      userId,
      tokenHash: hashToken(refreshToken),
      expiresAt: new Date(Date.now() + ttlMs(config.jwt.refreshTtl)),
    },
  })

  return { accessToken, refreshToken }
}

// Parse JWT TTL strings like "7d" / "15m" into milliseconds.
function ttlMs(ttl: string): number {
  const m = /^(\d+)([smhd])$/.exec(ttl.trim())
  if (!m) return 7 * 24 * 60 * 60 * 1000
  const n = Number(m[1])
  const unit = m[2]
  const mult: Record<string, number> = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }
  return n * mult[unit]
}

export function publicUser(u: {
  id: string
  username: string
  email: string
  displayName: string
  avatarUrl: string | null
  bio: string | null
  status: string
}) {
  return {
    id: u.id,
    username: u.username,
    email: u.email,
    displayName: u.displayName,
    avatarUrl: u.avatarUrl,
    bio: u.bio,
    status: u.status,
  }
}
