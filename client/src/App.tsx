import AuthPage from './pages/AuthPage'
import { ChatApp } from './pages/ChatApp'
import { useAuth } from './context/AuthContext'
import { FullLoader } from './components/ui'

// Top-level gate: AuthPage until signed in, then the full ChatApp.
export default function App() {
  const { user, loading } = useAuth()

  if (loading) return <FullLoader label="Loading…" />
  if (!user) return <AuthPage />
  return <ChatApp />
}
