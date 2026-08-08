import { useState } from 'react'
import type { Conversation } from '../types'
import { api } from '../lib/api'
import { Avatar, IconBtn, Spinner, STATUS_COLOR } from './ui'
import { Icon } from './icons'
import { formatTime } from './Sidebar'

// ════════════════════════════════════════════════════════════════════════════
//  INFO PANEL
//  Right-hand conversation details: avatar/name, members (for groups),
//  shared media, mute/leave actions. On mobile it slides over the chat.
// ════════════════════════════════════════════════════════════════════════════

export function InfoPanel({
  conversation,
  presence,
  currentUserId,
  onClose,
  onLeaveGroup,
}: {
  conversation: Conversation
  presence: Record<string, string>
  currentUserId: string
  onClose: () => void
  onLeaveGroup: (conversationId: string) => void
}) {
  const [section, setSection] = useState<'media' | 'files' | 'members'>('media')
  const [items, setItems] = useState<Array<{ id: string; url: string; fileName: string; createdAt: string; type: string }>>([])
  const [loadingMedia, setLoadingMedia] = useState(false)
  const isGroup = conversation.type === 'group'
  const status = (presence[conversation.contact.id] as 'online' | 'offline' | 'busy' | 'away') ?? conversation.contact.status

  const loadSection = async (s: 'media' | 'files') => {
    setSection(s)
    setLoadingMedia(true)
    try {
      const data = await api.getMedia(conversation.id, s === 'files' ? 'file' : 'image')
      setItems(data.items)
    } finally {
      setLoadingMedia(false)
    }
  }

  return (
    <div
      className="anim-slide-in-right"
      style={{
        width: 320,
        flexShrink: 0,
        background: 'var(--bg-card)',
        borderLeft: '1px solid var(--border)',
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 16px', borderBottom: '1px solid var(--border)' }}>
        <span style={{ fontWeight: 700, fontSize: 15, color: 'var(--fg)' }}>Info</span>
        <IconBtn onClick={onClose} size={32}>
          <Icon.Close size={18} />
        </IconBtn>
      </div>

      {/* Profile */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '24px 20px', borderBottom: '1px solid var(--border)' }}>
        <Avatar
          name={conversation.contact.name}
          src={conversation.avatarUrl ?? conversation.contact.avatarUrl}
          size={96}
          showStatus
          status={status}
        />
        <div style={{ fontWeight: 700, fontSize: 17, marginTop: 12, color: 'var(--fg)' }}>{conversation.contact.name}</div>
        {isGroup && (
          <div style={{ fontSize: 13, color: 'var(--fg-muted)', marginTop: 4 }}>{conversation.memberCount} members</div>
        )}
        {!isGroup && (
          <div style={{ fontSize: 13, color: STATUS_COLOR[status], marginTop: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: STATUS_COLOR[status] }} />
            {status === 'online' ? 'Active now' : status === 'busy' ? 'Busy' : status === 'away' ? 'Away' : 'Offline'}
          </div>
        )}
      </div>

      {/* Section tabs */}
      {isGroup && (
        <div style={{ display: 'flex', padding: '8px 16px', borderBottom: '1px solid var(--border)', gap: 8 }}>
          <Tab active={section === 'members'} onClick={() => setSection('members')}>Members</Tab>
          <Tab active={section === 'media'} onClick={() => loadSection('media')}>Media</Tab>
          <Tab active={section === 'files'} onClick={() => loadSection('files')}>Files</Tab>
        </div>
      )}
      {!isGroup && (
        <div style={{ display: 'flex', padding: '8px 16px', borderBottom: '1px solid var(--border)', gap: 8 }}>
          <Tab active={section === 'media'} onClick={() => loadSection('media')}>Media</Tab>
          <Tab active={section === 'files'} onClick={() => loadSection('files')}>Files</Tab>
        </div>
      )}

      {/* Content */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '12px 16px' }}>
        {section === 'members' && isGroup && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {conversation.members.map((m) => (
              <div
                key={m.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '8px',
                  borderRadius: 12,
                  background: m.id === currentUserId ? 'var(--bg-active)' : 'transparent',
                }}
              >
                <Avatar name={m.name} src={m.avatarUrl} size={40} showStatus status={(presence[m.id] as 'online') ?? 'offline'} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--fg)' }}>
                    {m.name}
                    {m.id === currentUserId && <span style={{ color: 'var(--fg-muted)', fontSize: 12, marginLeft: 4 }}>(you)</span>}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--fg-muted)' }}>
                    {m.role === 'owner' ? 'Admin' : m.role === 'admin' ? 'Moderator' : 'Member'}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
        {section === 'media' && (
          <div>
            {loadingMedia ? (
              <div style={{ display: 'flex', justifyContent: 'center', padding: 20 }}><Spinner size={24} /></div>
            ) : items.length === 0 ? (
              <EmptyState icon="🖼️" text="No photos shared yet" />
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4 }}>
                {items.map((item) => (
                  <div key={item.id} style={{ aspectRatio: 1, borderRadius: 8, overflow: 'hidden', background: 'var(--bg-input)' }}>
                    <img src={item.url} alt={item.fileName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        {section === 'files' && (
          <div>
            {loadingMedia ? (
              <div style={{ display: 'flex', justifyContent: 'center', padding: 20 }}><Spinner size={24} /></div>
            ) : items.length === 0 ? (
              <EmptyState icon="📂" text="No files shared yet" />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {items.map((item) => (
                  <a
                    key={item.id}
                    href={item.url}
                    download={item.fileName}
                    style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', borderRadius: 10, background: 'var(--bg-input)', textDecoration: 'none', color: 'var(--fg)' }}
                  >
                    <span style={{ fontSize: 18 }}>📎</span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 500, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.fileName}</div>
                      <div style={{ fontSize: 11, color: 'var(--fg-muted)' }}>{formatTime(item.createdAt)}</div>
                    </div>
                    <Icon.Download size={16} />
                  </a>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer actions */}
      <div style={{ padding: '12px 16px', borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {isGroup && (
          <button
            onClick={() => onLeaveGroup(conversation.id)}
            style={{
              width: '100%',
              height: 40,
              borderRadius: 10,
              background: 'transparent',
              border: '1px solid #EF4444',
              color: '#EF4444',
              fontWeight: 600,
              fontSize: 13,
            }}
          >
            Leave group
          </button>
        )}
      </div>
    </div>
  )
}

function Tab({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      style={{
        flex: 1,
        padding: '8px 4px',
        background: 'transparent',
        border: 'none',
        borderBottom: active ? '2px solid var(--primary)' : '2px solid transparent',
        color: active ? 'var(--primary)' : 'var(--fg-muted)',
        fontWeight: 600,
        fontSize: 13,
        transition: 'color 0.15s, border-color 0.15s',
      }}
    >
      {children}
    </button>
  )
}

function EmptyState({ icon, text }: { icon: string; text: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: 40, color: 'var(--fg-muted)' }}>
      <div style={{ fontSize: 32 }}>{icon}</div>
      <div style={{ fontSize: 13 }}>{text}</div>
    </div>
  )
}
