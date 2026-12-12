// BrowserRouter with page transitions: every navigation (links, navigate(), browser back/forward) renders inside
// document.startViewTransition, with the kind from lib/pageTransition. The declarative BrowserRouter ignores
// `viewTransition`, so this is its own small router on the same history.
import { useLayoutEffect, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { Router, UNSAFE_createBrowserHistory as createBrowserHistory, type Location, type NavigationType } from 'react-router'
import { consumeSkip, transitionKind } from '../lib/pageTransition'

const history = createBrowserHistory({ v5Compat: true })

type State = { action: NavigationType; location: Location }

let current: ViewTransition | null = null

export function TransitionRouter({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ action: history.action, location: history.location })

  useLayoutEffect(() => {
    let shown = history.location.pathname
    return history.listen((next) => {
      const from = shown
      shown = next.location.pathname
      const skip = consumeSkip(next.action === 'POP')
      let kind = next.action === 'REPLACE' || skip ? null : transitionKind(from, next.location.pathname)
      if (kind && kind !== 'fade' && matchMedia('(prefers-reduced-motion: reduce)').matches) kind = 'fade'
      if (!kind || !document.startViewTransition || document.visibilityState !== 'visible') {
        setState(next)
        return
      }
      const root = document.documentElement
      root.dataset.transition = kind
      const vt = document.startViewTransition(() => flushSync(() => setState(next)))
      current = vt
      const done = () => {
        if (current === vt) {
          current = null
          delete root.dataset.transition
        }
      }
      vt.finished.then(done, done)
    })
  }, [])

  return (
    <Router location={state.location} navigationType={state.action} navigator={history}>
      {children}
    </Router>
  )
}
