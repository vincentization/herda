// Sharepic styles: the same photo + three texts (Titel, Zeitraum, Spruch), drawn in four looks.
// Every style loops seamlessly: texts animate in, hold, and fade out right before the loop restarts.
import type { Color } from '../components/ui'
import { C, FONT_DISPLAY, FONT_HAND, FONT_UI, HEX, deepOf, font, onColor, tintOf } from './palette'
import {
  BORDER,
  TAU,
  drawLines,
  easeOutBack,
  easeOutCubic,
  fitSize,
  fitWrap,
  paperBg,
  photoPlaceholder,
  rr,
  rubberStamp,
  seg,
  slip,
  star,
  wave,
  drawPhoto,
} from './draw'
import type { Assets, Template } from './types'

type Ctx = CanvasRenderingContext2D

const isStory = (h: number) => h > 1400

/** 1 while visible, fading to 0 over the last 7 % of the loop so it restarts cleanly. */
const outro = (p: number) => 1 - seg(p, 0.93, 1)

/** Ease-in for one element starting at `a` (share of the loop), lasting `len`. */
const enter = (p: number, a: number, len = 0.16) => easeOutCubic(seg(p, a, a + len))

function setSpacing(ctx: Ctx, px: number) {
  const c = ctx as Ctx & { letterSpacing?: string }
  if ('letterSpacing' in c) c.letterSpacing = `${px}px`
}

/** Full-bleed photo with a slow, seamless "breathing" zoom. */
function fullPhoto(ctx: Ctx, assets: Assets, x: number, y: number, w: number, h: number, p: number) {
  const breathe = 1 + 0.035 * (0.5 - 0.5 * Math.cos(TAU * p))
  const a: Assets = { ...assets, photoTf: { ...assets.photoTf, zoom: Math.max(1, assets.photoTf.zoom) * breathe } }
  if (!drawPhoto(ctx, a, x, y, w, h)) photoPlaceholder(ctx, x, y, w, h)
}

/** Darkening gradient from y0 (clear) down to y1 (alpha). */
function scrim(ctx: Ctx, w: number, y0: number, y1: number, alpha: number) {
  const g = ctx.createLinearGradient(0, y0, 0, y1)
  g.addColorStop(0, 'rgba(20,16,12,0)')
  g.addColorStop(1, `rgba(20,16,12,${alpha})`)
  ctx.fillStyle = g
  ctx.fillRect(0, y0, w, y1 - y0)
}

function softShadow(ctx: Ctx, blur = 18) {
  ctx.shadowColor = 'rgba(0,0,0,0.45)'
  ctx.shadowBlur = blur
  ctx.shadowOffsetY = 3
}

/* ------------------------------------------------------------------ */
/* 1 · Klassisch — full photo, soft gradient, serif title, date below  */
/* ------------------------------------------------------------------ */

const klassisch: Template = {
  id: 'klassisch',
  name: 'Klassisch',
  duration: 6,
  still: 0.8,
  accent: 'mustard',
  draw(ctx, w, h, t, state, assets) {
    const p = t / this.duration
    const story = isStory(h)
    const { title, when, slogan } = state.texts
    fullPhoto(ctx, assets, 0, 0, w, h, p)
    scrim(ctx, w, h * (story ? 0.5 : 0.35), h, 0.78)

    const m = story ? 90 : 76
    const out = outro(p)
    let y = h - (story ? 230 : 96)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'

    // date (bottom), title above it, slogan above that — laid out bottom-up
    const items: { draw: (dy: number) => void; k: number }[] = []
    if (when) {
      const k = enter(p, 0.3)
      const yy = y
      items.push({
        k,
        draw: (dy) => {
          ctx.font = font(story ? 40 : 34, FONT_UI, 600)
          setSpacing(ctx, 6)
          ctx.fillStyle = C.paperRaised
          ctx.fillText(when.toUpperCase(), m, yy + dy)
          setSpacing(ctx, 0)
          // accent rule
          ctx.fillStyle = HEX[state.accent]
          ctx.fillRect(m, yy + dy + 22, 120 * k, 8)
        },
      })
      y -= story ? 86 : 72
    }
    if (title) {
      const f = fitWrap(ctx, title, w - m * 2, 3, story ? 132 : 104, FONT_DISPLAY, 400, 48)
      const lh = f.size * 1.06
      const top = y - (f.lines.length - 1) * lh
      const k = enter(p, 0.16)
      items.push({
        k,
        draw: (dy) => {
          ctx.font = font(f.size, FONT_DISPLAY)
          ctx.fillStyle = C.paperRaised
          drawLines(ctx, f.lines, m, top + dy, lh)
        },
      })
      y = top - f.size * (story ? 1.2 : 1.1)
    }
    if (slogan) {
      const size = fitSize(ctx, slogan, w - m * 2, story ? 96 : 80, FONT_HAND, 600, 40)
      const yy = y
      const k = enter(p, 0.04)
      items.push({
        k,
        draw: (dy) => {
          ctx.save()
          ctx.translate(m, yy + dy)
          ctx.rotate(-0.03)
          ctx.font = font(size, FONT_HAND, 600)
          ctx.fillStyle = HEX[state.accent]
          ctx.fillText(slogan, 0, 0)
          ctx.restore()
        },
      })
    }
    ctx.save()
    softShadow(ctx, 24)
    for (const it of items) {
      ctx.globalAlpha = it.k * out
      it.draw((1 - it.k) * 50)
    }
    ctx.restore()
  },
}

/* ------------------------------------------------------------------ */
/* 2 · Polaroid — developing instant photo, handwritten caption        */
/* ------------------------------------------------------------------ */

const polaroid: Template = {
  id: 'polaroid',
  name: 'Polaroid',
  duration: 6,
  still: 0.82,
  accent: 'terracotta',
  draw(ctx, w, h, t, state, assets) {
    const p = t / this.duration
    const story = isStory(h)
    const { title, when, slogan } = state.texts
    paperBg(ctx, w, h, tintOf(state.accent), 33)

    const fw = story ? 880 : 720
    const imgW = fw - 72
    const imgH = story ? imgW * 1.12 : imgW * 0.84
    const fh = imgH + (story ? 300 : 200)
    const cx = w / 2
    const cy = h / 2 + (story ? -30 : 0)
    const angle = -0.03 + wave(p, 1) * 0.012

    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(angle)
    const x0 = -fw / 2
    const y0 = -fh / 2
    ctx.fillStyle = 'rgba(31,27,22,0.22)'
    ctx.fillRect(x0 + 16, y0 + 20, fw, fh)
    ctx.fillStyle = C.paperRaised
    ctx.fillRect(x0, y0, fw, fh)
    ctx.lineWidth = BORDER
    ctx.strokeStyle = C.ink
    ctx.strokeRect(x0, y0, fw, fh)

    const ix = x0 + 36
    const iy = y0 + 36
    if (!drawPhoto(ctx, assets, ix, iy, imgW, imgH)) photoPlaceholder(ctx, ix, iy, imgW, imgH)
    // develops from a brown veil
    const dev = 1 - seg(p, 0.02, 0.28)
    if (dev > 0) {
      ctx.fillStyle = `rgba(60, 52, 40, ${0.92 * dev})`
      ctx.fillRect(ix, iy, imgW, imgH)
    }
    ctx.lineWidth = 3
    ctx.strokeRect(ix, iy, imgW, imgH)

    // caption: title handwritten (typed), period small underneath
    const out = outro(p)
    const capTop = iy + imgH
    const capH = fh - imgH - 36
    ctx.textAlign = 'center'
    ctx.textBaseline = 'alphabetic'
    ctx.globalAlpha = out
    if (title) {
      const f = fitWrap(ctx, title, imgW - 20, 2, story ? 100 : 80, FONT_HAND, 600, 36)
      const lh = f.size * 0.98
      const blockH = (f.lines.length - 1) * lh + (when ? f.size * 0.75 : 0)
      const startY = capTop + capH / 2 - blockH / 2 + f.size * 0.28
      let left = Math.round(title.length * seg(p, 0.28, 0.6))
      const visible = f.lines.map((l) => {
        const s = l.slice(0, Math.max(0, left))
        left -= l.length + 1
        return s
      })
      ctx.fillStyle = C.ink
      drawLines(ctx, visible, 0, startY, lh)
      if (when) {
        ctx.globalAlpha = out * enter(p, 0.6, 0.1)
        ctx.font = font(story ? 34 : 28, FONT_UI, 600)
        setSpacing(ctx, 4)
        ctx.fillStyle = C.ink3
        ctx.fillText(when.toUpperCase(), 0, startY + (f.lines.length - 1) * lh + f.size * 0.72)
        setSpacing(ctx, 0)
      }
    } else if (when) {
      ctx.font = font(story ? 40 : 32, FONT_UI, 600)
      ctx.fillStyle = C.ink3
      ctx.fillText(when.toUpperCase(), 0, capTop + capH / 2 + 12)
    }
    ctx.globalAlpha = 1

    // slogan sticker over the top-right corner
    if (slogan) {
      const k = seg(p, 0.66, 0.78)
      if (k > 0) {
        const s = easeOutBack(k) * out
        ctx.save()
        ctx.translate(fw / 2 - 60, y0 + 40)
        ctx.rotate(0.09 + wave(p, 2) * 0.015)
        ctx.scale(s, s)
        const f = fitWrap(ctx, slogan, story ? 460 : 400, 2, story ? 64 : 54, FONT_HAND, 600, 30)
        const lh = f.size * 0.95
        const bw = Math.max(...f.lines.map((l) => ctx.measureText(l).width)) + 70
        const bh = (f.lines.length - 1) * lh + f.size + 40
        slip(ctx, -bw + 60, -bh / 2, bw, bh, { fill: HEX[state.accent], r: 22, shadow: 8 })
        ctx.font = font(f.size, FONT_HAND, 600)
        ctx.fillStyle = onColor(state.accent)
        ctx.textAlign = 'center'
        drawLines(ctx, f.lines, -bw / 2 + 60, -bh / 2 + 20 + f.size * 0.78, lh)
        ctx.restore()
      }
    }
    ctx.restore()
  },
}

/* ------------------------------------------------------------------ */
/* 3 · Postkarte — paper frame, title label, date stamp, handwriting   */
/* ------------------------------------------------------------------ */

const postkarte: Template = {
  id: 'postkarte',
  name: 'Postkarte',
  duration: 6,
  still: 0.8,
  accent: 'lake',
  draw(ctx, w, h, t, state, assets) {
    const p = t / this.duration
    const story = isStory(h)
    const { title, when, slogan } = state.texts
    const out = outro(p)
    const fr = story ? 44 : 36
    paperBg(ctx, w, h, C.paperRaised, 5)
    fullPhoto(ctx, assets, fr, fr, w - fr * 2, h - fr * 2, p)
    ctx.lineWidth = BORDER
    ctx.strokeStyle = C.ink
    ctx.strokeRect(fr, fr, w - fr * 2, h - fr * 2)
    scrim(ctx, w, h * (story ? 0.62 : 0.5), h - fr, 0.55)

    // title label, wiping in from the left
    if (title) {
      const m = fr + (story ? 56 : 44)
      const maxW = w - m * 2 - 30
      const f = fitWrap(ctx, title, maxW, 2, story ? 96 : 80, FONT_DISPLAY, 400, 40)
      const lh = f.size * 1.08
      const tw = Math.max(...f.lines.map((l) => ctx.measureText(l).width))
      const bw = tw + 60
      const bh = (f.lines.length - 1) * lh + f.size * 1.45
      const top = fr + (story ? 150 : 60)
      const k = easeOutCubic(seg(p, 0.06, 0.24))
      if (k > 0) {
        ctx.save()
        ctx.globalAlpha = out
        ctx.translate(m, top)
        ctx.rotate(-0.025)
        ctx.beginPath()
        ctx.rect(-20, -20, (bw + 40) * k, bh + 40)
        ctx.clip()
        slip(ctx, 0, 0, bw, bh, { fill: HEX[state.accent], r: 14, shadow: 10 })
        ctx.font = font(f.size, FONT_DISPLAY)
        ctx.fillStyle = onColor(state.accent)
        ctx.textAlign = 'left'
        ctx.textBaseline = 'alphabetic'
        drawLines(ctx, f.lines, 30, f.size * 1.0, lh)
        ctx.restore()
      }
    }

    // slogan, handwritten at the bottom
    if (slogan) {
      const m = fr + (story ? 60 : 46)
      const reserve = when ? (story ? 360 : 300) : 0
      const f = fitWrap(ctx, slogan, w - m * 2 - reserve, 2, story ? 110 : 88, FONT_HAND, 600, 40)
      const lh = f.size * 0.95
      const base = h - fr - (story ? 130 : 70) - (f.lines.length - 1) * lh
      let left = Math.round(slogan.length * seg(p, 0.34, 0.62))
      const visible = f.lines.map((l) => {
        const s = l.slice(0, Math.max(0, left))
        left -= l.length + 1
        return s
      })
      ctx.save()
      ctx.globalAlpha = out
      softShadow(ctx, 20)
      ctx.translate(m, base)
      ctx.rotate(-0.04)
      ctx.font = font(f.size, FONT_HAND, 600)
      ctx.fillStyle = C.paperRaised
      ctx.textAlign = 'left'
      drawLines(ctx, visible, 0, 0, lh)
      ctx.restore()
    }

    // period as a rubber stamp, bottom right
    if (when) {
      const k = seg(p, 0.6, 0.7)
      ctx.save()
      ctx.globalAlpha = out
      softShadow(ctx, 12)
      rubberStamp(ctx, w - fr - (story ? 210 : 180), h - fr - (story ? 200 : 140), when, C.paperRaised, {
        size: story ? 50 : 42,
        angle: -0.16,
        k,
        maxW: story ? 380 : 330,
      })
      ctx.restore()
    }
  },
}

/* ------------------------------------------------------------------ */
/* 4 · Sticker — bold title slips, period pill, spinning slogan badge  */
/* ------------------------------------------------------------------ */

const sticker: Template = {
  id: 'sticker',
  name: 'Sticker',
  duration: 5,
  still: 0.78,
  accent: 'plum',
  draw(ctx, w, h, t, state, assets) {
    const p = t / this.duration
    const story = isStory(h)
    const { title, when, slogan } = state.texts
    const out = outro(p)
    fullPhoto(ctx, assets, 0, 0, w, h, p)
    scrim(ctx, w, h * 0.55, h, 0.45)

    const accent: Color = state.accent
    const cx = w / 2

    // title: one ink slip per line, popping in one after another
    let bottom = h - (story ? 300 : 120)
    if (title) {
      const f = fitWrap(ctx, title.toUpperCase(), w - 220, 3, story ? 96 : 80, FONT_UI, 600, 40)
      const lh = f.size * 1.5
      const lines = f.lines
      const first = bottom - (lines.length - 1) * lh
      lines.forEach((line, i) => {
        const k = seg(p, 0.12 + i * 0.07, 0.26 + i * 0.07)
        if (k <= 0) return
        const s = easeOutBack(k) * out
        ctx.save()
        ctx.translate(cx, first + i * lh)
        ctx.rotate((i % 2 ? 1 : -1) * 0.03 + wave(p, 1, i * 0.3) * 0.006)
        ctx.scale(s, s)
        ctx.font = font(f.size, FONT_UI, 600)
        const tw = ctx.measureText(line).width
        const bw = tw + f.size * 0.8
        const bh = f.size * 1.3
        slip(ctx, -bw / 2, -bh / 2, bw, bh, { fill: C.ink, r: 12, shadow: 0, border: 0 })
        rr(ctx, -bw / 2, -bh / 2, bw, bh, 12)
        ctx.lineWidth = 4
        ctx.strokeStyle = C.paperRaised
        ctx.stroke()
        ctx.fillStyle = C.paperRaised
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(line, 0, f.size * 0.04)
        ctx.restore()
      })
      bottom = first - lh * 0.5
    }

    // period pill above the title
    if (when) {
      const k = seg(p, 0.04, 0.16)
      if (k > 0) {
        const s = easeOutBack(k) * out
        ctx.save()
        ctx.translate(cx, bottom - (story ? 50 : 40))
        ctx.rotate(0.04)
        ctx.scale(s, s)
        ctx.font = font(story ? 40 : 34, FONT_UI, 600)
        setSpacing(ctx, 4)
        const label = when.toUpperCase()
        const tw = ctx.measureText(label).width
        const bw = tw + 70
        const bh = story ? 78 : 66
        slip(ctx, -bw / 2, -bh / 2, bw, bh, { fill: HEX[accent], r: bh / 2, shadow: 7 })
        ctx.fillStyle = onColor(accent)
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(label, 2, 2)
        setSpacing(ctx, 0)
        ctx.restore()
      }
    }

    // slogan badge, top right: starburst that pops in and slowly turns
    if (slogan) {
      const k = seg(p, 0.42, 0.56)
      if (k > 0) {
        const R = story ? 210 : 175
        const s = easeOutBack(k) * out
        ctx.save()
        ctx.translate(w - R - (story ? 70 : 50), R + (story ? 170 : 50))
        ctx.rotate(0.12 + wave(p, 1) * 0.05)
        ctx.scale(s, s)
        ctx.save()
        ctx.rotate(p * TAU * 0.25)
        star(ctx, 6, 8, R, 18, 0.84)
        ctx.fillStyle = C.ink
        ctx.fill()
        star(ctx, 0, 0, R, 18, 0.84)
        ctx.fillStyle = HEX[accent] === C.mustard ? C.paperRaised : C.mustard
        ctx.fill()
        ctx.lineWidth = BORDER
        ctx.strokeStyle = C.ink
        ctx.stroke()
        ctx.restore()
        const f = fitWrap(ctx, slogan, R * 1.25, 3, story ? 74 : 62, FONT_HAND, 600, 28)
        const lh = f.size * 0.92
        ctx.fillStyle = HEX[accent] === C.mustard ? deepOf(accent) : C.ink
        ctx.textAlign = 'center'
        ctx.textBaseline = 'alphabetic'
        drawLines(ctx, f.lines, 0, -((f.lines.length - 1) * lh) / 2 + f.size * 0.3, lh)
        ctx.restore()
      }
    }
  },
}

export const STYLES: Template[] = [klassisch, polaroid, postkarte, sticker]

export function styleById(id: string): Template {
  return STYLES.find((s) => s.id === id) ?? STYLES[0]
}
