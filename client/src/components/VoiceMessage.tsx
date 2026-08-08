import { useRef, useState } from 'react'
import type { Message } from '../types'
import { Icon } from './icons'

// ════════════════════════════════════════════════════════════════════════════
//  VOICE MESSAGE BUBBLE
//
//  Renders a voice message as a play/pause button + duration + progress bar.
//  Uses a hidden <audio> element; progress is driven by `timeupdate`.
// ════════════════════════════════════════════════════════════════════════════

function fmtDuration(s: number): string {
  const m = Math.floor(s / 60)
  const sec = Math.floor(s % 60)
  return `${m}:${String(sec).padStart(2, '0')}`
}

export function VoiceMessage({ msg, isMe }: { msg: Message; isMe: boolean }) {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState(false)
  const [progress, setProgress] = useState(0)
  const duration = msg.duration ?? 0

  const toggle = () => {
    const el = audioRef.current
    if (!el) return
    if (playing) {
      el.pause()
    } else {
      el.play().catch(() => {})
    }
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 180, padding: '2px 4px' }}>
      <audio
        ref={audioRef}
        src={msg.fileUrl ?? undefined}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false)
          setProgress(0)
        }}
        onTimeUpdate={(e) => {
          const el = e.currentTarget
          setProgress(el.duration ? el.currentTime / el.duration : 0)
        }}
        preload="metadata"
      />
      <button
        onClick={toggle}
        title={playing ? 'Pause' : 'Play'}
        style={{
          width: 36,
          height: 36,
          borderRadius: '50%',
          flexShrink: 0,
          border: 'none',
          background: isMe ? 'rgba(255,255,255,0.25)' : 'var(--primary)',
          color: '#fff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
        }}
      >
        {playing ? <Icon.Pause size={16} /> : <Icon.Play size={16} />}
      </button>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 12, color: isMe ? 'rgba(255,255,255,0.85)' : 'var(--fg-muted)', marginBottom: 4 }}>
          {fmtDuration(duration)}
        </div>
        <div
          style={{
            height: 4,
            borderRadius: 2,
            background: isMe ? 'rgba(255,255,255,0.25)' : 'var(--bg-input)',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              width: `${Math.round(progress * 100)}%`,
              height: '100%',
              background: isMe ? '#fff' : 'var(--primary)',
              borderRadius: 2,
              transition: 'width 0.1s linear',
            }}
          />
        </div>
      </div>
    </div>
  )
}
