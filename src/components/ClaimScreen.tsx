// "Wer bist du?": shown after joining via the trip link. Picking a name from the Orga's list
// takes over everything planned for it (seat, bed, duties …); everyone else joins as Gast.
import { useState, type FormEvent } from 'react'
import { useMutation } from 'convex/react'
import { ConvexError } from 'convex/values'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import type { Person } from './ui'
import { JoinSteps } from './JoinSteps'
import { Avatar, Button, ErrorText, TextField } from './ui'

function errorText(e: unknown): string {
  return e instanceof ConvexError && typeof e.data === 'string' ? e.data : 'Das hat nicht geklappt. Versuch es nochmal.'
}

export function ClaimScreen({ tripId, tripName, people, myName }: { tripId: Id<'trips'>; tripName: string; people: Array<Person & { id: Id<'users'> }>; myName: string | null }) {
  const claim = useMutation(api.standIns.claim)
  const joinAsGuest = useMutation(api.standIns.joinAsGuest)
  const [picked, setPicked] = useState<Id<'users'> | null>(null)
  // No names on the list: straight to "Wie heisst du?".
  const [guest, setGuest] = useState(people.length === 0)
  const [name, setName] = useState(myName ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const chosen = people.find((p) => p.id === picked) ?? null

  async function run(action: () => Promise<null>) {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (e) {
      setError(errorText(e))
      setPicked(null)
    }
    setBusy(false)
  }

  function submitGuest(e: FormEvent) {
    e.preventDefault()
    if (name.trim()) void run(() => joinAsGuest({ tripId, name: name.trim() }))
  }

  return (
    <div className="app">
      <div style={{ padding: '36px 20px 40px', display: 'flex', flexDirection: 'column', gap: 22 }}>
        <JoinSteps current={3} />
        <div style={{ padding: '0 4px' }}>
          <div className="hd-eyebrow">{tripName}</div>
          <div style={{ font: 'var(--type-display-m)', marginTop: 10 }}>{guest ? 'Wie heisst du?' : 'Wer bist du?'}</div>
          <div style={{ font: 'var(--type-body-s)', color: 'var(--ink-2)', marginTop: 8, textWrap: 'pretty' }}>
            {guest
              ? 'Du stehst nicht auf der Liste der Orga. Du bist erst einmal als Gast in der Herde und zählst bei der Planung noch nicht mit, bis die Orga dich als Teilnehmer aufnimmt.'
              : 'Die Orga hat dich vielleicht schon eingeplant. Wähl deinen Namen, dann gehören Platz im Auto, Bett und Dienste dir.'}
          </div>
        </div>
        {guest ? (
          <form onSubmit={submitGuest} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="hd-slip">
              <TextField label="Dein Name" value={name} onChange={setName} placeholder="Vor- und Nachname" autoComplete="name" />
            </div>
            <ErrorText>{error}</ErrorText>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <Button type="submit" variant="primary" disabled={busy || !name.trim()} style={{ width: '100%', justifyContent: 'center' }}>
                Als Gast beitreten
              </Button>
              {people.length > 0 && (
                <Button variant="ghost" disabled={busy} onClick={() => { setError(null); setGuest(false) }} style={{ width: '100%', justifyContent: 'center' }}>
                  Zurück zur Liste
                </Button>
              )}
            </div>
          </form>
        ) : (
          <>
            <div className="hd-slip" style={{ padding: '4px 14px' }}>
              {people.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPicked(p.id)}
                  aria-pressed={picked === p.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    width: '100%',
                    padding: '10px 0',
                    background: 'none',
                    border: 'none',
                    borderBottom: '1.5px solid var(--paper-sunk)',
                    textAlign: 'left',
                    cursor: 'pointer',
                    color: 'inherit',
                    opacity: picked && picked !== p.id ? 0.5 : 1,
                  }}
                >
                  <Avatar person={p} size="lg" />
                  <span style={{ flex: 1, minWidth: 0, font: '500 15px var(--font-ui)' }}>{p.name}</span>
                  {picked === p.id && <span style={{ font: 'var(--type-meta)', color: 'var(--terracotta-deep)' }}>Ausgewählt</span>}
                </button>
              ))}
            </div>
            <ErrorText>{error}</ErrorText>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <Button
                variant="primary"
                disabled={busy || !chosen}
                onClick={() => chosen && void run(() => claim({ tripId, userId: chosen.id }))}
                style={{ width: '100%', justifyContent: 'center' }}
              >
                {chosen ? `Ich bin ${chosen.name}` : 'Wähl deinen Namen'}
              </Button>
              <Button variant="ghost" disabled={busy} onClick={() => { setError(null); setPicked(null); setGuest(true) }} style={{ width: '100%', justifyContent: 'center' }}>
                Ich stehe nicht auf der Liste
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
