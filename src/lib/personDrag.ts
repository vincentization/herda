// Drag & drop of people between drop zones (e.g. cars on "Wer fährt"), with
// pointer events only so it works with mouse and touch without a library.
//
// - Mouse / pen: the drag starts once the pointer moved a few pixels.
// - Touch: press and hold briefly, then drag. A quick swipe still scrolls the page.
// - A tap without dragging calls `onTap` (used for the «Verschieben nach …» fallback).
//
// Drop zones are plain elements with `data-drop="<target>"` (see useDropZone). Zones can
// contain slots (`data-slot`): near a slot, the pointer snaps to it so it lights up.
// Components: components/PersonDrag.tsx (PersonDragProvider, DraggablePerson).
import { createContext, useContext, type PointerEvent as ReactPointerEvent } from 'react'
import type { Person } from '../components/ui'

export type DropTarget = string

/**
 * A zone can hold several slots: "car:<id>#2" is one free seat of "car:<id>". Slots light up
 * on their own, but count as their zone when comparing where a person comes from / goes to.
 */
export function zoneOf(target: DropTarget): DropTarget {
  return target.split('#')[0]
}

export type Drag = { person: Person; from: DropTarget; x: number; y: number; over: DropTarget | null }
export const DragContext = createContext<{
  drag: Drag | null
  start: (e: ReactPointerEvent, person: Person, from: DropTarget) => void
  canDrop: (person: Person, to: DropTarget) => boolean
} | null>(null)

export function usePersonDrag() {
  const ctx = useContext(DragContext)
  if (!ctx) throw new Error('usePersonDrag must be used inside <PersonDragProvider>')
  return ctx
}

/** State of a drop zone: whether something is being dragged, hovering it, and allowed there. */
export function useDropZone(target: DropTarget, slot = false) {
  const { drag, canDrop } = usePersonDrag()
  const over = drag?.over === target && zoneOf(drag.from) !== zoneOf(target)
  return {
    dragging: drag !== null,
    over,
    allowed: drag ? canDrop(drag.person, target) : false,
    props: slot ? { 'data-drop': target, 'data-slot': '' } : { 'data-drop': target },
  }
}

