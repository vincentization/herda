// Draw one frame of a template onto a canvas (any backing size; drawing happens in 1080-wide units).
import type { Assets, FormatId, RenderState, Template } from './types'
import { FORMATS } from './types'

export function renderFrame(canvas: HTMLCanvasElement, tpl: Template, format: FormatId, t: number, state: RenderState, assets: Assets) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const { w, h } = FORMATS[format]
  const scale = canvas.width / w
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.save()
  ctx.globalAlpha = 1
  ctx.filter = 'none'
  ctx.setLineDash([])
  // Keep the loop time inside [0, duration).
  const tt = ((t % tpl.duration) + tpl.duration) % tpl.duration
  tpl.draw(ctx, w, h, tt, state, assets)
  ctx.restore()
}

/** A fresh full-resolution canvas with one frame drawn. */
export function renderFull(tpl: Template, format: FormatId, t: number, state: RenderState, assets: Assets): HTMLCanvasElement {
  const { w, h } = FORMATS[format]
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  renderFrame(canvas, tpl, format, t, state, assets)
  return canvas
}
