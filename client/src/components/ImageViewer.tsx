import { useEffect, useState } from 'react'
import { IconBtn } from './ui'
import { Icon } from './icons'

// Full-screen image viewer with click-to-close + Esc support.
export function ImageViewer({ src, onClose }: { src: string; onClose: () => void }) {
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    // Lock scroll while open.
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [onClose])

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 300,
        background: 'rgba(0,0,0,0.92)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
      }}
    >
      <div
        style={{
          position: 'absolute',
          top: 16,
          right: 16,
          zIndex: 1,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <IconBtn
          onClick={onClose}
          size={40}
          title="Close"
        >
          <Icon.Close size={20} />
        </IconBtn>
      </div>

      {!loaded && (
        <div style={{ position: 'absolute', color: '#fff', fontSize: 14 }}>Loading…</div>
      )}
      <img
        src={src}
        alt="Preview"
        onLoad={() => setLoaded(true)}
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: '100%',
          maxHeight: '100%',
          borderRadius: 8,
          display: loaded ? 'block' : 'none',
          boxShadow: '0 10px 40px rgba(0,0,0,0.5)',
        }}
      />
    </div>
  )
}
