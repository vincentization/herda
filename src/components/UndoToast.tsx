// <UndoProvider>: hides deleted things, shows the «Rückgängig» toast and runs the
// real delete when the toast runs out. See src/lib/undo.ts for the pattern.
import { ConvexError } from 'convex/values'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { UNDO_MS, UndoContext, type RemoveOptions } from '../lib/undo'

const ERROR_MS = 5000

type Job = { key: number; message: string; hide: string[]; commit: () => Promise<unknown> }
type Toast = { key: number; message: string; kind: 'undo' | 'error' }

function errorMessage(e: unknown) {
  return e instanceof ConvexError && typeof e.data === 'string' ? `Löschen fehlgeschlagen: ${e.data}` : 'Löschen hat nicht geklappt. Versuch es nochmal.'
}

export function UndoProvider({ children }: { children: ReactNode }) {
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set())
  const [toast, setToast] = useState<Toast | null>(null)
  const pending = useRef<Job | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const nextKey = useRef(1)

  const unhide = useCallback((ids: string[]) => {
    setHidden((prev) => {
      const next = new Set(prev)
      for (const id of ids) next.delete(id)
      return next
    })
  }, [])

  const showError = useCallback((message: string) => {
    window.clearTimeout(timer.current)
    const key = nextKey.current++
    setToast({ key, message, kind: 'error' })
    timer.current = window.setTimeout(() => setToast((t) => (t?.key === key ? null : t)), ERROR_MS)
  }, [])

  /** Runs the pending delete now. The ids stay hidden until the server has removed them. */
  const flush = useCallback(() => {
    const job = pending.current
    if (!job) return
    pending.current = null
    window.clearTimeout(timer.current)
    setToast((t) => (t?.key === job.key ? null : t))
    job.commit().then(
      // Convex applies the query updates before the mutation promise resolves,
      // so un-hiding here never flashes the deleted item back in.
      () => unhide(job.hide),
      (e: unknown) => {
        unhide(job.hide)
        showError(errorMessage(e))
      },
    )
  }, [showError, unhide])

  const remove = useCallback(
    ({ message, hide, commit }: RemoveOptions) => {
      flush() // one undo at a time: an earlier delete is final once the next one starts
      const ids = Array.isArray(hide) ? hide : [hide]
      const key = nextKey.current++
      pending.current = { key, message, hide: ids, commit }
      setHidden((prev) => new Set([...prev, ...ids]))
      setToast({ key, message, kind: 'undo' })
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(flush, UNDO_MS)
    },
    [flush],
  )

  const undo = useCallback(() => {
    const job = pending.current
    if (!job) return
    pending.current = null
    window.clearTimeout(timer.current)
    unhide(job.hide)
    setToast(null)
  }, [unhide])

  // Leaving or backgrounding the app makes the delete final right away.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', flush)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [flush])

  const value = useMemo(() => ({ remove, isHidden: (id: string) => hidden.has(id) }), [remove, hidden])

  return (
    <UndoContext.Provider value={value}>
      {children}
      <div className="undo-toast-region" aria-live="polite">
        {toast && (
          <div key={toast.key} className={`undo-toast${toast.kind === 'error' ? ' undo-toast--error' : ''}`} role="status">
            <span className="undo-toast__text">{toast.message}</span>
            {toast.kind === 'undo' ? (
              <button type="button" className="undo-toast__action" onClick={undo}>
                Rückgängig
              </button>
            ) : (
              <button type="button" className="undo-toast__action" onClick={() => setToast(null)} aria-label="Schliessen">
                ×
              </button>
            )}
            {toast.kind === 'undo' && <span className="undo-toast__timer" style={{ animationDuration: `${UNDO_MS}ms` }} />}
          </div>
        )}
      </div>
    </UndoContext.Provider>
  )
}
