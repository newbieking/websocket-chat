import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  Conversation,
  Message,
  MessageType,
  UserStatus,
} from '../types'
import { api } from '../lib/api'
import { emitAck, getSocket, on } from '../lib/socket'

// ════════════════════════════════════════════════════════════════════════════
//  USE CHAT
//
//  Central store for the chat experience. Holds the conversation list + the
//  message history of the active conversation, and wires every realtime
//  socket event into state updates. Components stay dumb.
//
//  Dedup: messages are keyed by id. The sender gets its own message back via
//  `message:broadcast` (room) and via the send ack — both paths go through the
//  same dedup, so neither optimistic nor ack-based updates double-render.
// ════════════════════════════════════════════════════════════════════════════

export function useChat(currentUserId: string) {
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [loadingConvos, setLoadingConvos] = useState(true)
  const [loadingMessages, setLoadingMessages] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [typingUsers, setTypingUsers] = useState<Record<string, boolean>>({})
  const [presence, setPresence] = useState<Record<string, UserStatus>>({})
  const [socketConnected, setSocketConnected] = useState(false)

  // Refs to avoid stale closures inside socket listeners.
  const activeIdRef = useRef<string | null>(null)
  const messagesRef = useRef<Message[]>([])
  const seenIdsRef = useRef<Set<string>>(new Set())
  activeIdRef.current = activeId
  messagesRef.current = messages

  // ── Load conversation list ────────────────────────────────────────────
  const refreshConversations = useCallback(async () => {
    try {
      const list = await api.listConversations()
      setConversations(list)
      // Seed presence from contact data.
      const p: Record<string, UserStatus> = {}
      for (const c of list) p[c.contact.id] = c.contact.status
      setPresence((prev) => ({ ...prev, ...p }))
    } finally {
      setLoadingConvos(false)
    }
  }, [])

  useEffect(() => {
    refreshConversations()
  }, [refreshConversations])

  // ── Selecting a conversation: load history + join room + mark read ─────
  const selectConversation = useCallback(async (id: string) => {
    setActiveId(id)
    setLoadingMessages(true)
    setMessages([])
    setTypingUsers({})
    seenIdsRef.current = new Set()
    try {
      const page = await api.getHistory(id)
      const sorted = [...page.messages].sort((a, b) => a.seq - b.seq)
      seenIdsRef.current = new Set(sorted.map((m) => m.id))
      setMessages(sorted)
      setHasMore(page.hasMore)
      // Join the room for typing/receipts + mark read.
      emitAck('conversation:join', id).catch(() => {})
      api.markRead(id).catch(() => {})
    } finally {
      setLoadingMessages(false)
    }
  }, [])

  // ── Load older messages (pagination) ──────────────────────────────────
  const loadMore = useCallback(async () => {
    if (!activeId || !hasMore || loadingMessages) return
    const oldest = messagesRef.current[0]
    if (!oldest) return
    setLoadingMessages(true)
    try {
      const page = await api.getHistory(activeId, oldest.seq)
      const older = [...page.messages].sort((a, b) => a.seq - b.seq)
      for (const m of older) seenIdsRef.current.add(m.id)
      setMessages((prev) => [...older, ...prev])
      setHasMore(page.hasMore)
    } finally {
      setLoadingMessages(false)
    }
  }, [activeId, hasMore, loadingMessages])

  // ── Send a message ────────────────────────────────────────────────────
  // We send via the socket (low latency) and fall back to REST if it's not
  // connected. Either way the returned message is added to local state.
  const sendMessage = useCallback(
    async (input: {
      content: string
      type?: MessageType
      fileName?: string
      fileSize?: number
      fileUrl?: string
      duration?: number
    }) => {
      if (!activeId) return
      const clientId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      const payload = {
        conversationId: activeId,
        type: input.type ?? 'text',
        content: input.content,
        clientId,
        fileName: input.fileName,
        fileSize: input.fileSize,
        fileUrl: input.fileUrl,
        duration: input.duration,
      }

      // Optimistic: add a temporary message so the UI reacts instantly.
      const tempMsg: Message = {
        id: `optimistic-${clientId}`,
        conversationId: activeId,
        senderId: currentUserId,
        seq: -1,
        type: payload.type,
        content: payload.content,
        fileName: payload.fileName ?? null,
        fileSize: payload.fileSize ?? null,
        fileUrl: payload.fileUrl ?? null,
        duration: payload.duration ?? null,
        recalled: false,
        clientId,
        createdAt: new Date().toISOString(),
      }
      setMessages((prev) => [...prev, tempMsg])

      try {
        const ack = await emitAck<{ ok: boolean; message?: Message; error?: string }>(
          'message:send',
          payload,
        )
        if (ack?.ok && ack.message) {
          upsertMessage(ack.message)
          // Update conversation preview locally.
          updateConversationPreview(activeId, ack.message)
        } else {
          throw new Error(ack?.error ?? 'Send failed')
        }
      } catch {
        // Socket failed or returned error → fall back to REST.
        try {
          const msg = await api.sendMessage(payload)
          upsertMessage(msg)
          updateConversationPreview(activeId, msg)
        } catch {
          // Remove the optimistic message on total failure.
          setMessages((prev) => prev.filter((m) => m.id !== tempMsg.id))
          throw new Error('Message failed to send')
        }
      }
    },
    [activeId, currentUserId],
  )

  // Insert or replace a message (dedup by id; replace optimistic by clientId).
  const upsertMessage = useCallback((msg: Message) => {
    if (seenIdsRef.current.has(msg.id)) return
    seenIdsRef.current.add(msg.id)
    setMessages((prev) => {
      // Replace an optimistic placeholder with the same clientId.
      const filtered = prev.filter(
        (m) => m.id !== `optimistic-${msg.clientId}` && m.id !== msg.id,
      )
      const next = [...filtered, msg].sort((a, b) => a.seq - b.seq)
      return next
    })
  }, [])

  const updateConversationPreview = useCallback((convId: string, msg: Message) => {
    setConversations((prev) =>
      prev
        .map((c) =>
          c.id === convId
            ? {
                ...c,
                lastMessage: msg.type === 'text' || msg.type === 'emoji' ? msg.content : msg.type === 'image' ? '📷 Photo' : msg.type === 'voice' ? `🎙 Voice ${Math.round(msg.duration ?? 0)}s` : `📎 ${msg.fileName ?? 'File'}`,
                lastMessageAt: msg.createdAt,
                lastMessageSender: msg.senderId,
                updatedAt: msg.createdAt,
              }
            : c,
        )
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()),
    )
  }, [])

  // ── Realtime subscriptions ───────────────────────────────────────────
  useEffect(() => {
    const offs: Array<() => void> = []

    // Track connection state.
    const s = getSocket()
    if (s) {
      const onConn = () => setSocketConnected(true)
      const onDisc = () => setSocketConnected(false)
      s.on('connect', onConn)
      s.on('disconnect', onDisc)
      setSocketConnected(s.connected)
      offs.push(() => {
        s.off('connect', onConn)
        s.off('disconnect', onDisc)
      })
    }

    // New message delivered to me (from someone else).
    offs.push(
      on<Message>('message:new', (msg) => {
        if (msg.conversationId !== activeIdRef.current) {
          // Not viewing this conversation → bump unread + preview.
          setConversations((prev) =>
            prev
              .map((c) =>
                c.id === msg.conversationId
                  ? {
                      ...c,
                      unreadCount: c.unreadCount + 1,
                      lastMessage: msg.type === 'text' || msg.type === 'emoji' ? msg.content : msg.type === 'image' ? '📷 Photo' : msg.type === 'voice' ? `🎙 Voice ${Math.round(msg.duration ?? 0)}s` : `📎 ${msg.fileName ?? 'File'}`,
                      lastMessageAt: msg.createdAt,
                      lastMessageSender: msg.senderId,
                      updatedAt: msg.createdAt,
                    }
                  : c,
              )
              .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()),
          )
          return
        }
        upsertMessage(msg)
        updateConversationPreview(msg.conversationId, msg)
        // Auto mark-read since we're viewing it.
        emitAck('message:read', msg.conversationId).catch(() => {})
      }),
    )

    // Broadcast to the conversation room (includes my own sends).
    offs.push(
      on<Message>('message:broadcast', (msg) => {
        if (msg.senderId === currentUserId) {
          // My own message — already handled by the send ack. Just ensure it's present.
          upsertMessage(msg)
          return
        }
        if (msg.conversationId === activeIdRef.current) {
          upsertMessage(msg)
          updateConversationPreview(msg.conversationId, msg)
        }
      }),
    )

    // Read receipts.
    offs.push(
      on<{ conversationId: string; userId: string; lastReadSeq: number }>('message:read', (p) => {
        if (p.userId === currentUserId) return
        // Someone else read; we could show "seen" indicators. For now just
        // clear typing for that user.
        setTypingUsers((prev) => {
          const next = { ...prev }
          delete next[p.userId]
          return next
        })
      }),
    )

    // Conversation updated → refetch that conversation.
    offs.push(
      on<{ conversationId: string }>('conversation:updated', ({ conversationId }) => {
        // Only refetch if it's not the active one (active updates locally).
        if (conversationId !== activeIdRef.current) {
          api.getConversation(conversationId).then((conv) => {
            setConversations((prev) => {
              const exists = prev.some((c) => c.id === conv.id)
              const next = exists ? prev.map((c) => (c.id === conv.id ? conv : c)) : [conv, ...prev]
              return next.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
            })
          })
        }
      }),
    )

    // Presence updates.
    offs.push(
      on<{ userId: string; status: UserStatus; online: boolean }>('presence:update', (p) => {
        setPresence((prev) => ({ ...prev, [p.userId]: p.status }))
      }),
    )

    // Typing.
    offs.push(
      on<{ conversationId: string; userId: string; isTyping: boolean }>('typing', (p) => {
        if (p.conversationId !== activeIdRef.current || p.userId === currentUserId) return
        setTypingUsers((prev) => {
          const next = { ...prev }
          if (p.isTyping) next[p.userId] = true
          else delete next[p.userId]
          return next
        })
      }),
    )

    return () => offs.forEach((o) => o())
  }, [currentUserId, upsertMessage, updateConversationPreview])

  // ── Typing indicator ──────────────────────────────────────────────────
  const lastTypingEmit = useRef(0)
  const sendTyping = useCallback(
    (isTyping: boolean) => {
      if (!activeId) return
      const now = Date.now()
      // Throttle: emit at most once per 1.5s while typing.
      if (isTyping && now - lastTypingEmit.current < 1500) return
      lastTypingEmit.current = now
      getSocket()?.emit('typing', { conversationId: activeId, isTyping })
    },
    [activeId],
  )

  // ── Recall / delete ───────────────────────────────────────────────────
  const recallMessage = useCallback(async (messageId: string) => {
    const updated = await api.recallMessage(messageId)
    setMessages((prev) => prev.map((m) => (m.id === messageId ? updated : m)))
  }, [])

  const deleteMessage = useCallback(async (messageId: string) => {
    await api.deleteMessage(messageId)
    setMessages((prev) => prev.filter((m) => m.id !== messageId))
  }, [])

  // ── Open / create conversations ──────────────────────────────────────
  const openDirect = useCallback(
    async (userId: string) => {
      const conv = await api.openDirect(userId)
      setConversations((prev) => {
        const exists = prev.some((c) => c.id === conv.id)
        const next = exists ? prev.map((c) => (c.id === conv.id ? conv : c)) : [conv, ...prev]
        return next.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      })
      await selectConversation(conv.id)
      return conv
    },
    [selectConversation],
  )

  const createGroup = useCallback(
    async (name: string, memberIds: string[]) => {
      const conv = await api.createGroup(name, memberIds)
      setConversations((prev) => [conv, ...prev])
      await selectConversation(conv.id)
      return conv
    },
    [selectConversation],
  )

  // Request presence for a set of users.
  const requestPresence = useCallback((userIds: string[]) => {
    if (!userIds.length) return
    emitAck<Record<string, UserStatus>>('presence:request', userIds)
      .then((result) => {
        if (result) setPresence((prev) => ({ ...prev, ...result }))
      })
      .catch(() => {})
  }, [])

  return {
    conversations,
    activeId,
    activeConversation: conversations.find((c) => c.id === activeId) ?? null,
    messages,
    loadingConvos,
    loadingMessages,
    hasMore,
    typingUsers,
    presence,
    socketConnected,
    selectConversation,
    loadMore,
    sendMessage,
    sendTyping,
    recallMessage,
    deleteMessage,
    openDirect,
    createGroup,
    refreshConversations,
    requestPresence,
  }
}
