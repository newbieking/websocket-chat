import express, { type Express } from 'express'
import cors from 'cors'
import helmet from 'helmet'
import morgan from 'morgan'
import path from 'node:path'
import { config } from './config/index.js'
import { errorHandler, notFound } from './lib/http.js'
import { authRouter } from './auth/routes.js'
import { userRouter } from './user/routes.js'
import { conversationRouter } from './conversation/routes.js'
import { messageRouter } from './message/routes.js'
import { uploadRouter } from './upload/routes.js'

export function createApp(): Express {
  const app = express()

  app.use(helmet())

  // CORS: allow a comma-separated list of origins in CLIENT_ORIGIN.
  // Credentials + a list require reflecting the exact request Origin back
  // (cannot use "*"), so we use a function validator.
  const allowedOrigins = config.clientOrigin.split(',').map((o) => o.trim())
  app.use(
    cors({
      origin: (origin, cb) => {
        // Allow same-origin/no-origin (curl, server-to-server, extensions).
        if (!origin) return cb(null, true)
        if (allowedOrigins.includes(origin)) return cb(null, true)
        return cb(null, false)
      },
      credentials: true,
    }),
  )
  app.use(express.json({ limit: '1mb' }))
  app.use(express.urlencoded({ extended: true }))

  if (config.nodeEnv !== 'test') {
    app.use(morgan(config.nodeEnv === 'development' ? 'dev' : 'combined'))
  }

  // ── Static file serving for local OSS ──────────────────────────────
  // Public assets: allow any origin (no credentials). Mounted before the
  // authed CORS above would be too broad, so we scope it to /files only.
  if (config.storage.driver === 'local') {
    app.use(
      '/files',
      cors({ origin: true, maxAge: 86400 }),
      express.static(path.resolve(config.storage.localDir), {
        maxAge: '7d',
        fallthrough: true,
      }),
    )
  }

  // ── Health ──────────────────────────────────────────────────────────
  app.get('/health', (_req, res) => res.json({ ok: true, ts: Date.now() }))

  // ── API ─────────────────────────────────────────────────────────────
  app.use('/api/auth', authRouter)
  app.use('/api/users', userRouter)
  app.use('/api/conversations', conversationRouter)
  app.use('/api/messages', messageRouter)
  app.use('/api/upload', uploadRouter)

  app.use(notFound)
  app.use(errorHandler)
  return app
}
