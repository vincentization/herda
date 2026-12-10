// Common interface for Sharepic styles.
import type { Color } from '../components/ui'

export type FormatId = 'story' | 'square'
export const FORMATS: Record<FormatId, { w: number; h: number; label: string; hint: string }> = {
  story: { w: 1080, h: 1920, label: 'Story', hint: '1080 × 1920' },
  square: { w: 1080, h: 1080, label: 'Quadrat', hint: '1080 × 1080' },
}

/** The three texts every Sharepic shows on top of the photo. */
export type Texts = { title: string; when: string; slogan: string }

export type RenderState = {
  texts: Texts
  accent: Color
}

/** Photo pan/zoom. ox/oy in [-1, 1] = share of the overflow; zoom ≥ 1. */
export type PhotoTransform = { zoom: number; ox: number; oy: number }

export type Assets = {
  photo: CanvasImageSource | null
  photoSize: { w: number; h: number } | null
  photoTf: PhotoTransform
  /** Written by drawPhoto each frame: how far (in canvas px) the photo can be panned. Used for drag-to-reposition. */
  photoSlack: { x: number; y: number }
}

/** A visual style: the same photo + texts, drawn differently. */
export type Template = {
  id: string
  name: string
  /** Loop length in seconds. */
  duration: number
  /** Share of the loop (0–1) that makes the best still image. */
  still: number
  /** Suggested accent when picking the style. */
  accent: Color
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number, t: number, state: RenderState, assets: Assets) => void
}
