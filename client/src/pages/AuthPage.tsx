import { useState, type FormEvent } from 'react'
import { useAuth } from '../context/AuthContext'
import { PrimaryButton } from '../components/ui'
import { Icon } from '../components/icons'
import { ApiError } from '../lib/api'

// ════════════════════════════════════════════════════════════════════════════
//  AUTH PAGE
//  Login + register on one screen with a tab switch. Centered card on PC,
//  full-width on mobile. Includes a "demo" quick-login for trying the app.
// ════════════════════════════════════════════════════════════════════════════

type Mode = 'login' | 'register'

export default function AuthPage() {
  const { login, register, expired } = useAuth()
  const [mode, setMode] = useState<Mode>('login')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // form state
  const [loginField, setLoginField] = useState('')
  const [password, setPassword] = useState('')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [displayName, setDisplayName] = useState('')

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      if (mode === 'login') {
        await login(loginField.trim(), password)
      } else {
        await register({ username: username.trim(), email: email.trim(), password, displayName: displayName.trim() || undefined })
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }

  const demoLogin = async () => {
    setError(null)
    setLoading(true)
    try {
      await login('demo', 'demo1234')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Demo login failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div
      style={{
        minHeight: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        background: 'var(--bg)',
      }}
    >
      <div
        className="anim-fade-in"
        style={{
          width: '100%',
          maxWidth: 400,
          background: 'var(--bg-card)',
          borderRadius: 20,
          boxShadow: 'var(--shadow-lg)',
          border: '1px solid var(--border)',
          overflow: 'hidden',
        }}
      >
        {/* Header / brand */}
        <div
          style={{
            padding: '32px 32px 8px',
            textAlign: 'center',
          }}
        >
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 16,
              margin: '0 auto 16px',
              background: 'var(--primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fff',
              boxShadow: '0 8px 24px rgba(74,142,240,0.4)',
            }}
          >
            <Icon.Chat size={28} />
          </div>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 700, color: 'var(--fg)' }}>
            {mode === 'login' ? 'Welcome back' : 'Create account'}
          </h1>
          <p style={{ margin: '6px 0 0', fontSize: 14, color: 'var(--fg-muted)' }}>
            {mode === 'login' ? 'Sign in to continue chatting' : 'Join the conversation in seconds'}
          </p>
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', padding: '20px 32px 0', gap: 4, background: 'var(--bg-input)', margin: '24px 32px 0', borderRadius: 12 }}>
          {(['login', 'register'] as Mode[]).map((m) => (
            <button
              key={m}
              onClick={() => {
                setMode(m)
                setError(null)
              }}
              style={{
                flex: 1,
                padding: '10px 0',
                fontSize: 14,
                fontWeight: 600,
                color: mode === m ? 'var(--primary)' : 'var(--fg-muted)',
                background: 'transparent',
                borderBottom: mode === m ? '2px solid var(--primary)' : '2px solid transparent',
                transition: 'color 0.15s, border-color 0.15s',
              }}
            >
              {m === 'login' ? 'Sign in' : 'Sign up'}
            </button>
          ))}
        </div>

        {/* Form */}
        <form onSubmit={submit} style={{ padding: '20px 32px 32px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {mode === 'register' && (
            <>
              <Field label="Username">
                <input
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="username"
                  required
                  minLength={3}
                  maxLength={20}
                  style={inputStyle}
                />
              </Field>
              <Field label="Email">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                  style={inputStyle}
                />
              </Field>
              <Field label="Display name (optional)">
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="How others see you"
                  maxLength={40}
                  style={inputStyle}
                />
              </Field>
            </>
          )}

          {mode === 'login' && (
            <Field label="Username or email">
              <input
                value={loginField}
                onChange={(e) => setLoginField(e.target.value)}
                placeholder="username or email"
                required
                style={inputStyle}
                autoFocus
              />
            </Field>
          )}

          <Field label="Password">
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'register' ? 'At least 6 characters' : 'Password'}
              required
              minLength={mode === 'register' ? 6 : 1}
              style={inputStyle}
            />
          </Field>

          {error && (
            <div
              style={{
                fontSize: 13,
                color: '#DC2626',
                background: 'rgba(239,68,68,0.1)',
                padding: '10px 12px',
                borderRadius: 10,
              }}
            >
              {error}
            </div>
          )}
          {expired && !error && (
            <div
              style={{
                fontSize: 13,
                color: '#D97706',
                background: 'rgba(245,158,11,0.1)',
                padding: '10px 12px',
                borderRadius: 10,
              }}
            >
              Your session expired. Please sign in again.
            </div>
          )}

          <PrimaryButton type="submit" loading={loading}>
            {mode === 'login' ? 'Sign in' : 'Create account'}
          </PrimaryButton>

          {mode === 'login' && (
            <>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  color: 'var(--fg-subtle)',
                  fontSize: 12,
                  margin: '4px 0',
                }}
              >
                <span style={{ flex: 1, height: 1, background: 'var(--border)' }} />
                OR
                <span style={{ flex: 1, height: 1, background: 'var(--border)' }} />
              </div>
              <button
                type="button"
                onClick={demoLogin}
                disabled={loading}
                style={{
                  height: 44,
                  borderRadius: 12,
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border)',
                  color: 'var(--fg)',
                  fontWeight: 600,
                  fontSize: 14,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  transition: 'background 0.12s',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-hover)')}
                onMouseLeave={(e) => (e.currentTarget.style.background = 'var(--bg-input)')}
              >
                <span style={{ fontSize: 18 }}>🚀</span> Try demo account
              </button>
            </>
          )}
        </form>
      </div>
    </div>
  )
}

const inputStyle = {
  width: '100%',
  height: 46,
  borderRadius: 12,
  background: 'var(--bg-input)',
  border: '1px solid var(--border)',
  padding: '0 14px',
  fontSize: 14,
  color: 'var(--fg)',
  transition: 'border-color 0.15s, background 0.15s',
} as const

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--fg-muted)' }}>{label}</span>
      {children}
    </label>
  )
}
