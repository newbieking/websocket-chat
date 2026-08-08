import { useEffect, useRef, useState } from 'react'
import { IconBtn } from './ui'
import { Icon } from './icons'

// ════════════════════════════════════════════════════════════════════════════
//  VOICE RECORDER
//
//  Inline recording UI shown in place of the text composer. Auto-starts on
//  mount (requests mic permission), shows a live timer, and exposes two
//  actions: cancel (discard) or send (stop + emit the blob).
//  Hard cap at MAX_DURATION seconds — auto-sends when reached so the user
//  never has to babysit a long recording.
// ════════════════════════════════════════════════════════════════════════════

const MAX_DURATION = 60

// Pick a supported audio mime type across browsers (Chrome→webm, Safari→mp4).
function pickMime(): string {
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg']
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c)) return c
  }
  return ''
}

export function VoiceRecorder({
  onSend,
  onCancel,
}: {
  onSend: (blob: Blob, duration: number) => void
  onCancel: () => void
}) {
  const [seconds, setSeconds] = useState(0)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const streamRef = useRef<MediaStream | null>(null)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const startRef = useRef(0)
  // Guard against double-send (auto-stop + manual send racing).
  const sentRef = useRef(false)

  const cleanup = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    recorderRef.current = null
  }

  // Auto-start recording on mount.
  useEffect(() => {
    let cancelled = false
    const start = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        streamRef.current = stream
        const mime = pickMime()
        const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream)
        recorderRef.current = recorder
        chunksRef.current = []
        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) chunksRef.current.push(e.data)
        }
        recorder.start()
        startRef.current = Date.now()
        timerRef.current = setInterval(() => {
          const elapsed = Math.floor((Date.now() - startRef.current) / 1000)
          setSeconds(elapsed)
          if (elapsed >= MAX_DURATION) stop(true)
        }, 200)
      } catch {
        // Mic denied or unavailable → bail out.
        onCancel()
      }
    }
    start()
    return () => {
      cancelled = true
      cleanup()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const stop = (auto = false) => {
    const recorder = recorderRef.current
    if (!recorder || recorder.state === 'inactive') {
      cleanup()
      if (auto) onCancel()
      return
    }
    if (timerRef.current) clearInterval(timerRef.current)
    const duration = Math.min(
      Math.max(1, Math.round((Date.now() - startRef.current) / 1000)),
      MAX_DURATION,
    )
    recorder.onstop = () => {
      if (sentRef.current) return
      sentRef.current = true
      const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' })
      onSend(blob, duration)
      cleanup()
    }
    recorder.stop()
  }

  const cancel = () => {
    if (timerRef.current) clearInterval(timerRef.current)
    const recorder = recorderRef.current
    if (recorder && recorder.state !== 'inactive') {
      recorder.onstop = () => {}
      recorder.stop()
    }
    cleanup()
    onCancel()
  }

  const mm = String(Math.floor(seconds / 60))
  const ss = String(seconds % 60).padStart(2, '0')

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, padding: '0 8px' }}>
      <span
        style={{
          width: 10,
          height: 10,
          borderRadius: '50%',
          background: '#ef4444',
          flexShrink: 0,
          animation: 'pulse 1.2s infinite',
        }}
      />
      <span
        style={{
          fontSize: 14,
          color: 'var(--fg)',
          fontVariantNumeric: 'tabular-nums',
          minWidth: 44,
          fontWeight: 500,
        }}
      >
        {mm}:{ss}
      </span>
      <span style={{ fontSize: 12, color: 'var(--fg-muted)' }}>Recording…</span>
      <div style={{ flex: 1 }} />
      <IconBtn title="Discard" onClick={cancel}>
        <Icon.Trash size={18} />
      </IconBtn>
      <button
        onClick={() => stop()}
        title="Send voice message"
        style={{
          width: 44,
          height: 44,
          borderRadius: 12,
          flexShrink: 0,
          background: 'var(--primary)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#fff',
          boxShadow: '0 4px 12px rgba(74,142,240,0.35)',
          border: 'none',
          cursor: 'pointer',
        }}
      >
        <Icon.Send size={18} />
      </button>
    </div>
  )
}
