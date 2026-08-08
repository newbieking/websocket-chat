import jwt from 'jsonwebtoken'
import crypto from 'node:crypto'
import { config } from '../config/index.js'

// ════════════════════════════════════════════════════════════════════════════
//  AUTH TOKENS
//
//  Strategy: short-lived access token (stateless, validated by signature)
//  + long-lived refresh token stored HASHED in the DB. Refresh tokens are
//  rotated on each use and revocable (logout / password change). Hashing the
//  stored token means a DB leak cannot be replayed.
//
//  IMPORTANT: every token gets a random `jwtid` (jti). Without it, two tokens
//  signed in the same second with the same payload+secret would be byte-identical
//  (JWT `iat` is second-resolution) → identical hash → unique-constraint clash
//  on RefreshToken.tokenHash. jti makes every issued token distinct.
// ════════════════════════════════════════════════════════════════════════════

export interface AccessPayload {
  sub: string // userId
  username: string
}

export function signAccessToken(payload: AccessPayload): string {
  return jwt.sign(payload, config.jwt.accessSecret, {
    expiresIn: config.jwt.accessTtl,
    jwtid: crypto.randomUUID(),
  } as jwt.SignOptions)
}

export function verifyAccessToken(token: string): AccessPayload {
  const decoded = jwt.verify(token, config.jwt.accessSecret)
  return decoded as unknown as AccessPayload
}

export function signRefreshToken(payload: AccessPayload): string {
  return jwt.sign(payload, config.jwt.refreshSecret, {
    expiresIn: config.jwt.refreshTtl,
    jwtid: crypto.randomUUID(),
  } as jwt.SignOptions)
}

export function verifyRefreshToken(token: string): AccessPayload {
  const decoded = jwt.verify(token, config.jwt.refreshSecret)
  return decoded as unknown as AccessPayload
}

// SHA-256 hash for at-rest storage. JWTs are long; a full hash avoids index
// bloat while remaining collision-safe for revocation lookups.
export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex')
}
