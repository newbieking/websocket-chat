import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useChat } from '../hooks/useChat'
import { Sidebar } from '../components/Sidebar'
import { ChatWorkspace } from '../components/ChatWorkspace'
import { InfoPanel } from '../components/InfoPanel'
import { ImageViewer } from '../components/ImageViewer'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { api } from '../lib/api'
import type { User } from '../types'

// ════════════════════════════════════════════════════════════════════════════
//  CHAT APP
//  Responsive shell:
//   • Desktop  → sidebar | chat | info (3 columns)
//   • Mobile   → one of the three panes at a time, navigated by state.
// ════════════════════════════════════════════════════════════════════════════

export function ChatApp() {
  const { user, loading } = useAuth()
  const chat = useChat(user?.id ?? '')
  const isDesktop = useMediaQuery('(min-width: 768px)')
  const [showInfo, setShowInfo] = useState(false)
  const [viewerImage, setViewerImage] = useState<string | null>(null)

  // On mobile, `mobileView` drives which pane is visible.
  const [mobileView, setMobileView] = useState<'list' | 'chat'>('list')

  // When selecting a conversation on mobile, switch to the chat pane.
  const handleSelect = useCallback(
    (id: string) => {
      chat.selectConversation(id)
      if (!isDesktop) setMobileView('chat')
    },
    [chat, isDesktop],
  )

  // When the active conversation changes back to null (e.g. after leaving),
  // return to the list on mobile.
  useEffect(() => {
    if (!chat.activeId && !isDesktop) setMobileView('list')
  }, [chat.activeId, isDesktop])

  const handleBack = useCallback(() => setMobileView('list'), [])

  const handleOpenDirect = useCallback(
    async (u: User) => {
      await chat.openDirect(u.id)
      if (!isDesktop) setMobileView('chat')
    },
    [chat, isDesktop],
  )

  const handleCreateGroup = useCallback(
    async (users: User[], groupName: string) => {
      await chat.createGroup(groupName, users.map((u) => u.id))
      if (!isDesktop) setMobileView('chat')
    },
    [chat, isDesktop],
  )

  const handleLeaveGroup = useCallback(
    async (conversationId: string) => {
      await api.leaveConversation(conversationId)
      setShowInfo(false)
      chat.refreshConversations()
      // Reset active conversation.
      if (chat.activeId === conversationId) {
        chat.selectConversation('')
      }
    },
    [chat],
  )

  if (loading || !user) {
    // The AuthContext gates this page, but guard against a flash.
    return null
  }

  const activeConv = chat.activeConversation

  // ── Desktop: 3-column ─────────────────────────────────────────────────
  if (isDesktop) {
    return (
      <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: 'var(--bg)' }}>
        <div style={{ width: 340, flexShrink: 0, borderRight: '1px solid var(--border)' }}>
          <Sidebar
            conversations={chat.conversations}
            activeId={chat.activeId}
            presence={chat.presence}
            onSelect={handleSelect}
            onOpenDirect={handleOpenDirect}
            onCreateGroup={handleCreateGroup}
          />
        </div>
        {activeConv ? (
          <ChatWorkspace
            conversation={activeConv}
            messages={chat.messages}
            loading={chat.loadingMessages}
            hasMore={chat.hasMore}
            typingUsers={chat.typingUsers}
            currentUserId={user.id}
            contactStatus={chat.presence[activeConv.contact.id] ?? activeConv.contact.status}
            onSend={chat.sendMessage}
            onTyping={chat.sendTyping}
            onLoadMore={chat.loadMore}
            onRecall={chat.recallMessage}
            onDelete={chat.deleteMessage}
            onToggleInfo={() => setShowInfo((s) => !s)}
            onPreviewImage={setViewerImage}
          />
        ) : (
          <EmptyChat />
        )}
        {showInfo && activeConv && (
          <InfoPanel
            conversation={activeConv}
            presence={chat.presence}
            currentUserId={user.id}
            onClose={() => setShowInfo(false)}
            onLeaveGroup={handleLeaveGroup}
          />
        )}
        {viewerImage && <ImageViewer src={viewerImage} onClose={() => setViewerImage(null)} />}
      </div>
    )
  }

  // ── Mobile: single pane ───────────────────────────────────────────────
  return (
    <div style={{ height: '100vh', overflow: 'hidden', background: 'var(--bg)' }}>
      {mobileView === 'list' ? (
        <Sidebar
          conversations={chat.conversations}
          activeId={chat.activeId}
          presence={chat.presence}
          onSelect={handleSelect}
          onOpenDirect={handleOpenDirect}
          onCreateGroup={handleCreateGroup}
        />
      ) : activeConv ? (
        <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
          <ChatWorkspace
            conversation={activeConv}
            messages={chat.messages}
            loading={chat.loadingMessages}
            hasMore={chat.hasMore}
            typingUsers={chat.typingUsers}
            currentUserId={user.id}
            contactStatus={chat.presence[activeConv.contact.id] ?? activeConv.contact.status}
            onBack={handleBack}
            onSend={chat.sendMessage}
            onTyping={chat.sendTyping}
            onLoadMore={chat.loadMore}
            onRecall={chat.recallMessage}
            onDelete={chat.deleteMessage}
            onToggleInfo={() => setShowInfo((s) => !s)}
            onPreviewImage={setViewerImage}
          />
          {showInfo && (
            <div
              style={{
                position: 'fixed',
                inset: 0,
                zIndex: 100,
                background: 'rgba(0,0,0,0.4)',
              }}
              onClick={() => setShowInfo(false)}
            >
              <div
                style={{ position: 'absolute', right: 0, top: 0, height: '100%' }}
                onClick={(e) => e.stopPropagation()}
              >
                <InfoPanel
                  conversation={activeConv}
                  presence={chat.presence}
                  currentUserId={user.id}
                  onClose={() => setShowInfo(false)}
                  onLeaveGroup={handleLeaveGroup}
                />
              </div>
            </div>
          )}
        </div>
      ) : (
        <EmptyChat />
      )}
      {viewerImage && <ImageViewer src={viewerImage} onClose={() => setViewerImage(null)} />}
    </div>
  )
}

function EmptyChat() {
  return (
    <div
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 16,
        color: 'var(--fg-muted)',
      }}
    >
      <div
        style={{
          width: 80,
          height: 80,
          borderRadius: 24,
          background: 'var(--bg-input)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 40,
        }}
      >
        💬
      </div>
      <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--fg)' }}>Your messages</div>
      <div style={{ fontSize: 13 }}>Select a conversation or start a new chat.</div>
    </div>
  )
}
