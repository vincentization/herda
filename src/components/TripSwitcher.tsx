// "Reise wechseln" bottom sheet (design: switcher in Herda App v4 DE).
import { useMutation, useQuery } from 'convex/react'
import { useNavigate } from 'react-router'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { monthYear, phaseOf } from '../lib/dates'
import { Button, Chip, Eyebrow, Sheet } from './ui'

export function TripSwitcher({ activeId, onClose }: { activeId: string | null; onClose: () => void }) {
  const trips = useQuery(api.trips.mine)
  const setActive = useMutation(api.trips.setActive)
  const navigate = useNavigate()

  const activate = async (tripId: Id<'trips'>) => {
    await setActive({ tripId })
    onClose()
    navigate('/')
  }

  const upcoming = (trips ?? []).filter((t) => phaseOf(t) !== 'past')
  const past = (trips ?? []).filter((t) => phaseOf(t) === 'past').reverse()

  return (
    <Sheet title="Reise wechseln" onClose={onClose}>
      {upcoming.length > 0 && (
        <>
          <Eyebrow style={{ margin: '8px 4px 0' }}>Demnächst</Eyebrow>
          {upcoming.map((t) => {
            const active = t.id === activeId
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => void activate(t.id)}
                className="hd-slip"
                style={{ textAlign: 'left', cursor: 'pointer', font: 'inherit', display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px' }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="hd-slip__title">{t.name}</div>
                  <div style={{ font: 'var(--type-caption)', color: 'var(--ink-2)', marginTop: 4 }}>
                    {monthYear(t.startDate)} · {t.people} dabei
                  </div>
                </div>
                <Chip tone={active ? 'accent' : 'quiet'}>{active ? 'Aktiv' : 'Offen'}</Chip>
              </button>
            )
          })}
        </>
      )}
      {past.length > 0 && (
        <>
          <Eyebrow style={{ margin: '8px 4px 0' }}>Vergangen</Eyebrow>
          <div className="hd-slip" style={{ padding: '4px 14px' }}>
            {past.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => void activate(t.id)}
                style={{
                  all: 'unset',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '11px 0',
                  borderBottom: '1.5px solid var(--paper-sunk)',
                  width: '100%',
                  boxSizing: 'border-box',
                }}
              >
                <span style={{ flex: 1, minWidth: 0, font: '500 14px var(--font-ui)' }}>{t.name}</span>
                <span style={{ font: 'var(--type-caption)', color: 'var(--ink-3)' }}>{monthYear(t.startDate)}</span>
                {t.id === activeId && <Chip tone="accent">Aktiv</Chip>}
              </button>
            ))}
          </div>
        </>
      )}
      <Button
        style={{ alignSelf: 'flex-start', marginTop: 6 }}
        onClick={() => {
          onClose()
          navigate('/admin/neu')
        }}
      >
        Neue Reise starten
      </Button>
    </Sheet>
  )
}
