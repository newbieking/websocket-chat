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
//
//  Failure handling: if the mic is unavailable / denied / blocked by a
//  non-secure context, we surface an error message with Retry + Cancel
//  actions instead of silently exiting, so the user knows what went wrong.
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

// Translate a getUserMedia error into a human-friendly message.
function describeMicError(err: unknown): string {
  if (err instanceof DOMException) {
    switch (err.name) {
      case 'NotAllowedError':
      case 'SecurityError':
        return '麦克风权限被拒绝，请在浏览器设置中授权后重试'
      case 'NotFoundError':
      case 'OverconstrainedError':
        return '未检测到可用的麦克风设备'
      case 'NotReadableError':
        return '麦克风被其他程序占用，请关闭后重试'
      default:
        return `麦克风无法访问：${err.message || err.name}`
    }
  }
  return '麦克风无法访问，请检查设备与权限'
}

export function VoiceRecorder({
  onSend,
  onCancel,
}: {
  onSend: (blob: Blob, duration: number) => void
  onCancel: () => void
}) {
  const [seconds, setSeconds] = useState(0)
  const [error, setError] = useState<string | null>(null)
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

  // Request mic + start recording. Surface failures as an error state rather
  // than silently exiting, so the user can retry or cancel deliberately.
  const start = async () => {
    setError(null)
    // Secure-context check: getUserMedia only works on localhost or HTTPS.
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('当前环境不支持麦克风录制，请通过 HTTPS 或 localhost 访问')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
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
      setSeconds(0)
      timerRef.current = setInterval(() => {
        const elapsed = Math.floor((Date.now() - startRef.current) / 1000)
        setSeconds(elapsed)
        if (elapsed >= MAX_DURATION) stop(true)
      }, 200)
    } catch (err) {
      cleanup()
      setError(describeMicError(err))
    }
  }

  // Auto-start recording on mount.
  useEffect(() => {
    let cancelled = false
    const begin = async () => {
      await start()
      if (cancelled) cleanup()
    }
    begin()
    return () => {
      cancelled = true
      cleanup()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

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

  // Error state: show a message + retry/cancel instead of silently exiting.
  if (error) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, padding: '0 8px' }}>
        <span style={{ fontSize: 16, flexShrink: 0 }}>🎙</span>
        <span
          style={{
            fontSize: 13,
            color: '#ef4444',
            flex: 1,
            minWidth: 0,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {error}
        </span>
        <IconBtn title="Retry" onClick={start}>
          <Icon.Recall size={18} />
        </IconBtn>
        <IconBtn title="Cancel" onClick={cancel}>
          <Icon.Close size={18} />
        </IconBtn>
      </div>
    )
  }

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
