import type { NextFunction, Request, Response } from 'express'
import { ZodError } from 'zod'

export class HttpError extends Error {
  constructor(public status: number, message: string, public details?: unknown) {
    super(message)
  }
}

// Standard envelope: { ok, data?, error? }
export function ok<T>(res: Response, data: T, status = 200) {
  return res.status(status).json({ ok: true, data })
}

export function fail(res: Response, status: number, message: string, details?: unknown) {
  return res.status(status).json({ ok: false, error: { message, details } })
}

// Central error handler. Mounted last in the Express chain.
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) {
    return fail(res, err.status, err.message, err.details)
  }
  if (err instanceof ZodError) {
    return fail(res, 400, 'Validation error', err.flatten())
  }
  // eslint-disable-next-line no-console
  console.error('[unhandled]', err)
  const msg = err instanceof Error ? err.message : 'Internal server error'
  return fail(res, 500, msg)
}

// 404 handler
export function notFound(_req: Request, res: Response) {
  return fail(res, 404, 'Not found')
}

// Wrap async route handlers so rejections reach the error handler.
export const asyncHandler =
  <T extends Request>(fn: (req: T, res: Response, next: NextFunction) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req as T, res, next)).catch(next)
  }
