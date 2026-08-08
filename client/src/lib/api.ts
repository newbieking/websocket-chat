import type {
  AuthResponse,
  Conversation,
  HistoryPage,
  MediaPage,
  Message,
  StoredFile,
  User,
} from '../types'

// ════════════════════════════════════════════════════════════════════════════
//  API CLIENT
//
//  A tiny fetch wrapper that:
//   • adds the Bearer access token to every request
//   • on 401, transparently refreshes once (rotates the refresh token) and
//     retries the original request
//   • unwraps the { ok, data, error } envelope and throws on non-2xx
//
//  Token persistence lives in AuthContext; this module reads/writes via the
//  injected getters so the refresh logic stays decoupled from React state.
// ════════════════════════════════════════════════════════════════════════════

const BASE = '/api'

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown,
  ) {
    super(message)
  }
}

interface TokenStore {
  getAccessToken(): string | null
  getRefreshToken(): string | null
  setTokens(access: string, refresh: string): void
  clear(): void
}

let tokenStore: TokenStore = {
  getAccessToken: () => localStorage.getItem('accessToken'),
  getRefreshToken: () => localStorage.getItem('refreshToken'),
  setTokens: (a, r) => {
    localStorage.setItem('accessToken', a)
    localStorage.setItem('refreshToken', r)
  },
  clear: () => {
    localStorage.removeItem('accessToken')
    localStorage.removeItem('refreshToken')
  },
}

export function configureTokenStore(store: TokenStore) {
  tokenStore = store
}

// Single-flight refresh: concurrent 401s share one refresh promise.
let refreshPromise: Promise<string> | null = null

async function doRefresh(): Promise<string> {
  const refreshToken = tokenStore.getRefreshToken()
  if (!refreshToken) throw new ApiError(401, 'No refresh token')

  const res = await fetch(`${BASE}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  })
  if (!res.ok) {
    tokenStore.clear()
    throw new ApiError(401, 'Session expired')
  }
  const body = await res.json()
  tokenStore.setTokens(body.data.accessToken, body.data.refreshToken)
  return body.data.accessToken as string
}

async function refreshAccessToken(): Promise<string> {
  if (!refreshPromise) {
    refreshPromise = doRefresh().finally(() => {
      refreshPromise = null
    })
  }
  return refreshPromise
}

export let onAuthExpired: (() => void) | undefined

export function setOnAuthExpired(cb: (() => void) | undefined) {
  onAuthExpired = cb
}

async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const doFetch = async (token: string | null): Promise<Response> => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string>),
    }
    if (token) headers['Authorization'] = `Bearer ${token}`
    return fetch(`${BASE}${path}`, { ...options, headers })
  }

  let res = await doFetch(tokenStore.getAccessToken())

  // 401 → refresh once, retry. If refresh fails, surface to the caller.
  if (res.status === 401) {
    try {
      const newToken = await refreshAccessToken()
      res = await doFetch(newToken)
    } catch {
      onAuthExpired?.()
      throw new ApiError(401, 'Session expired')
    }
  }

  const body = await res.json().catch(() => ({ ok: false, error: { message: res.statusText } }))
  if (!res.ok || body.ok === false) {
    const msg = body?.error?.message ?? 'Request failed'
    throw new ApiError(res.status, msg, body?.error?.details)
  }
  return body.data as T
}

// ── Auth ─────────────────────────────────────────────────────────────────
export const api = {
  register: (payload: { username: string; email: string; password: string; displayName?: string }) =>
    request<AuthResponse>('/auth/register', { method: 'POST', body: JSON.stringify(payload) }),

  login: (login: string, password: string) =>
    request<AuthResponse>('/auth/login', { method: 'POST', body: JSON.stringify({ login, password }) }),

  logout: async () => {
    try {
      await request('/auth/logout', { method: 'POST' })
    } finally {
      tokenStore.clear()
    }
  },

  me: () => request<User>('/users/me'),

  // ── Users / friends ────────────────────────────────────────────────────
  searchUsers: (q: string) => request<User[]>(`/users/search?q=${encodeURIComponent(q)}`),
  getFriends: () => request<User[]>('/users/me/friends'),
  getFriendRequests: () =>
    request<{ incoming: { id: string; from: User; message?: string | null }[]; outgoing: { id: string; to: User }[] }>(
      '/users/me/friend-requests',
    ),
  sendFriendRequest: (toId: string, message?: string) =>
    request<{ sent: boolean; autoAccepted: boolean }>('/users/me/friend-requests', {
      method: 'POST',
      body: JSON.stringify({ toId, message }),
    }),
  acceptFriendRequest: (id: string) =>
    request<{ ok: boolean }>(`/users/me/friend-requests/${id}/accept`, { method: 'POST' }),
  declineFriendRequest: (id: string) =>
    request<{ ok: boolean }>(`/users/me/friend-requests/${id}/decline`, { method: 'POST' }),
  updateProfile: (payload: Partial<Pick<User, 'displayName' | 'bio' | 'avatarUrl' | 'status'>>) =>
    request<User>('/users/me', { method: 'PUT', body: JSON.stringify(payload) }),

  // ── Conversations ──────────────────────────────────────────────────────
  listConversations: () => request<Conversation[]>('/conversations'),
  getConversation: (id: string) => request<Conversation>(`/conversations/${id}`),
  openDirect: (userId: string) =>
    request<Conversation>('/conversations/direct', { method: 'POST', body: JSON.stringify({ userId }) }),
  createGroup: (name: string, memberIds: string[]) =>
    request<Conversation>('/conversations/group', { method: 'POST', body: JSON.stringify({ name, memberIds }) }),
  leaveConversation: (conversationId: string) =>
    request<{ ok: boolean }>(`/conversations/${conversationId}/leave`, { method: 'DELETE' }),

  // ── Messages ───────────────────────────────────────────────────────────
  sendMessage: (payload: {
    conversationId: string
    content: string
    type?: Message['type']
    clientId?: string
    fileName?: string
    fileSize?: number
    fileUrl?: string
    duration?: number
  }) => request<Message>('/messages', { method: 'POST', body: JSON.stringify(payload) }),

  getHistory: (conversationId: string, beforeSeq?: number, limit = 50) =>
    request<HistoryPage>(
      `/messages/history?conversationId=${conversationId}${beforeSeq ? `&beforeSeq=${beforeSeq}` : ''}&limit=${limit}`,
    ),

  markRead: (conversationId: string) =>
    request<{ lastReadSeq: number; newReads: number }>(`/messages/${conversationId}/read`, { method: 'POST' }),

  recallMessage: (messageId: string) => request<Message>(`/messages/${messageId}/recall`, { method: 'POST' }),
  deleteMessage: (messageId: string) => request<{ ok: boolean }>(`/messages/${messageId}`, { method: 'DELETE' }),
  getMedia: (conversationId: string, type: 'image' | 'file', limit = 30) =>
    request<MediaPage>(`/messages/media?conversationId=${conversationId}&type=${type}&limit=${limit}`),

  // ── Upload ─────────────────────────────────────────────────────────────
  uploadFile: (file: File, kind: 'image' | 'file') => {
    const fd = new FormData()
    fd.append('file', file)
    return fetch(`${BASE}/upload/${kind}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenStore.getAccessToken() ?? ''}` },
      body: fd,
    }).then(async (r) => {
      const b = await r.json()
      if (!r.ok) throw new ApiError(r.status, b?.error?.message ?? 'Upload failed')
      return b.data as StoredFile
    })
  },
  uploadVoice: (file: Blob) => {
    const fd = new FormData()
    fd.append('file', file, `voice-${Date.now()}.webm`)
    return fetch(`${BASE}/upload/voice`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenStore.getAccessToken() ?? ''}` },
      body: fd,
    }).then(async (r) => {
      const b = await r.json()
      if (!r.ok) throw new ApiError(r.status, b?.error?.message ?? 'Upload failed')
      return b.data as StoredFile
    })
  },
}

export { request as rawRequest }
