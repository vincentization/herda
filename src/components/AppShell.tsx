// Authenticated app frame: auth gate, onboarding redirect, session context and the floating pill nav («Fließende Pille»).
import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties } from 'react'
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router'
import { useConvexAuth, useMutation, useQuery } from 'convex/react'
import { api } from '../../convex/_generated/api'
import { useAppBadge, useInboxCount } from '../lib/notifications'
import { isInstalled } from '../lib/install'
import { NAV_TABS, tabOf } from '../lib/routes'
import { SessionContext } from '../lib/session'
import { ClaimScreen } from './ClaimScreen'
import { NotificationToast } from './NotificationToast'
import { UndoProvider } from './UndoToast'
import { Loading } from './ui'

// Only signed-out visitors see the landing page, so the app doesn't load it up front.
const LandingPage = lazy(() => import('../pages/LandingPage'))

export function AppShell() {
  const { isLoading, isAuthenticated } = useConvexAuth()
  const location = useLocation()
  if (isLoading) return <div className="app"><Loading /></div>
  if (!isAuthenticated) {
    // A bare "/" in the browser is the landing page. Links into the app (also "/?broetchen" from a
    // notification) and the installed app go to the sign-in, which returns there afterwards.
    if (location.pathname === '/' && !location.search) {
      if (isInstalled()) return <Navigate to="/anmelden" replace />
      return (
        <Suspense fallback={<div className="app"><Loading /></div>}>
          <LandingPage />
        </Suspense>
      )
    }
    const next = location.pathname + location.search
    return <Navigate to={`/anmelden?next=${encodeURIComponent(next)}`} replace />
  }
  return <SignedIn />
}

function SignedIn() {
  const me = useQuery(api.users.me)
  const trip = useQuery(api.trips.active)
  // "Wer bist du?" after joining via the trip link while names are still open.
  const claim = useQuery(api.standIns.claimPrompt, trip ? { tripId: trip.id } : 'skip')
  const ensure = useMutation(api.users.ensure)
  // App icon badge = the bell's number (Neuigkeiten).
  useAppBadge(useInboxCount(trip?.id))
  const ensured = useRef(false)
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const current = tabOf(pathname)
  const activeIndex = NAV_TABS.findIndex((t) => t.label === current)
  // Direction of the last tab change, so the pill's leading edge stretches first (see .app-nav::after).
  const [prevIndex, setPrevIndex] = useState(activeIndex)
  const [navDir, setNavDir] = useState<'left' | 'right'>('right')
  if (prevIndex !== activeIndex) {
    setPrevIndex(activeIndex)
    setNavDir(activeIndex > prevIndex ? 'right' : 'left')
  }

  useEffect(() => {
    if (ensured.current) return
    ensured.current = true
    void ensure({})
  }, [ensure])

  if (me === undefined || trip === undefined || (trip && claim === undefined)) return <div className="app"><Loading /></div>
  if (me === null) return <Navigate to="/anmelden" replace />
  // Before onboarding: picking a name (or entering one as Gast) also sets the account's name.
  if (trip && claim) return <ClaimScreen tripId={trip.id} tripName={claim.tripName} people={claim.people} myName={me.fullName} />
  if (me.needsOnboarding && pathname !== '/profil/bearbeiten') return <Navigate to="/profil/bearbeiten?willkommen=1" replace />

  return (
    <SessionContext.Provider value={{ me, trip }}>
      <UndoProvider>
      <div className="app">
        <Outlet />
      </div>
      {!me.needsOnboarding && (
        <>
          <NotificationToast tripId={trip?.id} />
          <div className="app-nav-fade" aria-hidden="true" />
          <nav aria-label="Hauptmenü" className="app-nav" data-dir={navDir} style={{ '--nav-active': activeIndex } as CSSProperties}>
            {NAV_TABS.map((t) => (
              <button key={t.label} type="button" className="app-nav__item" aria-current={current === t.label ? 'page' : undefined} onClick={() => navigate(t.path)}>
                <NavIcon tab={t.label} />
                {t.label}
              </button>
            ))}
          </nav>
        </>
      )}
      </UndoProvider>
    </SessionContext.Provider>
  )
}

/** Lucide-style stroke icons from the design: map (Reise), sparkles (Extras), circle-user (Profil). */
function NavIcon({ tab }: { tab: (typeof NAV_TABS)[number]['label'] }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: 'none' }}>
      {tab === 'Reise' && (
        <>
          <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
          <line x1="9" x2="9" y1="3" y2="18" />
          <line x1="15" x2="15" y1="6" y2="21" />
        </>
      )}
      {tab === 'Extras' && (
        <>
          <path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z" />
          <path d="M20 3v4" />
          <path d="M22 5h-4" />
          <path d="M4 17v2" />
          <path d="M5 18H3" />
        </>
      )}
      {tab === 'Profil' && (
        <>
          <path d="M18 20a6 6 0 0 0-12 0" />
          <circle cx="12" cy="10" r="4" />
          <circle cx="12" cy="12" r="10" />
        </>
      )}
    </svg>
  )
}
