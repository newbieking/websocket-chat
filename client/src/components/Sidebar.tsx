import { useEffect, useMemo, useState } from 'react'
import type { Conversation, User } from '../types'
import { api } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { Avatar, IconBtn, UnreadBadge, useClickOutside } from './ui'
import { Icon } from './icons'

// ════════════════════════════════════════════════════════════════════════════
//  SIDEBAR
//  Conversation list + search + user menu + new-chat/new-group actions.
//  On mobile this is a full-screen pane; on PC it's a fixed-width column.
// ════════════════════════════════════════════════════════════════════════════

export function Sidebar({
  conversations,
  activeId,
  presence,
  onSelect,
  onOpenDirect,
  onCreateGroup,
}: {
  conversations: Conversation[]
  activeId: string | null
  presence: Record<string, string>
  onSelect: (id: string) => void
  onOpenDirect: (user: User) => void
  onCreateGroup: (users: User[], groupName: string) => void
}) {
  const { user, logout } = useAuth()
  const [search, setSearch] = useState('')
  const [showNewChat, setShowNewChat] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useClickOutside<HTMLDivElement>(() => setMenuOpen(false))

  const filtered = useMemo(() => {
    if (!search.trim()) return conversations
    const q = search.toLowerCase()
    return conversations.filter(
      (c) =>
        c.contact.name.toLowerCase().includes(q) ||
        c.lastMessage.toLowerCase().includes(q),
    )
  }, [conversations, search])

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        background: 'var(--bg-sidebar)',
        minWidth: 0,
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          padding: '16px 16px 12px',
        }}
      >
        <button
          onClick={() => setMenuOpen((o) => !o)}
          style={{ position: 'relative', background: 'none', border: 'none', padding: 0 }}
        >
          <Avatar
            name={user?.displayName ?? 'U'}
            src={user?.avatarUrl}
            size={40}
            showStatus
            status={(presence[user?.id ?? ''] as 'online') ?? 'online'}
          />
        </button>

        {menuOpen && (
          <div
            ref={menuRef}
            className="anim-fade-in"
            style={{
              position: 'absolute',
              top: 64,
              left: 16,
              zIndex: 100,
              background: 'var(--bg-card)',
              border: '1px solid var(--border)',
              borderRadius: 14,
              boxShadow: 'var(--shadow-lg)',
              padding: 8,
              width: 200,
            }}
          >
            <div style={{ padding: '8px 12px', borderBottom: '1px solid var(--border)', marginBottom: 4 }}>
              <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--fg)' }} className="ellipsis">
                {user?.displayName}
              </div>
              <div style={{ fontSize: 12, color: 'var(--fg-muted)' }} className="ellipsis">
                @{user?.username}
              </div>
            </div>
            <MenuItem icon={<Icon.Settings size={16} />} label="Settings" onClick={() => setMenuOpen(false)} />
            <MenuItem icon={<Icon.Logout size={16} />} label="Sign out" danger onClick={() => logout()} />
          </div>
        )}

        <div
          style={{
            flex: 1,
            background: 'var(--bg-input)',
            borderRadius: 12,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '9px 12px',
          }}
        >
          <Icon.Search size={14} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search…"
            style={{ flex: 1, background: 'transparent', fontSize: 14, color: 'var(--fg)', border: 'none', outline: 'none' }}
          />
          {search && (
            <button onClick={() => setSearch('')} style={{ background: 'none', border: 'none', color: 'var(--fg-subtle)', cursor: 'pointer', padding: 0, display: 'flex' }}>
              <Icon.Close size={14} />
            </button>
          )}
        </div>

        <IconBtn title="New chat" onClick={() => setShowNewChat(true)}>
          <Icon.Plus size={18} />
        </IconBtn>
      </div>

      {/* Conversation list */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '4px 8px' }}>
        {filtered.length === 0 ? (
          <div style={{ padding: 40, textAlign: 'center', color: 'var(--fg-muted)', fontSize: 14 }}>
            {search ? 'No conversations found' : 'No conversations yet. Start a new chat!'}
          </div>
        ) : (
          filtered.map((c) => (
            <ConvoCard
              key={c.id}
              convo={c}
              status={(presence[c.contact.id] as 'online') ?? c.contact.status}
              active={c.id === activeId}
              onClick={() => onSelect(c.id)}
            />
          ))
        )}
      </div>

      {showNewChat && (
        <NewChatModal
          onClose={() => setShowNewChat(false)}
          onOpenDirect={onOpenDirect}
          onCreateGroup={onCreateGroup}
        />
      )}
    </div>
  )
}

function MenuItem({ icon, label, onClick, danger }: { icon: React.ReactNode; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button
      onClick={onClick}
      style={{
        width: '100%',
        padding: '9px 12px',
        borderRadius: 8,
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        background: 'transparent',
        border: 'none',
        fontSize: 13,
        fontWeight: 500,
        color: danger ? '#EF4444' : 'var(--fg)',
        transition: 'background 0.1s',
      }}
      onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-hover)')}
      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
    >
      {icon}
      {label}
    </button>
  )
}

function ConvoCard({
  convo,
  status,
  active,
  onClick,
}: {
  convo: Conversation
  status: 'online' | 'offline' | 'busy' | 'away'
  active: boolean
  onClick: () => void
}) {
  const [hover, setHover] = useState(false)
  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        padding: '10px 12px',
        borderRadius: 12,
        cursor: 'pointer',
        transition: 'background 0.1s',
        background: active ? 'var(--bg-active)' : hover ? 'var(--bg-hover)' : 'transparent',
        margin: '0 4px',
      }}
    >
      <Avatar name={convo.contact.name} src={convo.avatarUrl ?? convo.contact.avatarUrl} size={44} showStatus status={status} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
          <span style={{ fontWeight: 600, fontSize: 14, color: 'var(--fg)' }} className="ellipsis">
            {convo.contact.name}
          </span>
          <span style={{ fontSize: 11, color: 'var(--fg-subtle)', flexShrink: 0 }}>
            {formatTime(convo.lastMessageAt ?? convo.updatedAt)}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 }}>
          <span
            style={{ fontSize: 13, color: 'var(--fg-muted)', flex: 1 }}
            className="ellipsis"
          >
            {convo.lastMessage || 'No messages yet'}
          </span>
          <UnreadBadge count={convo.unreadCount} />
        </div>
      </div>
    </div>
  )
}

// ── New chat modal: search users + start DM or create group ───────────────
function NewChatModal({
  onClose,
  onOpenDirect,
  onCreateGroup,
}: {
  onClose: () => void
  onOpenDirect: (u: User) => void
  onCreateGroup: (users: User[], groupName: string) => void
}) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<User[]>([])
  const [selected, setSelected] = useState<User[]>([])
  const [groupName, setGroupName] = useState('')
  const [searching, setSearching] = useState(false)
  const [groupMode, setGroupMode] = useState(false)
  const ref = useClickOutside<HTMLDivElement>(onClose)

  useEffect(() => {
    const q = query.trim()
    if (!q) {
      setResults([])
      return
    }
    setSearching(true)
    const t = setTimeout(async () => {
      try {
        const users = await api.searchUsers(q)
        setResults(users)
      } finally {
        setSearching(false)
      }
    }, 250)
    return () => clearTimeout(t)
  }, [query])

  const toggleSelect = (u: User) => {
    setSelected((prev) => {
      const exists = prev.some((p) => p.id === u.id)
      return exists ? prev.filter((p) => p.id !== u.id) : [...prev, u]
    })
  }

  const startDirect = (u: User) => {
    onOpenDirect(u)
    onClose()
  }

  const createGroup = () => {
    if (selected.length < 2 || !groupName.trim()) return
    onCreateGroup(selected, groupName.trim())
    onClose()
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.5)',
        zIndex: 200,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
      }}
    >
      <div
        ref={ref}
        className="anim-fade-in"
        style={{
          width: '100%',
          maxWidth: 420,
          maxHeight: '80vh',
          background: 'var(--bg-card)',
          borderRadius: 16,
          boxShadow: 'var(--shadow-lg)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px', borderBottom: '1px solid var(--border)' }}>
          <span style={{ fontWeight: 700, fontSize: 17, color: 'var(--fg)' }}>
            {groupMode ? 'New group' : 'New chat'}
          </span>
          <IconBtn onClick={onClose} size={32}>
            <Icon.Close size={18} />
          </IconBtn>
        </div>

        {/* Group creation inputs */}
        {groupMode && (
          <div style={{ padding: '12px 20px', borderBottom: '1px solid var(--border)' }}>
            <input
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="Group name"
              style={{ width: '100%', height: 40, borderRadius: 10, background: 'var(--bg-input)', border: '1px solid var(--border)', padding: '0 12px', fontSize: 14, color: 'var(--fg)' }}
            />
            {selected.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                {selected.map((u) => (
                  <span
                    key={u.id}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'var(--bg-active)', color: 'var(--primary)', fontSize: 12, padding: '4px 8px', borderRadius: 20 }}
                  >
                    {u.displayName}
                    <button onClick={() => toggleSelect(u)} style={{ background: 'none', border: 'none', color: 'inherit', padding: 0, display: 'flex', cursor: 'pointer' }}>
                      <Icon.Close size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Search */}
        <div style={{ padding: '12px 20px', borderBottom: '1px solid var(--border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--bg-input)', borderRadius: 12, padding: '9px 12px' }}>
            <Icon.Search size={16} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoFocus
              placeholder="Search by name or username…"
              style={{ flex: 1, background: 'transparent', fontSize: 14, color: 'var(--fg)', border: 'none', outline: 'none' }}
            />
          </div>
        </div>

        {/* Results */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '8px 12px' }}>
          {results.length === 0 ? (
            <div style={{ padding: 30, textAlign: 'center', color: 'var(--fg-muted)', fontSize: 14 }}>
              {query ? (searching ? 'Searching…' : 'No users found') : 'Type to search for users'}
            </div>
          ) : (
            results.map((u) => {
              const isSelected = selected.some((p) => p.id === u.id)
              return (
                <div
                  key={u.id}
                  onClick={() => (groupMode ? toggleSelect(u) : startDirect(u))}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: '10px 12px',
                    borderRadius: 12,
                    cursor: 'pointer',
                    transition: 'background 0.1s',
                    background: isSelected ? 'var(--bg-active)' : 'transparent',
                  }}
                  onMouseEnter={(e) => { if (!isSelected) e.currentTarget.style.background = 'var(--bg-hover)' }}
                  onMouseLeave={(e) => { if (!isSelected) e.currentTarget.style.background = 'transparent' }}
                >
                  <Avatar name={u.displayName} src={u.avatarUrl} size={40} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--fg)' }} className="ellipsis">{u.displayName}</div>
                    <div style={{ fontSize: 12, color: 'var(--fg-muted)' }}>@{u.username}</div>
                  </div>
                  {groupMode && isSelected && <Icon.Check size={18} />}
                </div>
              )
            })
          )}
        </div>

        {/* Footer */}
        <div style={{ display: 'flex', gap: 8, padding: '12px 20px', borderTop: '1px solid var(--border)' }}>
          <button
            onClick={() => { setGroupMode((g) => !g); setSelected([]); setGroupName('') }}
            style={{
              flex: 1,
              height: 40,
              borderRadius: 10,
              background: groupMode ? 'var(--bg-active)' : 'var(--bg-input)',
              color: groupMode ? 'var(--primary)' : 'var(--fg)',
              border: '1px solid var(--border)',
              fontWeight: 600,
              fontSize: 13,
            }}
          >
            {groupMode ? 'Cancel' : 'New group'}
          </button>
          {groupMode && (() => {
            const ready = selected.length >= 2 && groupName.trim().length > 0
            const label = !groupName.trim()
              ? 'Enter name'
              : selected.length < 2
                ? `Select ${2 - selected.length} more`
                : `Create (${selected.length})`
            return (
              <button
                onClick={createGroup}
                disabled={!ready}
                style={{
                  flex: 1,
                  height: 40,
                  borderRadius: 10,
                  background: ready ? 'var(--primary)' : 'var(--bg-input)',
                  color: ready ? '#fff' : 'var(--fg-subtle)',
                  border: 'none',
                  fontWeight: 600,
                  fontSize: 13,
                  cursor: ready ? 'pointer' : 'not-allowed',
                }}
              >
                {label}
              </button>
            )
          })()}
        </div>
      </div>
    </div>
  )
}

// ── helpers ─────────────────────────────────────────────────────────────
export function formatTime(iso: string): string {
  const d = new Date(iso)
  const now = new Date()
  const sameDay = d.toDateString() === now.toDateString()
  if (sameDay) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday'
  const diff = now.getTime() - d.getTime()
  if (diff < 7 * 24 * 60 * 60 * 1000) return d.toLocaleDateString([], { weekday: 'short' })
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' })
}
