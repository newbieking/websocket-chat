import { io, type Socket } from 'socket.io-client'

// ════════════════════════════════════════════════════════════════════════════
//  SOCKET CLIENT
//
//  Single shared Socket.IO connection authenticated with the access token.
//  On token expiry the server rejects the handshake; the auth layer calls
//  `reconnect()` after refreshing. We expose the raw socket for `emit` with
//  ack callbacks and a thin `on` helper that returns an unsubscribe fn.
// ════════════════════════════════════════════════════════════════════════════

let socket: Socket | null = null

export function getSocket(): Socket | null {
  return socket
}

export function connectSocket(accessToken: string): Socket {
  // Reuse if already connected with a valid token.
  if (socket?.connected) return socket
  if (socket) {
    socket.removeAllListeners()
    socket.disconnect()
  }

  socket = io({
    auth: { token: accessToken },
    transports: ['websocket'],
    autoConnect: true,
    reconnection: true,
    reconnectionDelay: 500,
    reconnectionDelayMax: 5000,
  })

  return socket
}

// Reconnect with a fresh token (called after a refresh).
export function reconnectSocket(accessToken: string): void {
  if (!socket) return
  socket.auth = { token: accessToken }
  socket.disconnect().connect()
}

export function disconnectSocket(): void {
  if (socket) {
    socket.removeAllListeners()
    socket.disconnect()
    socket = null
  }
}

// Typed event subscription helper. Returns an unsubscribe function.
export function on<T>(event: string, handler: (payload: T) => void): () => void {
  if (!socket) return () => {}
  const wrapped = (...args: unknown[]) => handler(args[0] as T)
  socket.on(event, wrapped)
  return () => socket?.off(event, wrapped)
}

// Emit with a promise-based ack.
export function emitAck<T>(event: string, ...args: unknown[]): Promise<T> {
  return new Promise((resolve, reject) => {
    const s = getSocket()
    if (!s || !s.connected) {
      reject(new Error('Socket not connected'))
      return
    }
    s.emit(event, ...args, (ack: T) => resolve(ack))
  })
}
