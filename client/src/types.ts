// ════════════════════════════════════════════════════════════════════════════
//  SHARED TYPES
//  These mirror the server's serialization shapes (see server conversation/
//  message serializers). Keeping them in one place means the client and the
//  contract agree on field names without generating code.
// ════════════════════════════════════════════════════════════════════════════

export type UserStatus = 'online' | 'offline' | 'busy' | 'away'

export interface User {
  id: string
  username: string
  email: string
  displayName: string
  avatarUrl: string | null
  bio: string | null
  status: UserStatus
}

export type ConversationType = 'chat' | 'group'
export type MessageType = 'text' | 'image' | 'file' | 'emoji' | 'voice'

export interface Contact {
  id: string
  name: string
  username: string | null
  avatarUrl: string | null
  bio: string | null
  status: UserStatus
}

export interface MemberInfo {
  id: string
  name: string
  username: string
  avatarUrl: string | null
  role: 'owner' | 'admin' | 'member'
  status: UserStatus
}

export interface Conversation {
  id: string
  type: ConversationType
  name: string | null
  avatarUrl: string | null
  contact: Contact
  memberCount: number
  members: MemberInfo[]
  lastMessage: string
  lastMessageAt: string | null
  lastMessageSender: string | null
  unreadCount: number
  lastReadSeq: number
  updatedAt: string
}

export interface Message {
  id: string
  conversationId: string
  senderId: string
  seq: number
  type: MessageType
  content: string
  fileName?: string | null
  fileSize?: number | null
  fileUrl?: string | null
  duration?: number | null
  recalled: boolean
  clientId?: string | null
  createdAt: string
}

export interface HistoryPage {
  messages: Message[]
  hasMore: boolean
}

export interface StoredFile {
  key: string
  url: string
  size: number
  mimetype: string
  originalName: string
}

export interface MediaItem {
  id: string
  url: string
  fileName: string
  fileSize: number
  type: string
  createdAt: string
}

export interface MediaPage {
  items: MediaItem[]
  hasMore: boolean
}

export interface FriendRequest {
  id: string
  from?: User
  to?: User
  message?: string | null
}

// ── Realtime event payloads ─────────────────────────────────────────────
export interface TypingPayload {
  conversationId: string
  userId: string
  isTyping: boolean
}
export interface ReadPayload {
  conversationId: string
  userId: string
  lastReadSeq: number
}
export interface PresencePayload {
  userId: string
  status: UserStatus
  online: boolean
}
export interface ConversationUpdatedPayload {
  conversationId: string
}

// ── Auth ─────────────────────────────────────────────────────────────────
export interface AuthResponse {
  user: User
  accessToken: string
  refreshToken: string
}
