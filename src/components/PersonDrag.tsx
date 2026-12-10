// Drag & drop of people: provider (pointer handling + ghost) and the draggable chip.
// The pattern and the hooks live in src/lib/personDrag.ts.
import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { DragContext, usePersonDrag, zoneOf, type Drag, type DropTarget } from '../lib/personDrag'
import { Avatar, type Person } from './ui'

type Pending = {
  pointerId: number
  touch: boolean
  startX: number
  startY: number
  person: Person
  from: DropTarget
  active: boolean
  timer?: number
}

const HOLD_MS = 280 // touch: hold this long before dragging
const MOUSE_SLOP = 5 // mouse: px to move before dragging
const TOUCH_SLOP = 10 // touch: moving more than this before HOLD_MS = scrolling

const SNAP_PX = 56 // inside a zone, snap to a slot whose edge is this close

/** Drop target under the pointer; inside a zone, the nearest slot the person may take. */
function targetAt(x: number, y: number, allowed: (to: DropTarget) => boolean): DropTarget | null {
  const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-drop]')
  if (!el) return null
  if (el.hasAttribute('data-slot')) return el.dataset.drop ?? null
  let best: { target: DropTarget; dist: number } | null = null
  for (const slot of el.querySelectorAll<HTMLElement>('[data-slot][data-drop]')) {
    const target = slot.dataset.drop
    if (!target || !allowed(target)) continue
    const r = slot.getBoundingClientRect()
    const dist = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom))
    if (dist <= SNAP_PX && (!best || dist < best.dist)) best = { target, dist }
  }
  return best?.target ?? el.dataset.drop ?? null
}

export function PersonDragProvider({
  onDrop,
  canDrop = () => true,
  children,
}: {
  onDrop: (person: Person, from: DropTarget, to: DropTarget) => void
  canDrop?: (person: Person, to: DropTarget) => boolean
  children: ReactNode
}) {
  const [drag, setDrag] = useState<Drag | null>(null)
  const pending = useRef<Pending | null>(null)
  const handlers = useRef({ onDrop, canDrop })
  useEffect(() => {
    handlers.current = { onDrop, canDrop }
  })

  const cleanup = useRef<() => void>(() => {})

  const start = useCallback((e: ReactPointerEvent, person: Person, from: DropTarget) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    cleanup.current()
    const p: Pending = { pointerId: e.pointerId, touch: e.pointerType === 'touch', startX: e.clientX, startY: e.clientY, person, from, active: false }
    pending.current = p

    const activate = (x: number, y: number) => {
      p.active = true
      document.body.classList.add('is-dragging-person')
      navigator.vibrate?.(12)
      setDrag({ person, from, x, y, over: targetAt(x, y, (to) => handlers.current.canDrop(person, to)) })
    }
    const end = () => {
      window.clearTimeout(p.timer)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('touchmove', blockScroll)
      document.body.classList.remove('is-dragging-person')
      if (pending.current === p) pending.current = null
      setDrag(null)
    }
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== p.pointerId) return
      const dist = Math.hypot(ev.clientX - p.startX, ev.clientY - p.startY)
      if (!p.active) {
        if (p.touch) {
          if (dist > TOUCH_SLOP) end() // user is scrolling
        } else if (dist > MOUSE_SLOP) activate(ev.clientX, ev.clientY)
        return
      }
      setDrag((d) => (d ? { ...d, x: ev.clientX, y: ev.clientY, over: targetAt(ev.clientX, ev.clientY, (to) => handlers.current.canDrop(person, to)) } : d))
    }
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== p.pointerId) return
      if (p.active) {
        const to = targetAt(ev.clientX, ev.clientY, (t) => handlers.current.canDrop(p.person, t))
        // Swallow the click that follows a drag so the chip's onTap doesn't fire.
        window.addEventListener('click', swallowClick, { capture: true, once: true })
        window.setTimeout(() => window.removeEventListener('click', swallowClick, { capture: true }), 0)
        if (to && zoneOf(to) !== zoneOf(p.from) && handlers.current.canDrop(p.person, to)) handlers.current.onDrop(p.person, p.from, to)
      }
      end()
    }
    const cancel = (ev: PointerEvent) => {
      if (ev.pointerId === p.pointerId) end()
    }
    // While dragging on touch, the page must not scroll.
    const blockScroll = (ev: TouchEvent) => {
      if (p.active) ev.preventDefault()
    }

    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('touchmove', blockScroll, { passive: false })
    if (p.touch) p.timer = window.setTimeout(() => !p.active && pending.current === p && activate(p.startX, p.startY), HOLD_MS)
    cleanup.current = end
  }, [])

  useEffect(() => () => cleanup.current(), [])

  const canDropFn = useCallback((person: Person, to: DropTarget) => handlers.current.canDrop(person, to), [])

  return (
    <DragContext.Provider value={{ drag, start, canDrop: canDropFn }}>
      {children}
      {drag && (
        <div className="person-drag-ghost" style={{ left: drag.x, top: drag.y }} aria-hidden="true">
          <Avatar person={drag.person} size="md" />
          <span>{drag.person.name}</span>
        </div>
      )}
    </DragContext.Provider>
  )
}

function swallowClick(e: MouseEvent) {
  e.stopPropagation()
  e.preventDefault()
}

/** A person you can drag (and tap). Renders avatar + name. */
export function DraggablePerson({
  person,
  from,
  label,
  disabled,
  onTap,
  className,
  style,
}: {
  person: Person
  from: DropTarget
  label?: ReactNode
  disabled?: boolean
  onTap?: () => void
  className?: string
  style?: CSSProperties
}) {
  const { drag, start } = usePersonDrag()
  const lifted = drag?.person.id === person.id
  return (
    <button
      type="button"
      className={['person-chip', lifted && 'person-chip--lifted', className].filter(Boolean).join(' ')}
      style={style}
      disabled={disabled}
      onPointerDown={disabled ? undefined : (e) => start(e, person, from)}
      onContextMenu={(e) => e.preventDefault()}
      onClick={onTap}
      aria-label={onTap ? `${person.name} verschieben` : person.name}
    >
      <Avatar person={person} size="md" />
      <span className="person-chip__name">{label ?? person.name}</span>
    </button>
  )
}
