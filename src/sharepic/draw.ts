// Canvas drawing helpers shared by the templates. All sizes are in 1080-wide canvas pixels.
import type { Color } from '../components/ui'
import { C, FONT_DISPLAY, FONT_UI, HEX, font, onColor } from './palette'
import type { Assets } from './types'

type Ctx = CanvasRenderingContext2D

/** Border and hard shadow, scaled from the app's 1.5px / 3–4px at ~390px width. */
export const BORDER = 5
export const SHADOW = 12

/* ---------- maths & easing ---------- */

export const TAU = Math.PI * 2
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k
/** Progress (0–1) of p inside the window [a, b]. */
export const seg = (p: number, a: number, b: number) => clamp((p - a) / (b - a))
export const easeOutCubic = (k: number) => 1 - Math.pow(1 - k, 3)
export const easeInCubic = (k: number) => k * k * k
export const easeInOut = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2)
export const easeOutBack = (k: number) => {
  const c1 = 1.70158
  const c3 = c1 + 1
  return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2)
}
export const easeOutElastic = (k: number) => {
  if (k === 0 || k === 1) return k
  return Math.pow(2, -10 * k) * Math.sin((k * 10 - 0.75) * (TAU / 3)) + 1
}
/** Periodic wave over the loop: n whole cycles so the loop is seamless. */
export const wave = (p: number, n = 1, phase = 0) => Math.sin(TAU * (p * n + phase))

/** Deterministic random generator (mulberry32). */
export function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function hashString(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

/* ---------- shapes ---------- */

export function rr(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2))
  ctx.beginPath()
  ctx.moveTo(x + rad, y)
  ctx.arcTo(x + w, y, x + w, y + h, rad)
  ctx.arcTo(x + w, y + h, x, y + h, rad)
  ctx.arcTo(x, y + h, x, y, rad)
  ctx.arcTo(x, y, x + w, y, rad)
  ctx.closePath()
}

/** A Herda "slip": paper card with ink border and hard offset shadow. */
export function slip(ctx: Ctx, x: number, y: number, w: number, h: number, opts: { fill?: string; r?: number; shadow?: number; border?: number } = {}) {
  const r = opts.r ?? 40
  const sh = opts.shadow ?? SHADOW
  if (sh > 0) {
    rr(ctx, x + sh, y + sh, w, h, r)
    ctx.fillStyle = C.ink
    ctx.fill()
  }
  rr(ctx, x, y, w, h, r)
  ctx.fillStyle = opts.fill ?? C.paperRaised
  ctx.fill()
  ctx.lineWidth = opts.border ?? BORDER
  ctx.strokeStyle = C.ink
  ctx.stroke()
}

/** Washi tape strip (like .hd-tape). */
export function tape(ctx: Ctx, cx: number, cy: number, w: number, h: number, angle: number, color: string = C.mustard) {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(angle)
  rr(ctx, -w / 2, -h / 2, w, h, 12)
  ctx.fillStyle = color
  ctx.globalAlpha = 0.92
  ctx.fill()
  ctx.globalAlpha = 1
  ctx.lineWidth = BORDER
  ctx.strokeStyle = C.ink
  ctx.stroke()
  ctx.restore()
}

/** Paper background with a few deterministic specks. */
export function paperBg(ctx: Ctx, w: number, h: number, fill: string = C.paper, seed = 7) {
  ctx.fillStyle = fill
  ctx.fillRect(0, 0, w, h)
  const r = rng(seed)
  ctx.fillStyle = 'rgba(107, 90, 60, 0.09)'
  for (let i = 0; i < 140; i++) {
    ctx.beginPath()
    ctx.arc(r() * w, r() * h, 1.5 + r() * 3, 0, TAU)
    ctx.fill()
  }
}

/** Diagonal stripes like .hd-placeholder. */
export function stripes(ctx: Ctx, x: number, y: number, w: number, h: number, a: string = C.stripeA, b: string = C.stripeB, size = 34) {
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.clip()
  ctx.fillStyle = b
  ctx.fillRect(x, y, w, h)
  ctx.fillStyle = a
  for (let d = -h; d < w + h; d += size * 2) {
    ctx.beginPath()
    ctx.moveTo(x + d, y + h)
    ctx.lineTo(x + d + h, y)
    ctx.lineTo(x + d + h + size, y)
    ctx.lineTo(x + d + size, y + h)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
}

export function avatar(ctx: Ctx, cx: number, cy: number, r: number, initials: string, color: Color) {
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, TAU)
  ctx.fillStyle = HEX[color]
  ctx.fill()
  ctx.lineWidth = BORDER
  ctx.strokeStyle = C.ink
  ctx.stroke()
  ctx.fillStyle = onColor(color)
  ctx.font = font(r * 0.72, FONT_UI, 600)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(initials, cx, cy + r * 0.04)
}

export function heart(ctx: Ctx, cx: number, cy: number, s: number) {
  ctx.beginPath()
  ctx.moveTo(cx, cy + s * 0.35)
  ctx.bezierCurveTo(cx - s * 0.05, cy + s * 0.3, cx - s * 0.5, cy + s * 0.05, cx - s * 0.5, cy - s * 0.2)
  ctx.bezierCurveTo(cx - s * 0.5, cy - s * 0.45, cx - s * 0.2, cy - s * 0.55, cx, cy - s * 0.3)
  ctx.bezierCurveTo(cx + s * 0.2, cy - s * 0.55, cx + s * 0.5, cy - s * 0.45, cx + s * 0.5, cy - s * 0.2)
  ctx.bezierCurveTo(cx + s * 0.5, cy + s * 0.05, cx + s * 0.05, cy + s * 0.3, cx, cy + s * 0.35)
  ctx.closePath()
}

export function star(ctx: Ctx, cx: number, cy: number, r: number, spikes = 5, inner = 0.45) {
  ctx.beginPath()
  for (let i = 0; i < spikes * 2; i++) {
    const rad = i % 2 === 0 ? r : r * inner
    const a = (i / (spikes * 2)) * TAU - Math.PI / 2
    const px = cx + Math.cos(a) * rad
    const py = cy + Math.sin(a) * rad
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
}

/* ---------- text ---------- */

/** Largest font size (≤ max, ≥ min) at which text fits maxW. */
export function fitSize(ctx: Ctx, text: string, maxW: number, max: number, family: string, weight: number | string = 400, min = 20): number {
  let size = max
  ctx.font = font(size, family, weight)
  const w = ctx.measureText(text).width
  if (w > maxW) size = Math.max(min, (size * maxW) / w)
  return size
}

/** Word-wrap text (respecting \n) to maxW with the current ctx.font. */
export function wrap(ctx: Ctx, text: string, maxW: number): string[] {
  const out: string[] = []
  for (const para of text.split('\n')) {
    const words = para.split(/\s+/).filter(Boolean)
    if (words.length === 0) {
      out.push('')
      continue
    }
    let line = words[0]
    for (let i = 1; i < words.length; i++) {
      const test = line + ' ' + words[i]
      if (ctx.measureText(test).width > maxW) {
        out.push(line)
        line = words[i]
      } else line = test
    }
    out.push(line)
  }
  return out
}

/**
 * Wrap text into a box: shrinks the font until it fits maxLines.
 * Returns the lines and the chosen size; ctx.font stays set to it.
 */
export function fitWrap(ctx: Ctx, text: string, maxW: number, maxLines: number, max: number, family: string, weight: number | string = 400, min = 24) {
  let size = max
  let lines: string[] = []
  for (; size >= min; size *= 0.92) {
    ctx.font = font(size, family, weight)
    lines = wrap(ctx, text, maxW)
    if (lines.length <= maxLines && lines.every((l) => ctx.measureText(l).width <= maxW)) break
  }
  size = Math.max(size, min)
  ctx.font = font(size, family, weight)
  lines = wrap(ctx, text, maxW)
  return { lines, size }
}

export function drawLines(ctx: Ctx, lines: string[], x: number, y: number, lineH: number) {
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * lineH))
}

/** Herda wordmark as a small signature. */
export function brand(ctx: Ctx, x: number, y: number, size = 44, color: string = C.terracottaInk, align: CanvasTextAlign = 'center') {
  ctx.save()
  ctx.font = font(size, FONT_DISPLAY)
  ctx.fillStyle = color
  ctx.textAlign = align
  ctx.textBaseline = 'alphabetic'
  ctx.fillText('herda', x, y)
  ctx.restore()
}

/* ---------- stamps ---------- */

/**
 * Rubber stamp (rotated, double border, uppercase text) with a slam-in animation.
 * k = 0 → not visible, 0→1 → slams in (big → normal), 1 → resting.
 */
export function rubberStamp(ctx: Ctx, cx: number, cy: number, text: string, color: string, opts: { size?: number; angle?: number; k?: number; maxW?: number } = {}) {
  const k = opts.k ?? 1
  if (k <= 0) return
  const size = opts.size ?? 90
  ctx.save()
  ctx.font = font(size, FONT_UI, 600)
  const label = text.toUpperCase()
  let tw = ctx.measureText(label).width
  let fs = size
  if (opts.maxW && tw + size > opts.maxW) {
    fs = (size * (opts.maxW - size)) / tw
    ctx.font = font(fs, FONT_UI, 600)
    tw = ctx.measureText(label).width
  }
  const padX = fs * 0.45
  const bw = tw + padX * 2
  const bh = fs * 1.5
  const slam = k < 1 ? lerp(2.4, 1, easeInCubic(clamp(k * 1.25))) + (k > 0.8 ? Math.sin(seg(k, 0.8, 1) * Math.PI) * 0.06 : 0) : 1
  ctx.translate(cx, cy)
  ctx.rotate(opts.angle ?? -0.14)
  ctx.scale(slam, slam)
  ctx.globalAlpha = ctx.globalAlpha * clamp(k * 3) * 0.9
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = fs * 0.09
  rr(ctx, -bw / 2, -bh / 2, bw, bh, fs * 0.22)
  ctx.stroke()
  ctx.lineWidth = fs * 0.035
  rr(ctx, -bw / 2 + fs * 0.14, -bh / 2 + fs * 0.14, bw - fs * 0.28, bh - fs * 0.28, fs * 0.14)
  ctx.stroke()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, 0, fs * 0.05)
  ctx.restore()
}

/* ---------- particles (periodic so loops are seamless) ---------- */

export function confetti(ctx: Ctx, w: number, h: number, p: number, opts: { count?: number; seed?: number; colors?: string[]; alpha?: number; cycles?: number } = {}) {
  const r = rng(opts.seed ?? 11)
  const colors = opts.colors ?? [C.terracotta, C.mustard, C.sage, C.lake, C.plum]
  const cycles = opts.cycles ?? 1
  ctx.save()
  ctx.globalAlpha = opts.alpha ?? 1
  for (let i = 0; i < (opts.count ?? 70); i++) {
    const x0 = r() * w
    const off = r()
    const speed = 1 + Math.floor(r() * 2) // whole cycles per loop
    const sz = 14 + r() * 18
    const spin = Math.floor(r() * 3) + 1
    const kind = r()
    const color = colors[Math.floor(r() * colors.length)]
    const yy = (((off + p * speed * cycles) % 1) * (h + 120)) - 60
    const xx = x0 + Math.sin(TAU * (p * speed * cycles + off)) * 40
    ctx.save()
    ctx.translate(xx, yy)
    ctx.rotate(TAU * (p * spin + off))
    ctx.fillStyle = color
    if (kind < 0.5) ctx.fillRect(-sz / 2, -sz / 4, sz, sz / 2)
    else if (kind < 0.8) {
      ctx.beginPath()
      ctx.arc(0, 0, sz / 3, 0, TAU)
      ctx.fill()
    } else {
      ctx.scale(1, Math.cos(TAU * (p * spin * 2 + off)))
      ctx.fillRect(-sz / 2, -sz / 2, sz, sz)
    }
    ctx.restore()
  }
  ctx.restore()
}

export function snow(ctx: Ctx, w: number, h: number, p: number, opts: { count?: number; seed?: number; color?: string; alpha?: number } = {}) {
  const r = rng(opts.seed ?? 5)
  ctx.save()
  ctx.fillStyle = opts.color ?? C.paperRaised
  for (let i = 0; i < (opts.count ?? 90); i++) {
    const x0 = r() * w
    const off = r()
    const speed = 1 + Math.floor(r() * 2)
    const rad = 4 + r() * 9
    ctx.globalAlpha = (opts.alpha ?? 0.9) * (0.5 + r() * 0.5)
    const yy = ((off + p * speed) % 1) * (h + 40) - 20
    const xx = x0 + Math.sin(TAU * (p * 2 + off)) * 26
    ctx.beginPath()
    ctx.arc(xx, yy, rad, 0, TAU)
    ctx.fill()
  }
  ctx.restore()
}

/* ---------- photo ---------- */

/**
 * Draw the photo "cover"-fitted into the rect, honouring zoom + pan, clipped to an optional radius.
 * Returns false when there is no photo (caller draws a placeholder).
 */
export function drawPhoto(ctx: Ctx, assets: Assets, x: number, y: number, w: number, h: number, r = 0, filter?: string): boolean {
  const img = assets.photo
  const size = assets.photoSize
  if (!img || !size || !size.w || !size.h) return false
  const tf = assets.photoTf
  const scale = Math.max(w / size.w, h / size.h) * Math.max(1, tf.zoom)
  const dw = size.w * scale
  const dh = size.h * scale
  const slackX = (dw - w) / 2
  const slackY = (dh - h) / 2
  assets.photoSlack.x = slackX
  assets.photoSlack.y = slackY
  const dx = x + (w - dw) / 2 + clamp(tf.ox, -1, 1) * slackX
  const dy = y + (h - dh) / 2 + clamp(tf.oy, -1, 1) * slackY
  ctx.save()
  if (r > 0) rr(ctx, x, y, w, h, r)
  else {
    ctx.beginPath()
    ctx.rect(x, y, w, h)
  }
  ctx.clip()
  if (filter) ctx.filter = filter
  ctx.drawImage(img, dx, dy, dw, dh)
  ctx.restore()
  return true
}

/** Placeholder for a missing photo: stripes + hint. */
export function photoPlaceholder(ctx: Ctx, x: number, y: number, w: number, h: number, label = 'Foto wählen') {
  stripes(ctx, x, y, w, h)
  ctx.save()
  ctx.fillStyle = C.ink3
  ctx.font = font(Math.min(48, w / 10), FONT_UI, 500)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, x + w / 2, y + h / 2)
  ctx.restore()
}
