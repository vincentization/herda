// Herda tokens for the canvas (values copied from src/styles/tokens.css — canvas can't read CSS vars cheaply).
import type { Color } from '../components/ui'

export const C = {
  paper: '#f4eee2',
  paperRaised: '#fffcf5',
  paperSunk: '#e8dfcd',
  stripeA: '#e8dfcd',
  stripeB: '#f1eadb',
  ink: '#1f1b16',
  ink2: '#4a4236',
  ink3: '#6b5a3c',
  terracotta: '#c8664a',
  terracottaInk: '#b5533a',
  terracottaDeep: '#a3462f',
  terracottaTint: '#fbe6d6',
  sage: '#7d9a7a',
  sageInk: '#5d7a5a',
  mustard: '#d9a441',
  lake: '#5f7f9e',
  plum: '#a8697f',
  khaki: '#8a7a5c',
} as const

export const ACCENTS: Color[] = ['terracotta', 'sage', 'mustard', 'lake', 'plum', 'khaki']

export const ACCENT_LABEL: Record<Color, string> = {
  terracotta: 'Terrakotta',
  sage: 'Salbei',
  mustard: 'Senf',
  lake: 'See',
  plum: 'Pflaume',
  khaki: 'Khaki',
}

export const HEX: Record<Color, string> = {
  terracotta: C.terracotta,
  sage: C.sage,
  mustard: C.mustard,
  lake: C.lake,
  plum: C.plum,
  khaki: C.khaki,
}

/** Text colour on top of a Herda colour (same rule as .hd-avatar--*). */
export function onColor(c: Color): string {
  return c === 'sage' || c === 'mustard' ? C.ink : C.paperRaised
}

/** A darker shade of the accent for text on paper. */
export function deepOf(c: Color): string {
  switch (c) {
    case 'terracotta':
      return C.terracottaDeep
    case 'sage':
      return C.sageInk
    case 'mustard':
      return '#a87a22'
    case 'lake':
      return '#46627d'
    case 'plum':
      return '#86506a'
    case 'khaki':
      return '#6b5a3c'
  }
}

/** Pale tint of the accent (backgrounds). */
export function tintOf(c: Color): string {
  switch (c) {
    case 'terracotta':
      return C.terracottaTint
    case 'sage':
      return '#e3ebdf'
    case 'mustard':
      return '#f7e8c6'
    case 'lake':
      return '#dde6ef'
    case 'plum':
      return '#f1e0e6'
    case 'khaki':
      return '#ebe4d6'
  }
}

export const FONT_DISPLAY = '"Young Serif", Georgia, serif'
export const FONT_UI = '"Work Sans", system-ui, sans-serif'
/** Handwriting for captions; Caveat is loaded on demand (see fonts.ts), falls back to the display serif. */
export const FONT_HAND = '"Caveat", "Young Serif", cursive'

export function font(size: number, family: string, weight: number | string = 400): string {
  return `${weight} ${Math.round(size)}px ${family}`
}
