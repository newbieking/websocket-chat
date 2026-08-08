// ════════════════════════════════════════════════════════════════════════════
//  ICONS — inline SVG, stroke = currentColor so they inherit text color.
//  Keeping them inline (no icon lib) keeps the bundle tiny and theme-aware.
// ════════════════════════════════════════════════════════════════════════════
import type { CSSProperties } from 'react'

const base: CSSProperties = { display: 'block' }

function S({ size = 18, children, fill = 'none' }: { size?: number; children: React.ReactNode; fill?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" style={base}>
      {children}
    </svg>
  )
}

export const Icon = {
  Back: ({ size }: { size?: number }) => <S size={size}><path d="M15 18l-6-6 6-6" /></S>,
  Close: ({ size }: { size?: number }) => <S size={size}><path d="M18 6L6 18M6 6l12 12" /></S>,
  Search: ({ size }: { size?: number }) => <S size={size}><circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" /></S>,
  Send: ({ size }: { size?: number }) => <S size={size}><path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" /></S>,
  Emoji: ({ size }: { size?: number }) => <S size={size}><circle cx="12" cy="12" r="10" /><path d="M8 13s1.5 2 4 2 4-2 4-2" /><path d="M9 9h.01M15 9h.01" /></S>,
  Image: ({ size }: { size?: number }) => <S size={size}><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" fill="currentColor" /><path d="M21 15l-5-5L5 21" /></S>,
  Paperclip: ({ size }: { size?: number }) => <S size={size}><path d="M21.44 11.05l-9.19 9.19a6 6 0 01-8.49-8.49l9.19-9.19a4 4 0 015.66 5.66l-9.2 9.19a2 2 0 01-2.83-2.83l8.49-8.48" /></S>,
  Mic: ({ size }: { size?: number }) => <S size={size}><rect x="9" y="2" width="6" height="12" rx="3" /><path d="M5 10a7 7 0 0014 0M12 19v3" /></S>,
  Phone: ({ size }: { size?: number }) => <S size={size}><path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07A19.5 19.5 0 013.4 11.3 19.79 19.79 0 01.34 2.68 2 2 0 012.33.5h3a2 2 0 012 1.72 12.84 12.84 0 00.7 2.81 2 2 0 01-.45 2.11L6.09 8.91a16 16 0 006 6l1.77-1.77a2 2 0 012.11-.45 12.84 12.84 0 002.81.7A2 2 0 0122 16.92z" /></S>,
  Video: ({ size }: { size?: number }) => <S size={size}><polygon points="23 7 16 12 23 17 23 7" /><rect x="1" y="5" width="15" height="14" rx="2" /></S>,
  More: ({ size }: { size?: number }) => <S size={size}><circle cx="12" cy="5" r="1.5" fill="currentColor" /><circle cx="12" cy="12" r="1.5" fill="currentColor" /><circle cx="12" cy="19" r="1.5" fill="currentColor" /></S>,
  Chat: ({ size }: { size?: number }) => <S size={size}><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" /></S>,
  Users: ({ size }: { size?: number }) => <S size={size}><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" /></S>,
  Settings: ({ size }: { size?: number }) => <S size={size}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 01-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" /></S>,
  Plus: ({ size }: { size?: number }) => <S size={size}><path d="M12 5v14M5 12h14" /></S>,
  Sun: ({ size }: { size?: number }) => <S size={size}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M2 12h2M20 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" /></S>,
  Moon: ({ size }: { size?: number }) => <S size={size}><path d="M21 12.79A9 9 0 1111.21 3a7 7 0 009.79 9.79z" /></S>,
  Logout: ({ size }: { size?: number }) => <S size={size}><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9" /></S>,
  Trash: ({ size }: { size?: number }) => <S size={size}><path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" /></S>,
  Recall: ({ size }: { size?: number }) => <S size={size}><path d="M3 12a9 9 0 019-9 9 9 0 016.7 3M21 12a9 9 0 01-9 9 9 9 0 01-6.7-3" /><path d="M21 3v6h-6M3 21v-6h6" /></S>,
  Copy: ({ size }: { size?: number }) => <S size={size}><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" /></S>,
  Reply: ({ size }: { size?: number }) => <S size={size}><path d="M9 17l-5-5 5-5M4 12h11a4 4 0 014 4v2" /></S>,
  Edit: ({ size }: { size?: number }) => <S size={size}><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7" /><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z" /></S>,
  Check: ({ size }: { size?: number }) => <S size={size}><path d="M20 6L9 17l-5-5" /></S>,
  Download: ({ size }: { size?: number }) => <S size={size}><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3" /></S>,
  Play: ({ size }: { size?: number }) => <S size={size} fill="currentColor"><polygon points="6 4 20 12 6 20 6 4" /></S>,
  Pause: ({ size }: { size?: number }) => <S size={size} fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></S>,
}
