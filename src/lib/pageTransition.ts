// Page transitions (View Transitions API): hub ↔ spoke slides like an iOS navigation stack, switching between the
// main tabs (Reise · Extras · Profil) crossfades. The kind is set as data-transition on <html>; see index.css.
import { NAV_TABS, tabOf } from './routes'

export type TransitionKind = 'forward' | 'back' | 'fade'

const HUBS = new Set<string>(NAV_TABS.map((t) => t.path))

/** 0 for a hub, else how many levels below its tab's hub (/fahrten 1, /extras/rezepte/abc 2, /admin/neu 2). */
function depth(pathname: string): number {
  const path = pathname.replace(/\/+$/, '') || '/'
  if (HUBS.has(path)) return 0
  const hub = NAV_TABS.find((t) => t.label === tabOf(path))!.path
  const rest = hub !== '/' && path.startsWith(hub) ? path.slice(hub.length) : path
  return rest.split('/').filter(Boolean).length
}

/** Screens outside the signed-in app (login, join link). */
const outside = (p: string) => p.startsWith('/anmelden') || p.startsWith('/j/')

export function transitionKind(from: string, to: string): TransitionKind | null {
  if (from === to) return null
  // The photo lightbox opens and closes as an overlay on the gallery.
  if (from.startsWith('/galerie') && to.startsWith('/galerie')) return null
  if (outside(from) || outside(to) || tabOf(from) !== tabOf(to)) return 'fade'
  const a = depth(from)
  const b = depth(to)
  if (b > a) return 'forward'
  if (b < a) return 'back'
  return 'fade'
}

let skipNext = false
/** The next navigation gets no transition, e.g. after the swipe-back gesture already moved the screen away. */
export function skipNextTransition() {
  skipNext = true
}

// Safari/Chrome play their own animation for edge-swipe back/forward; then ours would play twice.
let uaTransition = false
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', (e) => {
    uaTransition = (e as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition === true
  }, true)
}

/** Takes (and clears) the one-shot flags; true if this navigation should not animate. */
export function consumeSkip(isPop: boolean): boolean {
  const skip = skipNext || (isPop && uaTransition)
  skipNext = false
  uaTransition = false
  return skip
}
