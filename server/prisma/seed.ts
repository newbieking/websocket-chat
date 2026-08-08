import bcrypt from 'bcryptjs'
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

// Seed a handful of demo users + a couple of conversations + messages so the
// client has content to render on first run. Safe to re-run (idempotent-ish).
async function main() {
  const users = [
    { username: 'sarah', email: 'sarah@demo.io', displayName: 'Sarah Chen' },
    { username: 'marcus', email: 'marcus@demo.io', displayName: 'Marcus Johnson' },
    { username: 'luna', email: 'luna@demo.io', displayName: 'Luna Park' },
    { username: 'olivia', email: 'olivia@demo.io', displayName: 'Olivia Wang' },
    { username: 'ryan', email: 'ryan@demo.io', displayName: 'Ryan Torres' },
    { username: 'alex', email: 'alex@demo.io', displayName: 'Alex Kim' },
  ]

  const created = []
  for (const u of users) {
    const passwordHash = await bcrypt.hash('password', 10)
    const user = await prisma.user.upsert({
      where: { username: u.username },
      update: {},
      create: { ...u, passwordHash, bio: `Hello, I'm ${u.displayName}.`, status: 'online' },
    })
    created.push(user)
  }

  // Demo account used by the client's "login as demo" button.
  await prisma.user.upsert({
    where: { username: 'demo' },
    update: {},
    create: {
      username: 'demo',
      email: 'demo@im.dev',
      displayName: 'Demo User',
      passwordHash: await bcrypt.hash('demo1234', 10),
      bio: 'Try me out!',
      status: 'online',
    },
  })

  const [me, sarah, marcus] = [created.find((u) => u.username === 'alex')!, ...created.slice(0, 2)]

  // 1:1 conversation alex <-> sarah
  const conv = await prisma.conversation.upsert({
    where: { id: 'seed-conv-1' },
    update: {},
    create: { id: 'seed-conv-1', type: 'chat' },
  })
  await prisma.conversationMember.upsert({
    where: { conversationId_userId: { conversationId: conv.id, userId: me.id } },
    update: {},
    create: { conversationId: conv.id, userId: me.id },
  })
  await prisma.conversationMember.upsert({
    where: { conversationId_userId: { conversationId: conv.id, userId: sarah.id } },
    update: {},
    create: { conversationId: conv.id, userId: sarah.id },
  })

  // A couple of messages in that conversation (with seq assigned manually).
  const now = new Date()
  await prisma.message.upsert({
    where: { conversationId_seq: { conversationId: conv.id, seq: 1 } },
    update: {},
    create: {
      conversationId: conv.id,
      senderId: sarah.id,
      seq: 1,
      type: 'text',
      content: 'Hey! Did you get a chance to review the design proposal?',
      createdAt: new Date(now.getTime() - 20 * 60_000),
    },
  })
  await prisma.message.upsert({
    where: { conversationId_seq: { conversationId: conv.id, seq: 2 } },
    update: {},
    create: {
      conversationId: conv.id,
      senderId: me.id,
      seq: 2,
      type: 'text',
      content: "Yes I did! It looks really clean. I love the new color palette.",
      createdAt: new Date(now.getTime() - 18 * 60_000),
    },
  })
  await prisma.conversation.update({
    where: { id: conv.id },
    data: { seqCounter: 2, lastMessageText: "Yes I did! It looks really clean.", lastMessageAt: now, lastMessageSender: me.id },
  })

  // Group conversation
  const group = await prisma.conversation.upsert({
    where: { id: 'seed-conv-group' },
    update: {},
    create: { id: 'seed-conv-group', type: 'group', name: 'Design Team' },
  })
  for (const u of [me, sarah, marcus]) {
    await prisma.conversationMember.upsert({
      where: { conversationId_userId: { conversationId: group.id, userId: u.id } },
      update: {},
      create: { conversationId: group.id, userId: u.id, role: u.id === me.id ? 'owner' : 'member' },
    })
  }

  console.log('Seed complete. Demo login: demo / demo1234')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
