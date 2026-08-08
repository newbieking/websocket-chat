import {
  type ButtonHTMLAttributes,
  type CSSProperties,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react'
import type { UserStatus } from '../types'

// ════════════════════════════════════════════════════════════════════════════
//  SHARED UI PRIMITIVES
//  Small, theme-aware building blocks used across the app. They lean on CSS
//  variables from index.css so light/dark just works.
// ════════════════════════════════════════════════════════════════════════════

const STATUS_COLOR: Record<UserStatus, string> = {
  online: '#22C55E',
  offline: '#94A3B8',
  busy: '#EF4444',
  away: '#F59E0B',
}

// Deterministic avatar palette by hashing the name → consistent colors.
const PALETTE: Array<[string, string]> = [
  ['#DBEAFE', '#1E40AF'],
  ['#DCFCE7', '#166534'],
  ['#FEE2E2', '#991B1B'],
  ['#FEF3C7', '#92400E'],
  ['#EDE9FE', '#5B21B6'],
  ['#CFFAFE', '#164E63'],
  ['#FFE4E6', '#9F1239'],
  ['#E0F2FE', '#0C4A6E'],
  ['#F3E8FF', '#6B21A8'],
  ['#FCE7F3', '#9D174D'],
]

function hashStr(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export function Avatar({
  name,
  src,
  size = 40,
  showStatus,
  status = 'online',
}: {
  name: string
  src?: string | null
  size?: number
  showStatus?: boolean
  status?: UserStatus
}) {
  const [bg, fg] = PALETTE[hashStr(name) % PALETTE.length]
  return (
    <div style={{ position: 'relative', flexShrink: 0 }}>
      {src ? (
        <img
          src={src}
          alt={name}
          width={size}
          height={size}
          style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
        />
      ) : (
        <div
          className="avatar-bg"
          style={{ width: size, height: size, fontSize: size * 0.36, background: bg, color: fg }}
        >
          {initialsOf(name)}
        </div>
      )}
      {showStatus && (
        <span
          style={{
            position: 'absolute',
            bottom: 0,
            right: 0,
            width: size > 36 ? 11 : 9,
            height: size > 36 ? 11 : 9,
            borderRadius: '50%',
            border: '2px solid var(--bg-card)',
            background: STATUS_COLOR[status],
          }}
        />
      )}
    </div>
  )
}

export function StatusTag({ status }: { status: UserStatus }) {
  const map: Record<UserStatus, { label: string; color: string; bg: string }> = {
    online: { label: 'Online', color: '#16A34A', bg: 'rgba(34,197,94,0.12)' },
    offline: { label: 'Offline', color: '#64748B', bg: 'rgba(148,163,184,0.15)' },
    busy: { label: 'Busy', color: '#DC2626', bg: 'rgba(239,68,68,0.12)' },
    away: { label: 'Away', color: '#D97706', bg: 'rgba(245,158,11,0.12)' },
  }
  const c = map[status]
  return (
    <span
      style={{
        fontSize: 11,
        fontWeight: 500,
        lineHeight: 1,
        padding: '3px 8px',
        borderRadius: 20,
        color: c.color,
        background: c.bg,
        display: 'inline-flex',
        alignItems: 'center',
        gap: 5,
      }}
    >
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: c.color }} />
      {c.label}
    </span>
  )
}

export function UnreadBadge({ count }: { count: number }) {
  if (!count) return null
  return (
    <span
      style={{
        minWidth: 18,
        height: 18,
        borderRadius: 9,
        background: '#EF4444',
        color: '#fff',
        fontSize: 11,
        fontWeight: 700,
        flexShrink: 0,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '0 5px',
      }}
    >
      {count > 99 ? '99+' : count}
    </span>
  )
}

export function IconBtn({
  children,
  onClick,
  active,
  title,
  size = 36,
  disabled,
  danger,
}: {
  children: ReactNode
  onClick?: () => void
  active?: boolean
  title?: string
  size?: number
  disabled?: boolean
  danger?: boolean
}) {
  const [hover, setHover] = useState(false)
  const [pressed, setPressed] = useState(false)
  return (
    <button
      title={title}
      disabled={disabled}
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => {
        setHover(false)
        setPressed(false)
      }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
      style={{
        width: size,
        height: size,
        borderRadius: 10,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        transition: 'background 0.12s, transform 0.08s, color 0.12s',
        background: active ? 'var(--bg-active)' : hover ? 'var(--bg-hover)' : 'transparent',
        color: danger ? '#EF4444' : active ? 'var(--primary)' : hover ? 'var(--fg)' : 'var(--fg-muted)',
        transform: pressed ? 'scale(0.92)' : 'scale(1)',
        opacity: disabled ? 0.4 : 1,
      }}
    >
      {children}
    </button>
  )
}

export function Spinner({ size = 24 }: { size?: number }) {
  return (
    <svg
      className="spin"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      style={{ color: 'var(--primary)' }}
    >
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" opacity="0.2" />
      <path d="M21 12a9 9 0 00-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}

// Centered full-area loader.
export function FullLoader({ label }: { label?: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', gap: 12 }}>
      <Spinner size={32} />
      {label && <span style={{ fontSize: 13, color: 'var(--fg-muted)' }}>{label}</span>}
    </div>
  )
}

// Hook: click outside → callback. Used by menus/popovers.
export function useClickOutside<T extends HTMLElement>(onOutside: () => void) {
  const ref = useRef<T>(null)
  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onOutside()
    }
    setTimeout(() => document.addEventListener('mousedown', h), 0)
    return () => document.removeEventListener('mousedown', h)
  }, [onOutside])
  return ref
}

export const flex = {
  col: { display: 'flex', flexDirection: 'column' } as CSSProperties,
  row: { display: 'flex', flexDirection: 'row' } as CSSProperties,
  center: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  } as CSSProperties,
}

// A styled button used on auth screens.
export function PrimaryButton({
  children,
  loading,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean }) {
  return (
    <button
      {...props}
      disabled={loading || props.disabled}
      style={{
        width: '100%',
        height: 46,
        borderRadius: 12,
        background: loading ? 'var(--primary-h)' : 'var(--primary)',
        color: 'var(--primary-fg)',
        fontWeight: 600,
        fontSize: 15,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        boxShadow: '0 4px 14px rgba(74,142,240,0.35)',
        transition: 'transform 0.08s, background 0.15s',
        opacity: loading || props.disabled ? 0.7 : 1,
      }}
    >
      {loading && <Spinner size={18} />}
      {children}
    </button>
  )
}

export { STATUS_COLOR }
