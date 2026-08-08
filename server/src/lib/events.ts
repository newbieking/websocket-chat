import { EventEmitter } from 'node:events'

// ════════════════════════════════════════════════════════════════════════════
//  INTERNAL EVENT BUS
//
//  Decouples persistence (REST + service layer) from realtime delivery
//  (Socket.IO). The service emits a domain event after committing a tx; the
//  realtime layer subscribes and fans out to the right sockets. This keeps the
//  "what happened" (DB) separate from "who hears it" (transport).
// ════════════════════════════════════════════════════════════════════════════

export interface DomainEvents {
  on(event: 'message:created', listener: (p: MessageCreatedPayload) => void): this
  on(event: 'conversation:updated', listener: (p: ConversationUpdatedPayload) => void): this
  on(event: 'message:read', listener: (p: MessageReadPayload) => void): this
  on(event: 'presence:update', listener: (p: PresenceUpdatePayload) => void): this
  on(event: string, listener: (...args: any[]) => void): this
}

export interface MessageCreatedPayload {
  message: SerializedMessage
  conversationId: string
  recipientIds: string[] // members who should receive it (excludes sender)
}

export interface ConversationUpdatedPayload {
  conversationId: string
  userIds: string[] // members whose conversation list should refresh
}

export interface MessageReadPayload {
  conversationId: string
  userId: string
  lastReadSeq: number
  // Other members who need to see updated read receipts
  recipientIds: string[]
}

export interface PresenceUpdatePayload {
  userId: string
  status: string
}

export interface SerializedMessage {
  id: string
  conversationId: string
  senderId: string
  seq: number
  type: string
  content: string
  fileName: string | null
  fileSize: number | null
  fileUrl: string | null
  duration: number | null
  recalled: boolean
  clientId: string | null
  createdAt: string
}

class TypedEmitter extends EventEmitter implements DomainEvents {}
export const bus = new TypedEmitter()
bus.setMaxListeners(50)
