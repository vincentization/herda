// CREW "Die Herde" (design: "Herda App v4 DE" → CREW).
import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { useQuery } from 'convex/react'
import { api } from '../../convex/_generated/api'
import { TripModuleLayout } from '../components/layouts'
import { Avatar, Button, ButtonRow, Chip, Loading, Stack } from '../components/ui'
import { useIsOrga, useSession, type ActiveTrip } from '../lib/session'

export default function CrewPage() {
  const { trip } = useSession()
  if (!trip) return <Navigate to="/" replace />
  return <Crew trip={trip} />
}

function Crew({ trip }: { trip: NonNullable<ActiveTrip> }) {
  const isOrga = useIsOrga()
  const navigate = useNavigate()
  const crew = useQuery(api.crew.list, { tripId: trip.id })
  const [copied, setCopied] = useState(false)

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/j/${trip.joinCode}`)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard not available (e.g. insecure context): nothing to do.
    }
  }

  return (
    <TripModuleLayout module="crew" title="Die Herde" sub={crew ? `${crew.dabei} dabei · ${crew.vielleicht} vielleicht` : undefined}>
      {crew === undefined ? (
        <Loading />
      ) : (
        <Stack>
          <div className="hd-slip" style={{ padding: '6px 14px' }}>
            {crew.members.map((m) => {
              const parts: string[] = []
              if (trip.modules.rides) parts.push(m.car ?? (m.takesTrain ? 'Nimmt den Zug' : 'Braucht einen Platz'))
              if (trip.modules.stay) parts.push(m.room ?? 'Noch kein Bett')
              const tag = m.tag ?? (m.status === 'vielleicht' ? 'Vielleicht' : null)
              return (
                <div key={m.person.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderBottom: '1.5px solid var(--paper-sunk)' }}>
                  <Avatar person={m.person} size="lg" />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ font: '500 14px var(--font-ui)' }}>{m.isSelf ? `${m.person.name} (du)` : m.person.name}</div>
                    {parts.length > 0 && <div style={{ font: 'var(--type-caption)', color: 'var(--ink-3)' }}>{parts.join(' · ')}</div>}
                  </div>
                  {tag && <Chip tone="quiet">{tag}</Chip>}
                </div>
              )
            })}
          </div>
          <ButtonRow>
            {isOrga && (
              <Button variant="primary" onClick={() => navigate('/admin')}>
                Jemanden einladen
              </Button>
            )}
            <Button onClick={() => void copyLink()}>{copied ? 'Kopiert' : 'Link kopieren'}</Button>
          </ButtonRow>
        </Stack>
      )}
    </TripModuleLayout>
  )
}
