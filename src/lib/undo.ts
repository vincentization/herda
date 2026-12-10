// Löschen mit «Rückgängig» — one pattern for every delete in the app.
//
// Instead of an "Bist du sicher?" dialog, a delete hides the thing at once and
// shows a toast at the bottom with «Rückgängig». The real delete mutation only
// runs when the toast runs out (or when the next delete starts, or the page is
// hidden/closed). Undo simply un-hides it: nothing was touched on the server, so
// ids, order, likes, claims and photo files all stay as they were.
// The toast and the timing live in components/UndoToast.tsx (<UndoProvider>).
//
// Usage in a page:
//   const { remove, isHidden } = useUndoDelete()
//   remove({ message: `${quoted(item.name)} gelöscht`, hide: item.id, commit: () => removeItem({ itemId: item.id }) })
//   items.filter((i) => !isHidden(i.id))
import { createContext, useContext } from 'react'

/** How long the toast (and the chance to undo) stays. */
export const UNDO_MS = 6000

export type RemoveOptions = {
  /** Toast text, e.g. „Brot" gelöscht. */
  message: string
  /** Ids to hide from lists until the delete is done (or undone). */
  hide: string | string[]
  /** The real delete, run when the undo window closes. */
  commit: () => Promise<unknown>
}

export const UndoContext = createContext<{ remove: (o: RemoveOptions) => void; isHidden: (id: string) => boolean } | null>(null)

export function useUndoDelete() {
  const ctx = useContext(UndoContext)
  if (!ctx) throw new Error('useUndoDelete must be used inside <UndoProvider> (components/UndoToast.tsx)')
  return ctx
}

/** „Name" with German quotes, for toast messages. */
export const quoted = (name: string) => `„${name}“`
