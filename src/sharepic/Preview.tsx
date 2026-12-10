// Live canvas preview: animates with requestAnimationFrame, scales the backing store to the screen,
// and lets the user drag the photo to reposition it.
import { useEffect, useLayoutEffect, useRef, type MutableRefObject, type PointerEvent } from 'react'
import { renderFrame } from './render'
import { FORMATS, type Assets, type FormatId, type RenderState, type Template } from './types'

type Props = {
  tpl: Template
  format: FormatId
  state: RenderState
  assets: Assets
  playing: boolean
  fontsReady: boolean
  /** Current loop time in seconds (shared with the page for still export). */
  timeRef: MutableRefObject<number>
  /** Drag-to-pan: called with the new pan offsets. */
  onPan?: (ox: number, oy: number) => void
}

export function SharepicPreview({ tpl, format, state, assets, playing, fontsReady, timeRef, onPan }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const latest = useRef({ tpl, format, state, assets, playing })
  const { w: W, h: H } = FORMATS[format]

  useLayoutEffect(() => {
    latest.current = { tpl, format, state, assets, playing }
  })

  const draw = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    const { tpl: tp, format: f, state: s, assets: a } = latest.current
    const fw = FORMATS[f].w
    const fh = FORMATS[f].h
    const css = canvas.clientWidth || 360
    const dpr = window.devicePixelRatio || 1
    const bw = Math.round(Math.min(fw, Math.max(240, css * dpr)))
    const bh = Math.round((bw * fh) / fw)
    if (canvas.width !== bw || canvas.height !== bh) {
      canvas.width = bw
      canvas.height = bh
    }
    renderFrame(canvas, tp, f, timeRef.current, s, a)
  }
  const drawRef = useRef(draw)
  useLayoutEffect(() => {
    drawRef.current = draw
  })

  // Animation loop
  useEffect(() => {
    if (!playing) return
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      const dur = latest.current.tpl.duration
      timeRef.current = (timeRef.current + dt) % dur
      drawRef.current()
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, timeRef])

  // Paused: redraw whenever something changes.
  useEffect(() => {
    if (!playing) drawRef.current()
  }, [playing, tpl, format, state, assets, fontsReady])

  // Switching template restarts the loop (and shows its best frame when paused).
  useEffect(() => {
    timeRef.current = latest.current.playing ? 0 : tpl.still * tpl.duration
    drawRef.current()
  }, [tpl, timeRef])

  useEffect(() => {
    const onResize = () => drawRef.current()
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  // Drag to reposition the photo
  const drag = useRef<{ x: number; y: number; ox: number; oy: number; id: number } | null>(null)
  const canPan = !!onPan && !!assets.photo
  const onPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!canPan) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, y: e.clientY, ox: assets.photoTf.ox, oy: assets.photoTf.oy, id: e.pointerId }
  }
  const onPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId || !onPan) return
    const k = W / (e.currentTarget.clientWidth || W)
    const slack = assets.photoSlack
    const nx = slack.x > 0.5 ? d.ox + ((e.clientX - d.x) * k) / slack.x : d.ox
    const ny = slack.y > 0.5 ? d.oy + ((e.clientY - d.y) * k) / slack.y : d.oy
    onPan(Math.max(-1, Math.min(1, nx)), Math.max(-1, Math.min(1, ny)))
  }
  const onPointerUp = (e: PointerEvent<HTMLCanvasElement>) => {
    if (drag.current?.id === e.pointerId) drag.current = null
  }

  return (
    <div className="sp-stage">
      <canvas
        ref={canvasRef}
        className="sp-canvas"
        style={{ aspectRatio: `${W} / ${H}`, maxWidth: `calc(62dvh * ${W / H})`, touchAction: canPan ? 'none' : 'auto', cursor: canPan ? 'grab' : 'default' }}
        role="img"
        aria-label={`Vorschau: ${tpl.name}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      />
    </div>
  )
}
