import { Router } from 'express'
import { z } from 'zod'
import { ok, asyncHandler, HttpError } from '../lib/http.js'
import { authenticate } from '../auth/middleware.js'
import {
  sendMessage,
  getHistory,
  markRead,
  recallMessage,
  deleteForSelf,
  getMedia,
} from './service.js'

export const messageRouter = Router()
messageRouter.use(authenticate)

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

// ── POST /messages ───────────────────────────────────────────────────────
// REST entry; the realtime socket uses the same service function. Either path
// produces identical persistence + fan-out via the domain bus.
messageRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const body = sendSchema.parse(req.body)
    const message = await sendMessage({
      ...body,
      senderId: req.user!.id,
    })
    ok(res, message, 201)
  }),
)

// ── GET /messages/history?conversationId=&beforeSeq=&limit= ─────────────
messageRouter.get(
  '/history',
  asyncHandler(async (req, res) => {
    const conversationId = req.query.conversationId as string
    if (!conversationId) throw new HttpError(400, 'conversationId required')
    const beforeSeq = req.query.beforeSeq ? Number(req.query.beforeSeq) : undefined
    const limit = req.query.limit ? Number(req.query.limit) : undefined
    const result = await getHistory(conversationId, req.user!.id, { beforeSeq, limit })
    ok(res, result)
  }),
)

// ── GET /messages/media?conversationId=&type=image|file ─────────────────
messageRouter.get(
  '/media',
  asyncHandler(async (req, res) => {
    const conversationId = req.query.conversationId as string
    if (!conversationId) throw new HttpError(400, 'conversationId required')
    const type = (req.query.type as 'image' | 'file') ?? 'image'
    const limit = req.query.limit ? Number(req.query.limit) : undefined
    const result = await getMedia(conversationId, req.user!.id, { type, limit })
    ok(res, result)
  }),
)

// ── POST /messages/:id/read ──────────────────────────────────────────────
messageRouter.post(
  '/:id/read',
  asyncHandler(async (req, res) => {
    const result = await markRead(req.params.id, req.user!.id)
    ok(res, result)
  }),
)

// ── POST /messages/:id/recall ────────────────────────────────────────────
messageRouter.post(
  '/:id/recall',
  asyncHandler(async (req, res) => {
    const message = await recallMessage(req.params.id, req.user!.id)
    ok(res, message)
  }),
)

// ── DELETE /messages/:id (delete for self) ───────────────────────────────
messageRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    await deleteForSelf(req.params.id, req.user!.id)
    ok(res, { ok: true })
  }),
)

export { HttpError }
