import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { User } from '../types'
import { api, setOnAuthExpired } from '../lib/api'
import { connectSocket, disconnectSocket, reconnectSocket } from '../lib/socket'

// ════════════════════════════════════════════════════════════════════════════
//  AUTH CONTEXT
//
//  Owns the current user + token lifecycle. On mount it checks localStorage
//  for an existing session and validates it with /users/me. When a session
//  expires (refresh fails) it clears state and surfaces a flag so the UI can
//  bounce to the login screen.
// ════════════════════════════════════════════════════════════════════════════

interface AuthState {
  user: User | null
  loading: boolean
  /** Set when the session expired mid-app; the UI shows a prompt. */
  expired: boolean
  login: (usernameOrEmail: string, password: string) => Promise<void>
  register: (payload: { username: string; email: string; password: string; displayName?: string }) => Promise<void>
  logout: () => Promise<void>
  setUser: (u: User) => void
}

const AuthCtx = createContext<AuthState | null>(null)

const ACCESS_KEY = 'accessToken'
const REFRESH_KEY = 'refreshToken'
const USER_KEY = 'currentUser'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<User | null>(() => {
    const cached = localStorage.getItem(USER_KEY)
    return cached ? (JSON.parse(cached) as User) : null
  })
  const [loading, setLoading] = useState(true)
  const [expired, setExpired] = useState(false)

  // Restore session: validate the cached access token against /users/me.
  useEffect(() => {
    const token = localStorage.getItem(ACCESS_KEY)
    if (!token) {
      setLoading(false)
      return
    }
    api
      .me()
      .then((u) => {
        setUserState(u)
        localStorage.setItem(USER_KEY, JSON.stringify(u))
        connectSocket(token)
      })
      .catch(() => {
        localStorage.removeItem(ACCESS_KEY)
        localStorage.removeItem(REFRESH_KEY)
        localStorage.removeItem(USER_KEY)
        setUserState(null)
      })
      .finally(() => setLoading(false))
  }, [])

  // When the api layer fails to refresh, it invokes this callback.
  useEffect(() => {
    setOnAuthExpired(() => {
      setExpired(true)
      setUserState(null)
      localStorage.removeItem(ACCESS_KEY)
      localStorage.removeItem(REFRESH_KEY)
      localStorage.removeItem(USER_KEY)
      disconnectSocket()
    })
    return () => setOnAuthExpired(undefined)
  }, [])

  const login = async (login: string, password: string) => {
    const { user, accessToken, refreshToken } = await api.login(login, password)
    localStorage.setItem(ACCESS_KEY, accessToken)
    localStorage.setItem(REFRESH_KEY, refreshToken)
    localStorage.setItem(USER_KEY, JSON.stringify(user))
    setUserState(user)
    setExpired(false)
    connectSocket(accessToken)
  }

  const register = async (payload: { username: string; email: string; password: string; displayName?: string }) => {
    const { user, accessToken, refreshToken } = await api.register(payload)
    localStorage.setItem(ACCESS_KEY, accessToken)
    localStorage.setItem(REFRESH_KEY, refreshToken)
    localStorage.setItem(USER_KEY, JSON.stringify(user))
    setUserState(user)
    setExpired(false)
    connectSocket(accessToken)
  }

  const logout = async () => {
    try {
      await api.logout()
    } finally {
      localStorage.removeItem(ACCESS_KEY)
      localStorage.removeItem(REFRESH_KEY)
      localStorage.removeItem(USER_KEY)
      setUserState(null)
      setExpired(false)
      disconnectSocket()
    }
  }

  const setUser = (u: User) => {
    setUserState(u)
    localStorage.setItem(USER_KEY, JSON.stringify(u))
  }

  // Keep the socket's auth fresh if the api client rotates the token.
  useEffect(() => {
    const handler = () => {
      const t = localStorage.getItem(ACCESS_KEY)
      if (t) reconnectSocket(t)
    }
    window.addEventListener('storage', handler)
    return () => window.removeEventListener('storage', handler)
  }, [])

  const value = useMemo<AuthState>(
    () => ({ user, loading, expired, login, register, logout, setUser }),
    [user, loading, expired],
  )

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthCtx)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
