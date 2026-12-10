// Authenticated app frame: auth gate, onboarding redirect, session context and the floating pill nav.
import { useEffect, useRef } from 'react'
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router'
import { useConvexAuth, useMutation, useQuery } from 'convex/react'
import { api } from '../../convex/_generated/api'
import { NAV_TABS, tabOf } from '../lib/routes'
import { SessionContext } from '../lib/session'
import { GruschelBanner } from './GruschelBanner'
import { UndoProvider } from './UndoToast'
import { Loading } from './ui'

export function AppShell() {
  const { isLoading, isAuthenticated } = useConvexAuth()
  const location = useLocation()
  if (isLoading) return <div className="app"><Loading /></div>
  if (!isAuthenticated) {
    const next = location.pathname + location.search
    return <Navigate to={next === '/' ? '/anmelden' : `/anmelden?next=${encodeURIComponent(next)}`} replace />
  }
  return <SignedIn />
}

function SignedIn() {
  const me = useQuery(api.users.me)
  const trip = useQuery(api.trips.active)
  const ensure = useMutation(api.users.ensure)
  const ensured = useRef(false)
  const { pathname } = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    if (ensured.current) return
    ensured.current = true
    void ensure({})
  }, [ensure])

  if (me === undefined || trip === undefined) return <div className="app"><Loading /></div>
  if (me === null) return <Navigate to="/anmelden" replace />
  if (me.needsOnboarding && pathname !== '/profil/bearbeiten') return <Navigate to="/profil/bearbeiten?willkommen=1" replace />

  const current = tabOf(pathname)
  return (
    <SessionContext.Provider value={{ me, trip }}>
      <UndoProvider>
      <div className="app">
        {!me.needsOnboarding && <GruschelBanner />}
        <Outlet />
      </div>
      {!me.needsOnboarding && (
        <nav className="hd-nav app-nav">
          {NAV_TABS.map((t) => (
            <button key={t.label} type="button" className="hd-nav__item" aria-current={current === t.label ? 'page' : undefined} style={{ padding: '9px 18px' }} onClick={() => navigate(t.path)}>
              {t.label}
            </button>
          ))}
        </nav>
      )}
      </UndoProvider>
    </SessionContext.Provider>
  )
}
