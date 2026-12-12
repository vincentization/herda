// Screen scaffolding: hub/spoke navigation. Hubs (Reise, Extras, Profil) use TopBar; every sub-screen and trip module is a spoke with an iOS 26-style nav bar (round glass back button) and swipe-back.
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { skipNextTransition } from '../lib/pageTransition'
import type { ModuleKey } from '../lib/routes'
import { useSession } from '../lib/session'

/**
 * iOS 26-style navigation bar for spoke screens, in one row: round glass back button, then eyebrow + large title,
 * actions on the right. Sticky; once the page scrolls, the eyebrow folds away, the title shrinks and a soft
 * scroll-edge fade sits behind the bar.
 */
function NavBar({ back, backLabel, eyebrow, title, action }: { back: string; backLabel: string; eyebrow?: ReactNode; title: ReactNode; action?: ReactNode }) {
  const navigate = useNavigate()
  const [compact, setCompact] = useState(false)
  useEffect(() => {
    const onScroll = () => setCompact(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  return (
    <div className="nav-bar" data-compact={compact || undefined}>
      <button type="button" className="glass-btn" aria-label={`Zurück zu ${backLabel}`} title={`Zurück zu ${backLabel}`} onClick={() => navigate(back)}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m15 18-6-6 6-6" />
        </svg>
      </button>
      <div className="nav-bar__heading">
        {eyebrow && <div className="hd-eyebrow nav-bar__eyebrow">{eyebrow}</div>}
        <h1 className="nav-bar__title">{title}</h1>
      </div>
      {action && <div className="nav-bar__actions">{action}</div>}
    </div>
  )
}

/**
 * Spoke screen: nav bar (back + title in one row), optional subtitle, swipe right to go back (like an iOS
 * navigation stack). Scrolls to the top when the screen opens.
 */
function SpokeScreen({ back, backLabel, eyebrow, action, title, sub, children }: { back: string; backLabel: string; eyebrow?: ReactNode; action?: ReactNode; title: ReactNode; sub?: ReactNode; children: ReactNode }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  useSwipeBack(ref, () => navigate(back))
  return (
    <div ref={ref} className="spoke-screen">
      <NavBar back={back} backLabel={backLabel} eyebrow={eyebrow} title={title} action={action} />
      {sub && <div style={{ padding: '2px 20px 0', font: 'var(--type-body-s)', color: 'var(--ink-2)', textWrap: 'pretty' }}>{sub}</div>}
      {children}
    </div>
  )
}

/**
 * Swipe-back gesture (iOS 26: from anywhere on the content, not just the edge). A quick rightward drag moves the
 * screen with the finger; far or fast enough → back. Left alone: fields, the sharepic canvas, sheets/lightbox,
 * horizontal scrollers that can still scroll left, and holds (PersonDrag starts on a long press).
 */
function useSwipeBack(ref: RefObject<HTMLElement | null>, onBack: () => void) {
  const onBackRef = useRef(onBack)
  useEffect(() => {
    onBackRef.current = onBack
  })
  const { pathname } = useLocation()
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const HOLD_LIMIT = 250 // ms: a touch that rests longer is a long press (PersonDrag), not a swipe
    let startT = 0, startX = 0, startY = 0, dx = 0, lastX = 0, lastT = 0, velocity = 0
    let state: 'idle' | 'pending' | 'dragging' = 'idle'
    let timer: number | undefined

    const reset = () => {
      el.style.transition = ''
      el.style.transform = ''
      el.style.boxShadow = ''
      el.classList.remove('spoke-screen--dragging')
    }
    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return
      const t = e.touches[0]
      if (blocksSwipe(e.target)) return
      state = 'pending'
      startX = lastX = t.clientX
      startY = t.clientY
      lastT = startT = e.timeStamp
      dx = velocity = 0
    }
    const onMove = (e: TouchEvent) => {
      if (state === 'idle') return
      const t = e.touches[0]
      const mx = t.clientX - startX
      const my = t.clientY - startY
      if (state === 'pending') {
        if (Math.abs(mx) < 8 && Math.abs(my) < 8) return
        if (mx <= 0 || Math.abs(my) > Math.abs(mx) * 0.7 || e.timeStamp - startT > HOLD_LIMIT) {
          state = 'idle'
          return
        }
        state = 'dragging'
        el.style.transition = 'none'
        el.classList.add('spoke-screen--dragging')
      }
      e.preventDefault()
      dx = Math.max(0, mx)
      const dt = e.timeStamp - lastT
      if (dt > 0) velocity = (t.clientX - lastX) / dt
      lastX = t.clientX
      lastT = e.timeStamp
      el.style.transform = `translate3d(${dx}px,0,0)`
    }
    const onEnd = () => {
      if (state !== 'dragging') {
        state = 'idle'
        return
      }
      state = 'idle'
      const width = el.getBoundingClientRect().width
      const commit = dx > width * 0.35 || velocity > 0.5
      el.style.transition = 'transform .26s cubic-bezier(.2,.8,.2,1)'
      if (commit) {
        el.style.transform = 'translate3d(100%,0,0)'
        timer = window.setTimeout(() => {
          // The finger already moved the screen away: no slide on top of that.
          skipNextTransition()
          onBackRef.current()
          reset()
        }, 240)
      } else {
        el.style.transform = 'translate3d(0,0,0)'
        timer = window.setTimeout(reset, 260)
      }
    }
    document.addEventListener('touchstart', onStart, { passive: true })
    document.addEventListener('touchmove', onMove, { passive: false })
    document.addEventListener('touchend', onEnd)
    document.addEventListener('touchcancel', onEnd)
    return () => {
      document.removeEventListener('touchstart', onStart)
      document.removeEventListener('touchmove', onMove)
      document.removeEventListener('touchend', onEnd)
      document.removeEventListener('touchcancel', onEnd)
      window.clearTimeout(timer)
      reset()
    }
  }, [ref, pathname])
}

/**
 * Layout for trip modules (Wer fährt, Einkauf, Mitbringliste, Küchendienst, Unterkunft, Herde, Galerie):
 * spokes of the Reise hub, so a back bar to Übersicht; no eyebrow, the title sits level with the back button.
 * Redirects home when there is no active trip or the module is switched off.
 */
export function TripModuleLayout({ module, title, sub, action, children }: { module: ModuleKey; title: ReactNode; sub?: ReactNode; /** Top right of the nav bar, e.g. the pencil (EditButton glass) or "Link teilen". */ action?: ReactNode; children: ReactNode }) {
  const { trip } = useSession()
  if (!trip || !trip.modules[module]) return <Navigate to="/" replace />
  return (
    <SpokeScreen back="/" backLabel="Reise" title={title} sub={sub} action={action}>
      {children}
    </SpokeScreen>
  )
}

/** Layout for screens reached from Extras / Profil (Admin, …): back bar + optional eyebrow/action, then title. */
export function SubpageLayout({ back, backLabel, eyebrow, title, sub, action, children }: { back: string; backLabel: string; eyebrow?: ReactNode; title: ReactNode; sub?: ReactNode; /** Top right, e.g. the pencil (EditButton). */ action?: ReactNode; children: ReactNode }) {
  return (
    <SpokeScreen back={back} backLabel={backLabel} eyebrow={eyebrow} action={action} title={title} sub={sub}>
      {children}
    </SpokeScreen>
  )
}

/**
 * Wordmark header used on Übersicht / Extras / Profil. Always 44px high (the round buttons on Übersicht), so the
 * wordmark and the page title below it sit at the same spot on every hub whatever is on the right.
 */
export function TopBar({ right }: { right?: ReactNode }) {
  return (
    <div style={{ position: 'relative', padding: 'var(--top-gap) 20px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: 44, boxSizing: 'content-box' }}>
      <span className="hd-wordmark">herda</span>
      {right}
    </div>
  )
}



function blocksSwipe(target: EventTarget | null): boolean {
  // Sheets and the photo lightbox own their gestures.
  if (document.querySelector('[aria-modal="true"]')) return true
  if (!(target instanceof Element)) return false
  if (target.closest('input, textarea, select, canvas, [contenteditable="true"], [data-no-swipe-back]')) return true
  for (let el: Element | null = target; el && el !== document.body; el = el.parentElement) {
    if (el.scrollLeft > 0 && el.scrollWidth > el.clientWidth) return true
  }
  return false
}
