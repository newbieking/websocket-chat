import { beforeEach } from 'vitest'
import { prisma } from '../src/lib/prisma.js'

// Wipe data between tests for isolation. Order matters for FK constraints.
const TABLES = [
  'MessageRead',
  'Message',
  'ConversationMember',
  'Conversation',
  'FriendRequest',
  'Friendship',
  'RefreshToken',
  'User',
]

beforeEach(async () => {
  for (const t of TABLES) {
    // @ts-expect-error dynamic table name
    await prisma[t].deleteMany()
  }
})
