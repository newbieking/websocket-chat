import { describe, it, expect } from 'vitest'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { prisma } from '../src/lib/prisma.js'

const app = createApp()

async function register(agent = request(app), creds: { username: string; email: string }) {
  const res = await agent.post('/api/auth/register').send({
    ...creds,
    password: 'pw123456',
    displayName: creds.username,
  })
  return { token: res.body.data.accessToken as string, user: res.body.data.user }
}

describe('conversation + message flow', () => {
  it('opens a 1:1 conversation idempotently', async () => {
    const a = await register(request(app), { username: 'greg', email: 'greg@demo.io' })
    const b = await register(request(app), { username: 'hank', email: 'hank@demo.io' })

    const r1 = await request(app)
      .post('/api/conversations/direct')
      .set('Authorization', `Bearer ${a.token}`)
      .send({ userId: b.user.id })
    expect(r1.status).toBe(201)
    const convId = r1.body.data.id

    // Second call returns the same conversation.
    const r2 = await request(app)
      .post('/api/conversations/direct')
      .set('Authorization', `Bearer ${a.token}`)
      .send({ userId: b.user.id })
    expect(r2.status).toBe(201)
    expect(r2.body.data.id).toBe(convId)
  })

  it('sends messages with monotonic seq + unread increments', async () => {
    const a = await register(request(app), { username: 'ivy', email: 'ivy@demo.io' })
    const b = await register(request(app), { username: 'jade', email: 'jade@demo.io' })

    const conv = await request(app)
      .post('/api/conversations/direct')
      .set('Authorization', `Bearer ${a.token}`)
      .send({ userId: b.user.id })

    const m1 = await request(app)
      .post('/api/messages')
      .set('Authorization', `Bearer ${a.token}`)
      .send({ conversationId: conv.body.data.id, content: 'hello', type: 'text' })
    const m2 = await request(app)
      .post('/api/messages')
      .set('Authorization', `Bearer ${a.token}`)
      .send({ conversationId: conv.body.data.id, content: 'world', type: 'text' })

    expect(m1.body.data.seq).toBe(1)
    expect(m2.body.data.seq).toBe(2)

    // B's unread should be 2.
    const list = await request(app)
      .get('/api/conversations')
      .set('Authorization', `Bearer ${b.token}`)
    expect(list.body.data[0].unreadCount).toBe(2)
  })

  it('is idempotent on clientId (no duplicate message)', async () => {
    const a = await register(request(app), { username: 'kate', email: 'kate@demo.io' })
    const b = await register(request(app), { username: 'liam', email: 'liam@demo.io' })
    const conv = await request(app)
      .post('/api/conversations/direct')
      .set('Authorization', `Bearer ${a.token}`)
      .send({ userId: b.user.id })

    const payload = {
      conversationId: conv.body.data.id,
      content: 'once',
      type: 'text',
      clientId: 'client-key-1',
    }
    const r1 = await request(app)
      .post('/api/messages')
      .set('Authorization', `Bearer ${a.token}`)
      .send(payload)
    const r2 = await request(app)
      .post('/api/messages')
      .set('Authorization', `Bearer ${a.token}`)
      .send(payload)

    expect(r1.status).toBe(201)
    expect(r2.status).toBe(201)
    expect(r1.body.data.id).toBe(r2.body.data.id) // same message returned

    const count = await prisma.message.count({
      where: { conversationId: conv.body.data.id, clientId: 'client-key-1' },
    })
    expect(count).toBe(1)
  })

  it('paginates history newest-first and marks read', async () => {
    const a = await register(request(app), { username: 'mike', email: 'mike@demo.io' })
    const b = await register(request(app), { username: 'nina', email: 'nina@demo.io' })
    const conv = await request(app)
      .post('/api/conversations/direct')
      .set('Authorization', `Bearer ${a.token}`)
      .send({ userId: b.user.id })

    for (let i = 0; i < 5; i++) {
      await request(app)
        .post('/api/messages')
        .set('Authorization', `Bearer ${a.token}`)
        .send({ conversationId: conv.body.data.id, content: `m${i}`, type: 'text' })
    }

    const hist = await request(app)
      .get(`/api/messages/history?conversationId=${conv.body.data.id}&limit=3`)
      .set('Authorization', `Bearer ${b.token}`)
    expect(hist.status).toBe(200)
    expect(hist.body.data.messages).toHaveLength(3)
    expect(hist.body.data.messages[0].seq).toBe(5)
    expect(hist.body.data.hasMore).toBe(true)

    // B reads the conversation.
    const read = await request(app)
      .post(`/api/messages/${conv.body.data.id}/read`)
      .set('Authorization', `Bearer ${b.token}`)
    expect(read.status).toBe(200)
    expect(read.body.data.lastReadSeq).toBe(5)

    const list = await request(app)
      .get('/api/conversations')
      .set('Authorization', `Bearer ${b.token}`)
    expect(list.body.data[0].unreadCount).toBe(0)
  })

  it('sends a voice message and persists duration', async () => {
    const a = await register(request(app), { username: 'rose', email: 'rose@demo.io' })
    const b = await register(request(app), { username: 'sam', email: 'sam@demo.io' })
    const conv = await request(app)
      .post('/api/conversations/direct')
      .set('Authorization', `Bearer ${a.token}`)
      .send({ userId: b.user.id })

    const res = await request(app)
      .post('/api/messages')
      .set('Authorization', `Bearer ${a.token}`)
      .send({
        conversationId: conv.body.data.id,
        content: 'Voice 5s',
        type: 'voice',
        fileName: 'voice-1.webm',
        fileSize: 1024,
        fileUrl: '/uploads/voice/voice-1.webm',
        duration: 5,
      })

    expect(res.status).toBe(201)
    expect(res.body.data.type).toBe('voice')
    expect(res.body.data.duration).toBe(5)
    expect(res.body.data.fileName).toBe('voice-1.webm')
    expect(res.body.data.fileUrl).toBe('/uploads/voice/voice-1.webm')

    // Persisted to DB.
    const db = await prisma.message.findUnique({ where: { id: res.body.data.id } })
    expect(db?.type).toBe('voice')
    expect(db?.duration).toBe(5)
  })

  it('blocks non-members from reading history', async () => {
    const a = await register(request(app), { username: 'oscar', email: 'oscar@demo.io' })
    const b = await register(request(app), { username: 'paul', email: 'paul@demo.io' })
    const c = await register(request(app), { username: 'quinn', email: 'quinn@demo.io' })
    const conv = await request(app)
      .post('/api/conversations/direct')
      .set('Authorization', `Bearer ${a.token}`)
      .send({ userId: b.user.id })

    const res = await request(app)
      .get(`/api/messages/history?conversationId=${conv.body.data.id}`)
      .set('Authorization', `Bearer ${c.token}`)
    expect(res.status).toBe(403)
  })
})
