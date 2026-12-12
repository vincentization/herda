// PROFIL · VERGANGENE REISEN (spoke of the Profil hub).
import { useNavigate } from 'react-router'
import { useMutation, useQuery } from 'convex/react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { SubpageLayout } from '../components/layouts'
import { Chip, Loading, Placeholder } from '../components/ui'
import { monthYear, phaseOf } from '../lib/dates'
import { useSession } from '../lib/session'

export default function PastTripsPage() {
  const { trip } = useSession()
  const trips = useQuery(api.trips.mine)
  const setActive = useMutation(api.trips.setActive)
  const navigate = useNavigate()

  const past = (trips ?? []).filter((t) => phaseOf(t) === 'past').reverse()

  const open = async (tripId: Id<'trips'>) => {
    await setActive({ tripId })
    navigate('/')
  }

  return (
    <SubpageLayout
      back="/profil"
      backLabel="Profil"
      eyebrow="Profil"
      title="Vergangene Reisen"
      sub={trips ? (past.length ? `${past.length} ${past.length === 1 ? 'Reise' : 'Reisen'} mit der Herde` : 'Noch keine Reise vorbei.') : undefined}
    >
      {trips === undefined ? (
        <Loading />
      ) : (
        <div style={{ padding: '16px 16px 24px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {past.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => void open(t.id)}
                className="hd-slip"
                style={{ textAlign: 'left', cursor: 'pointer', font: 'inherit', display: 'flex', gap: 12, alignItems: 'center', padding: 10 }}
              >
                <Placeholder style={{ width: 64, height: 64, flex: 'none' }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ font: 'var(--type-display-xs)' }}>{t.name}</div>
                  <div style={{ font: 'var(--type-caption)', color: 'var(--ink-2)', marginTop: 4 }}>
                    {monthYear(t.startDate)} · {t.people} waren dabei
                  </div>
                </div>
                {trip?.id === t.id && <Chip tone="accent">Aktiv</Chip>}
                <span style={{ color: 'var(--ink-3)', paddingRight: 6 }}>→</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </SubpageLayout>
  )
}
