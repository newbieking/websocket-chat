import { prisma } from '../lib/prisma.js'
import { HttpError } from '../lib/http.js'
import { bus } from '../lib/events.js'
import type { Conversation, ConversationMember, User } from '@prisma/client'

// ════════════════════════════════════════════════════════════════════════════
//  CONVERSATION SERVICE
//  — list / create / members / open-or-create direct chat
//  All multi-row writes use transactions; membership is enforced everywhere.
// ════════════════════════════════════════════════════════════════════════════

export async function listConversations(userId: string) {
  const members = await prisma.conversationMember.findMany({
    where: { userId },
    include: {
      conversation: {
        include: {
          members: { include: { user: true } },
        },
      },
    },
    orderBy: { conversation: { updatedAt: 'desc' } },
  })

  return members.map((m) => serializeConversation(m.conversation, userId))
}

// Open-or-create a 1:1 conversation between two users. Idempotent: returns the
// existing conversation if both members are already in a `chat` together.
export async function openDirect(userA: string, userB: string) {
  if (userA === userB) throw new HttpError(400, 'Cannot create a chat with yourself')

  // Find conversations where A is a member and that are `chat` type.
  const aMemberships = await prisma.conversationMember.findMany({
    where: { userId: userA, conversation: { type: 'chat' } },
    include: { conversation: { include: { members: { include: { user: true } } } } },
  })
  const existing = aMemberships.find((am) => {
    const ids = am.conversation.members.map((mm) => mm.userId)
    return ids.length === 2 && ids.includes(userB)
  })
  if (existing) return serializeConversation(existing.conversation, userA)

  // Create conversation + members in a single nested create. This avoids the
  // Prisma+SQLite quirk where createMany inside an interactive transaction can
  // intermittently fail the FK check against a parent created moments earlier
  // in the same tx.
  const conv = await prisma.conversation.create({
    data: {
      type: 'chat',
      members: {
        create: [
          { userId: userA, role: 'member' },
          { userId: userB, role: 'member' },
        ],
      },
    },
    include: { members: { include: { user: true } } },
  })

  // Notify the other party so their conversation list refreshes in real time.
  // The creator already has the response; only userB needs the push.
  bus.emit('conversation:updated', { conversationId: conv.id, userIds: [userB] })

  return serializeConversation(conv, userA)
}

export async function createGroup(creatorId: string, name: string, memberIds: string[]) {
  const members = Array.from(new Set([creatorId, ...memberIds]))
  if (members.length < 3) throw new HttpError(400, 'A group needs at least 3 members')

  // Validate that every referenced user exists; otherwise Prisma throws a raw
  // P2003 foreign-key error that leaks to the client.
  const found = await prisma.user.findMany({
    where: { id: { in: members } },
    select: { id: true },
  })
  if (found.length !== members.length) {
    throw new HttpError(400, 'One or more users do not exist')
  }

  const conv = await prisma.conversation.create({
    data: {
      type: 'group',
      name: name.trim(),
      members: {
        create: members.map((userId) => ({
          userId,
          role: userId === creatorId ? 'owner' : 'member',
        })),
      },
    },
    include: { members: { include: { user: true } } },
  })

  // Push the new conversation to every other member so their sidebar updates
  // without a manual refresh. The creator already has it from this response.
  const others = members.filter((id) => id !== creatorId)
  if (others.length) {
    bus.emit('conversation:updated', { conversationId: conv.id, userIds: others })
  }

  return serializeConversation(conv, creatorId)
}

export async function getConversation(conversationId: string, userId: string) {
  const member = await prisma.conversationMember.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
    include: { conversation: { include: { members: { include: { user: true } } } } },
  })
  if (!member) throw new HttpError(403, 'Not a member of this conversation')
  return serializeConversation(member.conversation, userId)
}

// Throws 403 if the user is not a member. Used by message routes.
export async function assertMember(conversationId: string, userId: string) {
  const member = await prisma.conversationMember.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
    select: { id: true, lastReadSeq: true },
  })
  if (!member) throw new HttpError(403, 'Not a member of this conversation')
  return member
}

// Leave a conversation (group). For 1:1 chats this is equivalent to hiding it.
// If the owner leaves, ownership transfers to the longest-tenured remaining
// member. If no members remain, the conversation is deleted (cascades to
// messages + members).
export async function leaveConversation(conversationId: string, userId: string) {
  const member = await prisma.conversationMember.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
    select: { id: true, role: true, conversation: { select: { type: true } } },
  })
  if (!member) throw new HttpError(403, 'Not a member of this conversation')

  await prisma.$transaction(async (tx) => {
    await tx.conversationMember.delete({ where: { id: member.id } })

    const remaining = await tx.conversationMember.findMany({
      where: { conversationId },
      orderBy: { joinedAt: 'asc' },
      select: { id: true, role: true },
    })

    if (remaining.length === 0) {
      // No one left → delete the conversation entirely.
      await tx.conversation.delete({ where: { id: conversationId } })
    } else if (member.role === 'owner') {
      // Promote the earliest joiner to owner.
      await tx.conversationMember.update({
        where: { id: remaining[0].id },
        data: { role: 'owner' },
      })
    }
  })
  return { ok: true }
}

// ── serialization ────────────────────────────────────────────────────────
export function serializeConversation(
  conv: Conversation & { members: (ConversationMember & { user: User })[] },
  userId: string,
) {
  const me = conv.members.find((m) => m.userId === userId)
  const otherMembers = conv.members.filter((m) => m.userId !== userId)

  // For 1:1 chats, surface the "other" user as the contact.
  const contact =
    conv.type === 'chat' && otherMembers[0]
      ? {
          id: otherMembers[0].user.id,
          name: otherMembers[0].user.displayName,
          username: otherMembers[0].user.username,
          avatarUrl: otherMembers[0].user.avatarUrl,
          bio: otherMembers[0].user.bio,
          status: otherMembers[0].user.status,
        }
      : {
          id: conv.id,
          name: conv.name ?? 'Group',
          username: null,
          avatarUrl: conv.avatarUrl,
          bio: null,
          status: 'online',
        }

  return {
    id: conv.id,
    type: conv.type,
    name: conv.name,
    avatarUrl: conv.avatarUrl,
    contact,
    memberCount: conv.members.length,
    members:
      conv.type === 'group'
        ? conv.members.map((m) => ({
            id: m.user.id,
            name: m.user.displayName,
            username: m.user.username,
            avatarUrl: m.user.avatarUrl,
            role: m.role,
            status: m.user.status,
          }))
        : [],
    lastMessage: conv.lastMessageText ?? '',
    lastMessageAt: conv.lastMessageAt?.toISOString() ?? null,
    lastMessageSender: conv.lastMessageSender ?? null,
    unreadCount: me?.unreadCount ?? 0,
    lastReadSeq: me?.lastReadSeq ?? 0,
    updatedAt: conv.updatedAt.toISOString(),
  }
}
