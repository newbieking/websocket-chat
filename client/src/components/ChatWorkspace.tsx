import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type CSSProperties,
} from 'react'
import type { Conversation, Message } from '../types'
import { api } from '../lib/api'
import { Avatar, IconBtn, Spinner, useClickOutside, STATUS_COLOR } from './ui'
import { Icon } from './icons'
import { VoiceRecorder } from './VoiceRecorder'
import { VoiceMessage } from './VoiceMessage'
import { formatTime } from './Sidebar'

// ════════════════════════════════════════════════════════════════════════════
//  CHAT WORKSPACE
//  The active conversation pane: header, scrollable message list, composer.
//  `onBack` is wired only on mobile (to return to the conversation list).
// ════════════════════════════════════════════════════════════════════════════

const EMOJIS = ['😊','😂','❤️','👍','🎉','🔥','✨','😍','🤔','👋','🙌','💯','😅','🥰','😎','🤩','😭','💪','🎨','🚀','💡','📝','🔑','⭐','💎','🌟','🎯','✅','🎈','🦋','🌈','☀️','🍀','🦄','🐶','🐱','🍕','🎵']

export function ChatWorkspace({
  conversation,
  messages,
  loading,
  hasMore,
  typingUsers,
  currentUserId,
  contactStatus,
  onBack,
  onSend,
  onTyping,
  onLoadMore,
  onRecall,
  onDelete,
  onToggleInfo,
  onPreviewImage,
}: {
  conversation: Conversation
  messages: Message[]
  loading: boolean
  hasMore: boolean
  typingUsers: Record<string, boolean>
  currentUserId: string
  contactStatus: string
  onBack?: () => void
  onSend: (input: { content: string; type?: Message['type']; fileName?: string; fileSize?: number; fileUrl?: string; duration?: number }) => Promise<void>
  onTyping: (isTyping: boolean) => void
  onLoadMore: () => void
  onRecall: (messageId: string) => Promise<void>
  onDelete: (messageId: string) => Promise<void>
  onToggleInfo: () => void
  onPreviewImage: (src: string) => void
}) {
  const [input, setInput] = useState('')
  const [showEmoji, setShowEmoji] = useState(false)
  const [sending, setSending] = useState(false)
  const [recordingVoice, setRecordingVoice] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; msgId: string } | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const imageInputRef = useRef<HTMLInputElement>(null)

  // Auto-scroll to bottom on new messages (if user is near the bottom).
  const atBottomRef = useRef(true)
  useEffect(() => {
    if (scrollRef.current && atBottomRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages])

  const onScroll = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    atBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
    if (el.scrollTop < 50 && hasMore) onLoadMore()
  }, [hasMore, onLoadMore])

  // Auto-grow textarea.
  useEffect(() => {
    const el = inputRef.current
    if (el) {
      el.style.height = 'auto'
      el.style.height = `${Math.min(el.scrollHeight, 120)}px`
    }
  }, [input])

  const send = useCallback(
    async (content: string, type: Message['type'] = 'text') => {
      if (!content.trim() && type === 'text') return
      setSending(true)
      setError(null)
      try {
        await onSend({ content, type })
        setInput('')
        onTyping(false)
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to send')
      } finally {
        setSending(false)
      }
    },
    [onSend, onTyping],
  )

  const handleKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      send(input)
    }
  }

  const handleTyping = (val: string) => {
    setInput(val)
    if (val.trim()) onTyping(true)
  }

  // File upload.
  const onPickFile = async (e: React.ChangeEvent<HTMLInputElement>, kind: 'image' | 'file') => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setSending(true)
    setError(null)
    try {
      const stored = await api.uploadFile(file, kind)
      await onSend({
        content: stored.originalName,
        type: kind,
        fileName: stored.originalName,
        fileSize: stored.size,
        fileUrl: stored.url,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setSending(false)
    }
  }

  const status = contactStatus as 'online' | 'offline' | 'busy' | 'away'

  // Voice recording: upload the blob then send as a voice message.
  const sendVoice = async (blob: Blob, duration: number) => {
    setRecordingVoice(false)
    setSending(true)
    setError(null)
    try {
      const stored = await api.uploadVoice(blob)
      await onSend({
        content: `Voice ${duration}s`,
        type: 'voice',
        fileName: stored.originalName,
        fileSize: stored.size,
        fileUrl: stored.url,
        duration,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Voice upload failed')
    } finally {
      setSending(false)
    }
  }

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', background: 'var(--bg)', minWidth: 0 }}>
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          padding: '0 16px',
          height: 64,
          flexShrink: 0,
          background: 'var(--bg-card)',
          borderBottom: '1px solid var(--border)',
          boxShadow: 'var(--shadow-sm)',
        }}
      >
        {onBack && (
          <IconBtn onClick={onBack} size={36}>
            <Icon.Back size={18} />
          </IconBtn>
        )}
        <Avatar name={conversation.contact.name} src={conversation.avatarUrl ?? conversation.contact.avatarUrl} size={40} showStatus status={status} />
        <div style={{ flex: 1, minWidth: 0 }} onClick={onToggleInfo} role="button">
          <div style={{ fontWeight: 600, fontSize: 15, color: 'var(--fg)' }} className="ellipsis">
            {conversation.contact.name}
          </div>
          <div style={{ fontSize: 12, color: STATUS_COLOR[status], display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: STATUS_COLOR[status] }} />
            {status === 'online' ? 'Active now' : status === 'busy' ? 'Busy' : status === 'away' ? 'Away' : 'Offline'}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 4 }}>
          <IconBtn title="Search in chat">
            <Icon.Search size={17} />
          </IconBtn>
          <IconBtn title="Conversation info" onClick={onToggleInfo}>
            <Icon.More size={17} />
          </IconBtn>
        </div>
      </div>

      {/* Messages */}
      <div ref={scrollRef} onScroll={onScroll} style={{ flex: 1, overflowY: 'auto', padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}>
            <Spinner size={28} />
          </div>
        ) : messages.length === 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flex: 1, gap: 12, color: 'var(--fg-muted)' }}>
            <div style={{ fontSize: 40 }}>💬</div>
            <div style={{ fontSize: 14 }}>No messages yet — say hello!</div>
          </div>
        ) : (
          <>
            <DateDivider label="Today" />
            {groupedMessages(messages).map((group) => (
              <MessageGroup
                key={group.msgs[0].id}
                group={group}
                conversation={conversation}
                currentUserId={currentUserId}
                onContextMenu={(e, msgId) => {
                  e.preventDefault()
                  setContextMenu({ x: e.clientX, y: e.clientY, msgId })
                }}
                onPreviewImage={onPreviewImage}
              />
            ))}
            {/* Typing indicator */}
            {Object.keys(typingUsers).length > 0 && (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', color: 'var(--fg-muted)', fontSize: 13, padding: '0 8px' }}>
                <div style={{ display: 'flex', gap: 3 }}>
                  {[0, 1, 2].map((i) => (
                    <span
                      key={i}
                      style={{
                        width: 6,
                        height: 6,
                        borderRadius: '50%',
                        background: 'var(--fg-subtle)',
                        animation: `pulse 1.4s ${i * 0.2}s infinite`,
                      }}
                    />
                  ))}
                </div>
                typing…
              </div>
            )}
          </>
        )}
      </div>

      {/* Error toast */}
      {error && (
        <div
          style={{
            position: 'absolute',
            bottom: 90,
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'rgba(220,38,38,0.95)',
            color: '#fff',
            padding: '8px 16px',
            borderRadius: 10,
            fontSize: 13,
            zIndex: 50,
            boxShadow: 'var(--shadow-md)',
          }}
          onClick={() => setError(null)}
        >
          {error} ✕
        </div>
      )}

      {/* Composer */}
      <div style={{ background: 'var(--bg-card)', borderTop: '1px solid var(--border)', padding: '12px 16px', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 2, marginBottom: 10 }}>
          <div style={{ position: 'relative' }}>
            <IconBtn title="Emoji" onClick={() => setShowEmoji((s) => !s)} active={showEmoji}>
              <Icon.Emoji size={18} />
            </IconBtn>
            {showEmoji && (
              <EmojiPicker
                onSelect={(e) => send(e, 'emoji')}
                onClose={() => setShowEmoji(false)}
              />
            )}
          </div>
          <IconBtn title="Send image" onClick={() => imageInputRef.current?.click()}>
            <Icon.Image size={18} />
          </IconBtn>
          <input ref={imageInputRef} type="file" accept="image/*" hidden onChange={(e) => onPickFile(e, 'image')} />
          <IconBtn title="Send file" onClick={() => fileInputRef.current?.click()}>
            <Icon.Paperclip size={18} />
          </IconBtn>
          <input ref={fileInputRef} type="file" hidden onChange={(e) => onPickFile(e, 'file')} />
          <IconBtn title="Voice note" onClick={() => setRecordingVoice(true)}>
            <Icon.Mic size={18} />
          </IconBtn>
          <div style={{ flex: 1 }} />
          {sending && <Spinner size={16} />}
        </div>

        {recordingVoice ? (
          <VoiceRecorder onSend={sendVoice} onCancel={() => setRecordingVoice(false)} />
        ) : (
        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end' }}>
          <div style={{ flex: 1, background: 'var(--bg-input)', borderRadius: 14, padding: '10px 14px', border: '1px solid var(--border)' }}>
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => handleTyping(e.target.value)}
              onKeyDown={handleKey}
              placeholder="Type a message…"
              rows={1}
              style={{
                width: '100%',
                background: 'transparent',
                resize: 'none',
                fontSize: 14,
                color: 'var(--fg)',
                lineHeight: 1.5,
                border: 'none',
                outline: 'none',
                maxHeight: 120,
                overflowY: 'auto',
              }}
            />
          </div>
          <button
            onClick={() => send(input)}
            disabled={!input.trim() || sending}
            style={{
              width: 44,
              height: 44,
              borderRadius: 12,
              flexShrink: 0,
              background: input.trim() ? 'var(--primary)' : 'var(--bg-input)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: input.trim() ? '#fff' : 'var(--fg-subtle)',
              boxShadow: input.trim() ? '0 4px 12px rgba(74,142,240,0.35)' : 'none',
              transition: 'background 0.15s, transform 0.08s',
            }}
          >
            <Icon.Send size={18} />
          </button>
        </div>
        )}
      </div>

      {/* Context menu */}
      {contextMenu && (
        <MsgContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          isMine={messages.find((m) => m.id === contextMenu.msgId)?.senderId === currentUserId}
          onClose={() => setContextMenu(null)}
          onAction={async (action) => {
            const msgId = contextMenu.msgId
            const msg = messages.find((m) => m.id === msgId)
            if (action === 'copy' && msg) navigator.clipboard?.writeText(msg.content)
            if (action === 'recall') await onRecall(msgId)
            if (action === 'delete') await onDelete(msgId)
          }}
        />
      )}
    </div>
  )
}

// ── Message grouping + rendering ─────────────────────────────────────────
function groupedMessages(messages: Message[]) {
  return messages.reduce<Array<{ senderId: string; msgs: Message[] }>>((acc, msg) => {
    const last = acc[acc.length - 1]
    if (last && last.senderId === msg.senderId) {
      last.msgs.push(msg)
      return acc
    }
    acc.push({ senderId: msg.senderId, msgs: [msg] })
    return acc
  }, [])
}

function MessageGroup({
  group,
  conversation,
  currentUserId,
  onContextMenu,
  onPreviewImage,
}: {
  group: { senderId: string; msgs: Message[] }
  conversation: Conversation
  currentUserId: string
  onContextMenu: (e: MouseEvent, msgId: string) => void
  onPreviewImage: (src: string) => void
}) {
  const isMe = group.senderId === currentUserId
  // For group conversations, show the sender's avatar + name on others' messages.
  const member = conversation.members.find((m) => m.id === group.senderId)
  const contact = isMe ? null : (member ?? { name: conversation.contact.name, avatarUrl: conversation.contact.avatarUrl })

  return (
    <div style={{ display: 'flex', flexDirection: isMe ? 'row-reverse' : 'row', gap: 8, alignItems: 'flex-end' }}>
      {!isMe && contact && (
        <div style={{ flexShrink: 0, marginBottom: 20 }}>
          <Avatar name={contact.name} src={contact.avatarUrl} size={30} />
        </div>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, maxWidth: '70%' }}>
        {!isMe && conversation.type === 'group' && contact && (
          <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--fg-muted)', marginLeft: 4, marginBottom: 2 }}>
            {contact.name}
          </span>
        )}
        {group.msgs.map((msg, i) => (
          <MsgBubble
            key={msg.id}
            msg={msg}
            isMe={isMe}
            isFirst={i === 0}
            isLast={i === group.msgs.length - 1}
            onContextMenu={onContextMenu}
            onPreviewImage={onPreviewImage}
          />
        ))}
      </div>
    </div>
  )
}

function MsgBubble({
  msg,
  isMe,
  isFirst,
  isLast,
  onContextMenu,
  onPreviewImage,
}: {
  msg: Message
  isMe: boolean
  isFirst: boolean
  isLast: boolean
  onContextMenu: (e: MouseEvent, msgId: string) => void
  onPreviewImage: (src: string) => void
}) {
  const time = new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

  if (msg.recalled) {
    return (
      <div style={{ alignSelf: isMe ? 'flex-end' : 'flex-start', fontSize: 12, color: 'var(--fg-subtle)', fontStyle: 'italic', padding: '4px 8px' }}>
        ↩︎ Message recalled
      </div>
    )
  }

  const borderRadius = isMe
    ? `${isFirst ? 18 : 6}px ${isLast ? 4 : 6}px 6px 6px`
    : `${isFirst ? 6 : 6}px ${isLast ? 18 : 6}px 6px 18px`

  const bubbleStyle: CSSProperties = {
    maxWidth: '100%',
    padding: msg.type === 'image' ? 4 : '8px 14px',
    borderRadius,
    background: isMe ? 'var(--sent-bg)' : 'var(--recv-bg)',
    color: isMe ? 'var(--sent-fg)' : 'var(--recv-fg)',
    fontSize: 14,
    lineHeight: 1.5,
    boxShadow: 'var(--shadow-sm)',
    wordBreak: 'break-word',
    cursor: 'context-menu',
    position: 'relative',
  }

  return (
    <div
      className="anim-msg-in"
      onContextMenu={(e) => onContextMenu(e, msg.id)}
      style={{ display: 'flex', flexDirection: 'column', alignItems: isMe ? 'flex-end' : 'flex-start', gap: 2 }}
    >
      {msg.type === 'text' && (
        <div style={bubbleStyle}>
          {msg.content}
          <span style={{ fontSize: 10, color: isMe ? 'rgba(255,255,255,0.7)' : 'var(--fg-subtle)', marginLeft: 8, float: 'right', marginTop: 4 }}>
            {time}
          </span>
        </div>
      )}
      {msg.type === 'emoji' && (
        <div style={{ fontSize: 32, padding: '0 4px' }}>{msg.content}</div>
      )}
      {msg.type === 'image' && msg.fileUrl && (
        <div
          style={{ borderRadius, overflow: 'hidden', cursor: 'pointer', boxShadow: 'var(--shadow-sm)', maxWidth: 280 }}
          onClick={() => onPreviewImage(msg.fileUrl!)}
        >
          <img src={msg.fileUrl} alt={msg.content} style={{ width: '100%', display: 'block' }} />
        </div>
      )}
      {msg.type === 'file' && msg.fileUrl && (
        <a
          href={msg.fileUrl}
          download={msg.fileName}
          style={{
            ...bubbleStyle,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            textDecoration: 'none',
            maxWidth: 300,
          }}
        >
          <span style={{ fontSize: 20 }}>📎</span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'block', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {msg.fileName ?? msg.content}
            </span>
            {msg.fileSize && (
              <span style={{ fontSize: 11, color: isMe ? 'rgba(255,255,255,0.7)' : 'var(--fg-subtle)' }}>
                {formatBytes(msg.fileSize)}
              </span>
            )}
          </span>
          <Icon.Download size={16} />
        </a>
      )}
      {msg.type === 'voice' && msg.fileUrl && (
        <div style={bubbleStyle}>
          <VoiceMessage msg={msg} isMe={isMe} />
        </div>
      )}
    </div>
  )
}

function DateDivider({ label }: { label: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '4px 0 8px' }}>
      <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
      <span style={{ fontSize: 11, color: 'var(--fg-subtle)', fontWeight: 500, padding: '4px 12px', background: 'var(--bg-input)', borderRadius: 20 }}>
        {label}
      </span>
      <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
    </div>
  )
}

function EmojiPicker({ onSelect, onClose }: { onSelect: (e: string) => void; onClose: () => void }) {
  const ref = useClickOutside<HTMLDivElement>(onClose)
  return (
    <div
      ref={ref}
      className="anim-fade-in"
      style={{
        position: 'absolute',
        bottom: '100%',
        left: 0,
        marginBottom: 8,
        background: 'var(--bg-card)',
        border: '1px solid var(--border)',
        borderRadius: 14,
        padding: 12,
        boxShadow: 'var(--shadow-lg)',
        display: 'grid',
        gridTemplateColumns: 'repeat(8, 1fr)',
        gap: 4,
        zIndex: 100,
        width: 300,
      }}
    >
      {EMOJIS.map((e) => (
        <button
          key={e}
          onClick={() => {
            onSelect(e)
            onClose()
          }}
          style={{
            width: 34,
            height: 34,
            borderRadius: 8,
            fontSize: 20,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'transparent',
            border: 'none',
            cursor: 'pointer',
            transition: 'background 0.1s, transform 0.08s',
          }}
          onMouseEnter={(e2) => {
            e2.currentTarget.style.background = 'var(--bg-hover)'
            e2.currentTarget.style.transform = 'scale(1.15)'
          }}
          onMouseLeave={(e2) => {
            e2.currentTarget.style.background = 'transparent'
            e2.currentTarget.style.transform = 'scale(1)'
          }}
        >
          {e}
        </button>
      ))}
    </div>
  )
}

function MsgContextMenu({
  x,
  y,
  isMine,
  onClose,
  onAction,
}: {
  x: number
  y: number
  isMine: boolean
  onClose: () => void
  onAction: (action: string) => void
}) {
  const ref = useClickOutside<HTMLDivElement>(onClose)
  const items = [
    { icon: '📋', label: 'Copy', action: 'copy' },
    ...(isMine ? [{ icon: '↪️', label: 'Recall', action: 'recall' }] : []),
    { icon: '🗑️', label: 'Delete', action: 'delete', danger: true },
  ]
  const menuW = 160
  const menuH = items.length * 38 + 16
  const adjX = x + menuW > window.innerWidth ? x - menuW : x
  const adjY = y + menuH > window.innerHeight ? y - menuH : y

  return (
    <div
      ref={ref}
      className="anim-fade-in"
      style={{
        position: 'fixed',
        left: adjX,
        top: adjY,
        zIndex: 200,
        background: 'var(--bg-card)',
        border: '1px solid var(--border)',
        borderRadius: 12,
        padding: 8,
        boxShadow: 'var(--shadow-lg)',
        width: menuW,
      }}
    >
      {items.map((item) => (
        <button
          key={item.action}
          onClick={() => {
            onAction(item.action)
            onClose()
          }}
          style={{
            width: '100%',
            padding: '8px 12px',
            borderRadius: 8,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            background: 'transparent',
            border: 'none',
            cursor: 'pointer',
            fontSize: 13,
            color: 'danger' in item && item.danger ? '#EF4444' : 'var(--fg)',
            transition: 'background 0.1s',
          }}
          onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-hover)')}
          onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
        >
          <span style={{ fontSize: 14 }}>{item.icon}</span>
          <span style={{ fontWeight: 500 }}>{item.label}</span>
        </button>
      ))}
    </div>
  )
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export { formatTime }
