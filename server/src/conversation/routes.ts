import { Router } from 'express'
import { z } from 'zod'
import { ok, asyncHandler, HttpError } from '../lib/http.js'
import { authenticate } from '../auth/middleware.js'
import {
  listConversations,
  openDirect,
  createGroup,
  getConversation,
  leaveConversation,
} from './service.js'

export const conversationRouter = Router()
conversationRouter.use(authenticate)

// ── GET /conversations ──────────────────────────────────────────────────
conversationRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const list = await listConversations(req.user!.id)
    ok(res, list)
  }),
)

// ── GET /conversations/:id ───────────────────────────────────────────────
conversationRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const conv = await getConversation(req.params.id, req.user!.id)
    ok(res, conv)
  }),
)

// ── POST /conversations/direct  (open or create a 1:1 chat) ──────────────
const directSchema = z.object({ userId: z.string() })
conversationRouter.post(
  '/direct',
  asyncHandler(async (req, res) => {
    const { userId } = directSchema.parse(req.body)
    const conv = await openDirect(req.user!.id, userId)
    ok(res, conv, 201)
  }),
)

// ── POST /conversations/group ────────────────────────────────────────────
const groupSchema = z.object({
  name: z.string().min(1).max(60),
  memberIds: z.array(z.string()).min(1),
})
conversationRouter.post(
  '/group',
  asyncHandler(async (req, res) => {
    const { name, memberIds } = groupSchema.parse(req.body)
    const conv = await createGroup(req.user!.id, name, memberIds)
    ok(res, conv, 201)
  }),
)

// ── DELETE /conversations/:id/leave (leave a group / hide a 1:1 chat) ────
conversationRouter.delete(
  '/:id/leave',
  asyncHandler(async (req, res) => {
    await leaveConversation(req.params.id, req.user!.id)
    ok(res, { ok: true })
  }),
)

// Re-export assertMember so routes can guard message endpoints without
// importing the conversation service directly elsewhere.
export { HttpError }
