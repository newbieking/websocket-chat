import type { NextFunction, Request, Response } from 'express'
import { verifyAccessToken } from './jwt.js'
import { HttpError } from '../lib/http.js'

// Augment Express Request with the authenticated user.
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: { id: string; username: string }
    }
  }
}

// Required auth: 401 if missing/invalid.
export function authenticate(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) {
    return next(new HttpError(401, 'Missing or invalid Authorization header'))
  }
  const token = header.slice('Bearer '.length).trim()
  try {
    const payload = verifyAccessToken(token)
    req.user = { id: payload.sub, username: payload.username }
    next()
  } catch {
    next(new HttpError(401, 'Invalid or expired token'))
  }
}

// Optional auth: attaches user if token valid, otherwise continues anonymously.
export function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization
  if (header?.startsWith('Bearer ')) {
    try {
      const payload = verifyAccessToken(header.slice('Bearer '.length).trim())
      req.user = { id: payload.sub, username: payload.username }
    } catch {
      /* ignore — anonymous */
    }
  }
  next()
}
