import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { ok, asyncHandler, HttpError } from '../lib/http.js'
import { authenticate } from '../auth/middleware.js'
import { publicUser } from '../auth/routes.js'

export const userRouter = Router()
userRouter.use(authenticate)

// ── GET /users/search?q= ─────────────────────────────────────────────────
userRouter.get(
  '/search',
  asyncHandler(async (req, res) => {
    const q = (req.query.q as string | undefined)?.trim()
    if (!q) return ok(res, [])

    const users = await prisma.user.findMany({
      where: {
        OR: [
          { username: { contains: q } },
          { displayName: { contains: q } },
          { email: { contains: q } },
        ],
        id: { not: req.user!.id },
      },
      take: 20,
    })
    ok(res, users.map(publicUser))
  }),
)

// ── GET /users/me/friends ────────────────────────────────────────────────
userRouter.get(
  '/me/friends',
  asyncHandler(async (req, res) => {
    const friends = await prisma.friendship.findMany({
      where: { userId: req.user!.id },
      include: { friend: true },
    })
    ok(res, friends.map((f) => publicUser(f.friend)))
  }),
)

// ── POST /users/me/friend-requests ───────────────────────────────────────
const requestSchema = z.object({ toId: z.string(), message: z.string().max(200).optional() })
userRouter.post(
  '/me/friend-requests',
  asyncHandler(async (req, res) => {
    const { toId, message } = requestSchema.parse(req.body)
    if (toId === req.user!.id) throw new HttpError(400, 'Cannot friend yourself')

    const target = await prisma.user.findUnique({ where: { id: toId } })
    if (!target) throw new HttpError(404, 'User not found')

    // Already friends?
    const existingFriend = await prisma.friendship.findUnique({
      where: { userId_friendId: { userId: req.user!.id, friendId: toId } },
    })
    if (existingFriend) throw new HttpError(409, 'Already friends')

    // Reverse request already pending? Auto-accept.
    const reverse = await prisma.friendRequest.findFirst({
      where: { fromId: toId, toId: req.user!.id, status: 'pending' },
    })

    await prisma.$transaction(async (tx) => {
      if (reverse) {
        await tx.friendRequest.update({ where: { id: reverse.id }, data: { status: 'accepted' } })
        await tx.friendship.createMany({
          data: [
            { userId: req.user!.id, friendId: toId },
            { userId: toId, friendId: req.user!.id },
          ],
        })
      } else {
        // Upsert pending request (declined → pending is allowed again).
        await tx.friendRequest.upsert({
          where: { fromId_toId_status: { fromId: req.user!.id, toId, status: 'pending' } },
          create: { fromId: req.user!.id, toId, message, status: 'pending' },
          update: { message },
        })
      }
    })

    ok(res, { sent: !reverse, autoAccepted: !!reverse }, 201)
  }),
)

// ── GET /users/me/friend-requests ────────────────────────────────────────
userRouter.get(
  '/me/friend-requests',
  asyncHandler(async (req, res) => {
    const [incoming, outgoing] = await Promise.all([
      prisma.friendRequest.findMany({
        where: { toId: req.user!.id, status: 'pending' },
        include: { from: true },
      }),
      prisma.friendRequest.findMany({
        where: { fromId: req.user!.id, status: 'pending' },
        include: { to: true },
      }),
    ])
    ok(res, {
      incoming: incoming.map((r) => ({ id: r.id, from: publicUser(r.from), message: r.message })),
      outgoing: outgoing.map((r) => ({ id: r.id, to: publicUser(r.to) })),
    })
  }),
)

// ── POST /users/me/friend-requests/:id/accept | /decline ────────────────
userRouter.post(
  '/me/friend-requests/:id/accept',
  asyncHandler(async (req, res) => {
    const fr = await prisma.friendRequest.findUnique({ where: { id: req.params.id } })
    if (!fr || fr.toId !== req.user!.id) throw new HttpError(404, 'Request not found')
    if (fr.status !== 'pending') throw new HttpError(409, 'Request already handled')

    await prisma.$transaction(async (tx) => {
      await tx.friendRequest.update({ where: { id: fr.id }, data: { status: 'accepted' } })
      await tx.friendship.createMany({
        data: [
          { userId: fr.fromId, friendId: fr.toId },
          { userId: fr.toId, friendId: fr.fromId },
        ],
      })
    })
    ok(res, { ok: true })
  }),
)

userRouter.post(
  '/me/friend-requests/:id/decline',
  asyncHandler(async (req, res) => {
    const fr = await prisma.friendRequest.findUnique({ where: { id: req.params.id } })
    if (!fr || fr.toId !== req.user!.id) throw new HttpError(404, 'Request not found')
    await prisma.friendRequest.update({ where: { id: fr.id }, data: { status: 'declined' } })
    ok(res, { ok: true })
  }),
)

// ── PUT /users/me ───────────────────────────────────────────────────────
const updateSchema = z.object({
  displayName: z.string().min(1).max(40).optional(),
  bio: z.string().max(200).optional().nullable(),
  avatarUrl: z.string().url().optional().nullable(),
  status: z.enum(['online', 'offline', 'busy', 'away']).optional(),
})
userRouter.put(
  '/me',
  asyncHandler(async (req, res) => {
    const body = updateSchema.parse(req.body)
    const user = await prisma.user.update({
      where: { id: req.user!.id },
      data: body,
    })
    ok(res, publicUser(user))
  }),
)
