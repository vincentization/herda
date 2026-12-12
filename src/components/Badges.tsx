// Abzeichen: round medal per badge, three level dots underneath. Locked = dashed, paper-sunk.
import type { ReactNode } from 'react'
import type { FunctionReturnType } from 'convex/server'
import type { api } from '../../convex/_generated/api'
import type { Color } from './ui'

export type Badge = FunctionReturnType<typeof api.badges.mine>[number]

const COLOR: Record<Badge['key'], Color> = {
  listen: 'lake',
  fruehstueck: 'mustard',
  kueche: 'sage',
  beerpong: 'plum',
  reisen: 'terracotta',
  fahrer: 'khaki',
  fotos: 'lake',
}

// Lucide-style strokes (1.5px look, matching the ink outlines).
const ICON: Record<Badge['key'], ReactNode> = {
  listen: (
    <>
      <path d="M10 6h10M10 12h10M10 18h10" />
      <path d="m3 6 1.5 1.5L7 5M3 12l1.5 1.5L7 11M3 18l1.5 1.5L7 17" />
    </>
  ),
  fruehstueck: (
    <>
      <path d="M17 8h1a4 4 0 1 1 0 8h-1" />
      <path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z" />
      <path d="M6 2v2M10 2v2M14 2v2" />
    </>
  ),
  kueche: (
    <>
      <path d="M2 12h20" />
      <path d="M20 12v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8" />
      <path d="m4 8 16-4" />
      <path d="m8.9 6.8-.5-1.8a2 2 0 0 1 1.5-2.4l1.9-.5a2 2 0 0 1 2.4 1.5l.5 1.8" />
    </>
  ),
  beerpong: (
    <>
      <path d="M5 7h14l-2 14H7Z" />
      <path d="M6 11h12" />
      <circle cx="16" cy="4" r="2" />
    </>
  ),
  reisen: (
    <>
      <path d="M3.5 21 14 3M20.5 21 10 3" />
      <path d="M15.5 21 12 15l-3.5 6" />
      <path d="M2 21h20" />
    </>
  ),
  fahrer: (
    <>
      <path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2" />
      <circle cx="7" cy="17" r="2" />
      <path d="M9 17h6" />
      <circle cx="17" cy="17" r="2" />
    </>
  ),
  fotos: (
    <>
      <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3Z" />
      <circle cx="12" cy="13" r="3" />
    </>
  ),
}

/** Text on the lighter accents is ink, on the darker ones paper (see the design system's contrast notes). */
const ON_COLOR: Record<Color, string> = {
  terracotta: 'var(--paper-raised)',
  sage: 'var(--ink)',
  mustard: 'var(--ink)',
  lake: 'var(--paper-raised)',
  plum: 'var(--paper-raised)',
  khaki: 'var(--paper-raised)',
}

export function BadgeMedal({ badge, size = 46 }: { badge: Badge; size?: number }) {
  const on = badge.level > 0
  const color = COLOR[badge.key]
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5, flex: 'none' }}>
      <div
        style={{
          width: size,
          height: size,
          boxSizing: 'border-box',
          borderRadius: '50%',
          display: 'grid',
          placeItems: 'center',
          border: on ? '1.5px solid var(--ink)' : '1.5px dashed var(--ink-3)',
          background: on ? `var(--${color})` : 'var(--paper-sunk)',
          color: on ? ON_COLOR[color] : 'var(--ink-3)',
        }}
      >
        <svg width={size * 0.48} height={size * 0.48} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {ICON[badge.key]}
        </svg>
      </div>
      <LevelDots level={badge.level} />
    </div>
  )
}

/** ●●○ — reached levels filled. */
export function LevelDots({ level }: { level: number }) {
  return (
    <div style={{ display: 'flex', gap: 3 }} aria-label={`Stufe ${level} von 3`} role="img">
      {[1, 2, 3].map((i) => (
        <span
          key={i}
          style={{
            width: 6,
            height: 6,
            borderRadius: '50%',
            boxSizing: 'border-box',
            border: '1.5px solid var(--ink)',
            background: i <= level ? 'var(--ink)' : 'transparent',
            opacity: i <= level ? 1 : 0.35,
          }}
        />
      ))}
    </div>
  )
}
