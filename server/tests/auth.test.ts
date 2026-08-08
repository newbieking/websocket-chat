import { describe, it, expect } from 'vitest'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { prisma } from '../src/lib/prisma.js'

const app = createApp()

describe('auth', () => {
  it('registers a new user and returns tokens', async () => {
    const res = await request(app).post('/api/auth/register').send({
      username: 'alice',
      email: 'alice@demo.io',
      password: 'secret123',
      displayName: 'Alice',
    })
    expect(res.status).toBe(201)
    expect(res.body.ok).toBe(true)
    expect(res.body.data.accessToken).toMatch(/.+\..+\..+/)
    expect(res.body.data.user.username).toBe('alice')
  })

  it('rejects duplicate username', async () => {
    await request(app).post('/api/auth/register').send({
      username: 'bob',
      email: 'bob@demo.io',
      password: 'secret123',
    })
    const res = await request(app).post('/api/auth/register').send({
      username: 'bob',
      email: 'other@demo.io',
      password: 'secret123',
    })
    expect(res.status).toBe(409)
  })

  it('logs in with email or username and issues tokens', async () => {
    await request(app).post('/api/auth/register').send({
      username: 'carol',
      email: 'carol@demo.io',
      password: 'pw123456',
    })
    const byEmail = await request(app).post('/api/auth/login').send({
      login: 'carol@demo.io',
      password: 'pw123456',
    })
    const byUser = await request(app).post('/api/auth/login').send({
      login: 'carol',
      password: 'pw123456',
    })
    expect(byEmail.status).toBe(200)
    expect(byUser.status).toBe(200)
    expect(byEmail.body.data.user.username).toBe('carol')
  })

  it('rejects wrong password', async () => {
    await request(app).post('/api/auth/register').send({
      username: 'dave',
      email: 'dave@demo.io',
      password: 'correctpw',
    })
    const res = await request(app).post('/api/auth/login').send({
      login: 'dave',
      password: 'wrongpw',
    })
    expect(res.status).toBe(401)
  })

  it('refreshes tokens and rotates the old one', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      username: 'erin',
      email: 'erin@demo.io',
      password: 'pw123456',
    })
    const refreshToken = reg.body.data.refreshToken

    const r1 = await request(app).post('/api/auth/refresh').send({ refreshToken })
    expect(r1.status).toBe(200)
    expect(r1.body.data.accessToken).toBeTruthy()

    // Old refresh token must now be revoked.
    const r2 = await request(app).post('/api/auth/refresh').send({ refreshToken })
    expect(r2.status).toBe(401)
  })

  it('protects /me without a token', async () => {
    const res = await request(app).get('/api/auth/me')
    expect(res.status).toBe(401)
  })

  it('returns the current user with a valid token', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      username: 'frank',
      email: 'frank@demo.io',
      password: 'pw123456',
    })
    const token = reg.body.data.accessToken
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)
    expect(res.status).toBe(200)
    expect(res.body.data.username).toBe('frank')
    // ensure prisma is loaded to satisfy import
    expect(prisma).toBeTruthy()
  })
})
