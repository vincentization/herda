// Screen scaffolding from "Herda App v4 DE": MODUL-KOPF (sub-tab chips + title) and back-header screens.
import { useEffect, useRef, type ReactNode } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { TRIP_MODULES, type ModuleKey } from '../lib/routes'
import { useSession } from '../lib/session'
import { Button, Chip } from './ui'

function Title({ title, sub }: { title: ReactNode; sub?: ReactNode }) {
  return (
    <div style={{ padding: '10px 20px 0' }}>
      <div style={{ font: 'var(--type-display-l)' }}>{title}</div>
      {sub && <div style={{ font: 'var(--type-body-s)', color: 'var(--ink-2)', marginTop: 6, textWrap: 'pretty' }}>{sub}</div>}
    </div>
  )
}

/**
 * Layout for trip modules (Wer fährt, Einkauf, Wer bringt was mit, Küchendienst, Unterkunft, Herde, Galerie):
 * scrollable chip row of the trip's enabled modules, then title + subtitle.
 * Redirects home when there is no active trip or the module is switched off.
 */
export function TripModuleLayout({ module, title, sub, children }: { module: ModuleKey; title: ReactNode; sub?: ReactNode; children: ReactNode }) {
  const { trip } = useSession()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const rowRef = useRef<HTMLDivElement>(null)

  // Sub-routes (e.g. /galerie/<photoId>) keep their module chip highlighted.
  const section = '/' + (pathname.split('/')[1] ?? '')

  useEffect(() => {
    window.scrollTo(0, 0)
    const row = rowRef.current
    const active = row?.querySelector<HTMLElement>('.hd-chip--accent')
    if (row && active) row.scrollLeft = Math.max(0, active.offsetLeft - row.offsetLeft - 40)
  }, [section])

  if (!trip || !trip.modules[module]) return <Navigate to="/" replace />
  const tabs = TRIP_MODULES.filter((m) => m.module === null || trip.modules[m.module])
  return (
    <>
      <div ref={rowRef} className="hide-scrollbar" style={{ padding: '6px 16px 4px', display: 'flex', gap: 6, overflowX: 'auto' }}>
        {tabs.map((t) => (
          <Chip key={t.path} tone={t.path === section ? 'accent' : 'default'} onClick={() => navigate(t.path)} style={{ padding: '8px 12px', flex: 'none' }}>
            {t.label}
          </Chip>
        ))}
      </div>
      <Title title={title} sub={sub} />
      {children}
    </>
  )
}

/** Layout for screens reached from Extras / Profil (Admin, …): ghost back button + eyebrow, then title. */
export function SubpageLayout({ back, backLabel, eyebrow, title, sub, action, children }: { back: string; backLabel: string; eyebrow?: ReactNode; title: ReactNode; sub?: ReactNode; /** Top right, e.g. the pencil (EditButton). */ action?: ReactNode; children: ReactNode }) {
  const navigate = useNavigate()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])
  return (
    <>
      <div style={{ padding: '6px 16px 0', display: 'flex', alignItems: 'center', gap: 10, minHeight: 38 }}>
        <Button variant="ghost" size="sm" onClick={() => navigate(back)}>
          {backLabel}
        </Button>
        {eyebrow && (
          <span className="hd-eyebrow" style={{ marginLeft: 'auto' }}>
            {eyebrow}
          </span>
        )}
        {action && <span style={{ marginLeft: eyebrow ? undefined : 'auto', display: 'flex' }}>{action}</span>}
      </div>
      <Title title={title} sub={sub} />
      {children}
    </>
  )
}

/** Wordmark header used on Übersicht / Extras / Profil. */
export function TopBar({ right }: { right?: ReactNode }) {
  return (
    <div style={{ padding: '6px 20px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', minHeight: 42 }}>
      <span className="hd-wordmark">herda</span>
      {right}
    </div>
  )
}


