// CREW "Die Herde" (design: "Herda App v4 DE" → CREW).
import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router'
import { useMutation, useQuery } from 'convex/react'
import { ConvexError } from 'convex/values'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { TripModuleLayout } from '../components/layouts'
import { Avatar, Button, ButtonRow, Chip, ErrorText, Field, Loading, Sheet, Slip, Stack, TextField } from '../components/ui'
import { useIsOrga, useSession, type ActiveTrip } from '../lib/session'

type OpenName = { id: Id<'users'>; name: string }

function errorText(e: unknown): string {
  return e instanceof ConvexError && typeof e.data === 'string' ? e.data : 'Das hat nicht geklappt. Versuch es nochmal.'
}

export default function CrewPage() {
  const { trip } = useSession()
  if (!trip) return <Navigate to="/" replace />
  return <Crew trip={trip} />
}

function Crew({ trip }: { trip: NonNullable<ActiveTrip> }) {
  const crew = useQuery(api.crew.list, { tripId: trip.id })
  const [copied, setCopied] = useState(false)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<OpenName | null>(null)
  const [guest, setGuest] = useState<OpenName | null>(null)
  const isOrga = useIsOrga()
  const [notice, setNotice] = useState<string | null>(null)

  async function shareLink() {
    const url = `${window.location.origin}/j/${trip.joinCode}`
    if (navigator.share) {
      try {
        // Only the URL: extra text ends up in the copied value and breaks pasting it into a browser.
        await navigator.share({ url })
        return
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard not available (e.g. insecure context): nothing to do.
    }
  }

  const open = crew?.members.filter((m) => m.placeholder).length ?? 0

  const sub = crew
    ? [`${crew.dabei} dabei`, `${crew.vielleicht} vielleicht`, crew.gaeste ? `${crew.gaeste} ${crew.gaeste === 1 ? 'Gast' : 'Gäste'}` : null].filter(Boolean).join(' · ')
    : undefined

  return (
    <TripModuleLayout module="crew" title="Die Herde" sub={sub}>
      {crew === undefined ? (
        <Loading />
      ) : (
        <Stack>
          <div className="hd-slip" style={{ padding: '6px 14px' }}>
            {crew.members.map((m) => {
              const parts: string[] = []
              if (m.placeholder) parts.push('Noch nicht angemeldet')
              if (m.status === 'gast') parts.push('Zählt bei der Planung noch nicht mit')
              if (trip.modules.rides) parts.push(m.car ?? (m.takesTrain ? 'Reist individuell an' : 'Braucht einen Platz'))
              if (trip.modules.stay) parts.push(m.room ?? 'Noch kein Bett')
              const tag = m.status === 'gast' ? 'Gast' : (m.tag ?? (m.placeholder ? 'Offen' : m.status === 'vielleicht' ? 'Vielleicht' : null))
              const openName = m.placeholder ? { id: m.person.id, name: m.placeholder.name } : null
              const guestOf = m.status === 'gast' && isOrga && !m.isSelf ? { id: m.person.id, name: m.person.name } : null
              const content = (
                <>
                  <Avatar person={m.person} size="lg" />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ font: '500 14px var(--font-ui)' }}>{m.isSelf ? `${m.person.name} (du)` : m.person.name}</div>
                    {parts.length > 0 && <div style={{ font: 'var(--type-caption)', color: 'var(--ink-3)' }}>{parts.join(' · ')}</div>}
                  </div>
                  {tag && <Chip tone="quiet">{tag}</Chip>}
                </>
              )
              if ((!openName && !guestOf) || trip.archived) {
                return (
                  <div key={m.person.id} style={rowStyle}>
                    {content}
                  </div>
                )
              }
              return (
                <button
                  key={m.person.id}
                  type="button"
                  onClick={() => (openName ? setEditing(openName) : setGuest(guestOf))}
                  style={{ ...rowStyle, width: '100%', background: 'none', border: 'none', borderBottom: rowStyle.borderBottom, textAlign: 'left', cursor: 'pointer', color: 'inherit' }}
                >
                  {content}
                </button>
              )
            })}
          </div>
          {notice && <div style={{ font: 'var(--type-meta)', color: 'var(--ink-2)' }}>{notice}</div>}
          {!trip.archived && open > 0 && (
            <div style={{ font: 'var(--type-caption)', color: 'var(--ink-3)' }}>
              {open === 1 ? '1 Name ist' : `${open} Namen sind`} noch offen. Wer den Link öffnet, wählt nach der Anmeldung seinen Namen aus und übernimmt Auto, Bett und Dienste.
            </div>
          )}
          <ButtonRow>
            {!trip.archived && (
              <Button variant="primary" onClick={() => { setNotice(null); setAdding(true) }}>
                Mitreisende hinzufügen
              </Button>
            )}
            <Button onClick={() => void shareLink()}>{copied ? 'Link kopiert' : 'Link teilen'}</Button>
          </ButtonRow>
        </Stack>
      )}
      {adding && <AddSheet tripId={trip.id} onClose={() => setAdding(false)} onDone={(msg) => { setAdding(false); setNotice(msg) }} />}
      {guest && <GuestSheet tripId={trip.id} person={guest} onClose={() => setGuest(null)} onDone={(msg) => { setGuest(null); setNotice(msg) }} />}
      {editing && <EditSheet tripId={trip.id} person={editing} modules={trip.modules} onClose={() => setEditing(null)} />}
    </TripModuleLayout>
  )
}

const rowStyle = { display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderBottom: '1.5px solid var(--paper-sunk)' } as const

function AddSheet({ tripId, onClose, onDone }: { tripId: Id<'trips'>; onClose: () => void; onDone: (notice: string) => void }) {
  const add = useMutation(api.standIns.add)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const names = text.split(/[\n,]/).map((n) => n.trim()).filter(Boolean)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (names.length === 0) return
    setBusy(true)
    setError(null)
    try {
      const n = await add({ tripId, names })
      onDone(n === 1 ? `${names[0]} steht jetzt in der Herde.` : `${n} Namen stehen jetzt in der Herde.`)
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }

  return (
    <Sheet title="Mitreisende hinzufügen" onClose={onClose}>
      <form onSubmit={submit}>
        <Slip style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Field label="Namen">
            <textarea
              className="hd-input"
              rows={5}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={'Anna\nBen\nCarla'}
              autoComplete="off"
              style={{ width: '100%', resize: 'vertical', font: 'var(--type-body-s)' }}
            />
          </Field>
          <div style={{ font: 'var(--type-caption)', color: 'var(--ink-3)' }}>
            Ein Name pro Zeile. Du kannst sie sofort für Autos, Zimmer und Dienste einplanen. Sobald sich jemand über den Link anmeldet, wählt er seinen Namen aus und übernimmt alles.
          </div>
          <ErrorText>{error}</ErrorText>
          <ButtonRow>
            <Button type="submit" variant="primary" disabled={busy || names.length === 0}>
              {names.length > 1 ? `${names.length} hinzufügen` : 'Hinzufügen'}
            </Button>
          </ButtonRow>
        </Slip>
      </form>
    </Sheet>
  )
}

function GuestSheet({ tripId, person, onClose, onDone }: { tripId: Id<'trips'>; person: OpenName; onClose: () => void; onDone: (notice: string) => void }) {
  const makeParticipant = useMutation(api.standIns.makeParticipant)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function promote() {
    setBusy(true)
    setError(null)
    try {
      await makeParticipant({ tripId, userId: person.id })
      onDone(`${person.name} ist jetzt Teilnehmer und zählt bei der Planung mit.`)
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }

  return (
    <Sheet title={person.name} onClose={onClose}>
      <Slip style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ font: 'var(--type-body-s)', color: 'var(--ink-2)' }}>
          {person.name} ist über den Link als Gast dazugekommen und zählt bei Küchendienst, Brötchen und Plätzen noch nicht mit.
        </div>
        <ErrorText>{error}</ErrorText>
        <ButtonRow>
          <Button variant="primary" disabled={busy} onClick={() => void promote()}>
            Als Teilnehmer aufnehmen
          </Button>
        </ButtonRow>
      </Slip>
    </Sheet>
  )
}

function EditSheet({ tripId, person, modules, onClose }: { tripId: Id<'trips'>; person: OpenName; modules: { rides: boolean; stay: boolean }; onClose: () => void }) {
  const rename = useMutation(api.standIns.rename)
  const remove = useMutation(api.standIns.remove)
  const [name, setName] = useState(person.name)
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(action: () => Promise<null>) {
    setBusy(true)
    setError(null)
    try {
      await action()
      onClose()
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }

  function save(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    void run(() => rename({ tripId, userId: person.id, name: name.trim() }))
  }

  return (
    <Sheet title={person.name} onClose={onClose}>
      <form onSubmit={save}>
        <Slip style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <TextField label="Name" value={name} onChange={setName} autoComplete="off" />
          <div style={{ font: 'var(--type-caption)', color: 'var(--ink-3)' }}>
            Noch nicht angemeldet. Wer sich über den Link anmeldet und diesen Namen wählt, übernimmt Zimmer, Platz und Dienste.
          </div>
          <ButtonRow>
            <Button type="submit" variant="primary" disabled={busy || !name.trim() || name.trim() === person.name}>
              Namen speichern
            </Button>
          </ButtonRow>
          <Placement tripId={tripId} userId={person.id} modules={modules} onError={setError} />
          <ErrorText>{error}</ErrorText>
          <ButtonRow>
            {confirmDelete ? (
              <Button disabled={busy} onClick={() => void run(() => remove({ tripId, userId: person.id }))}>
                Wirklich löschen
              </Button>
            ) : (
              <Button variant="ghost" disabled={busy} onClick={() => setConfirmDelete(true)}>
                Aus der Herde entfernen
              </Button>
            )}
          </ButtonRow>
        </Slip>
      </form>
    </Sheet>
  )
}

function Placement({ tripId, userId, modules, onError }: { tripId: Id<'trips'>; userId: Id<'users'>; modules: { rides: boolean; stay: boolean }; onError: (e: string | null) => void }) {
  const data = useQuery(api.standIns.placement, { tripId, userId })
  const setRoom = useMutation(api.standIns.setRoom)
  const setCar = useMutation(api.standIns.setCar)
  if (!data || (!modules.stay && !modules.rides)) return null

  async function run(action: () => Promise<null>) {
    onError(null)
    try {
      await action()
    } catch (err) {
      onError(errorText(err))
    }
  }

  return (
    <>
      {modules.stay && data.rooms.length > 0 && (
        <Field label="Zimmer">
          <select
            className="hd-input"
            value={data.roomId ?? ''}
            onChange={(e) => void run(() => setRoom({ tripId, userId, roomId: (e.target.value || null) as Id<'rooms'> | null }))}
          >
            <option value="">Noch kein Bett</option>
            {data.rooms.map((r) => (
              <option key={r.id} value={r.id} disabled={r.free === 0 && r.id !== data.roomId}>
                {r.name} {r.id === data.roomId ? '' : `(${r.free} frei)`}
              </option>
            ))}
          </select>
        </Field>
      )}
      {modules.rides && data.cars.length > 0 && !data.drives && (
        <Field label="Mitfahren bei">
          <select
            className="hd-input"
            value={data.carId ?? ''}
            onChange={(e) => void run(() => setCar({ tripId, userId, carId: (e.target.value || null) as Id<'cars'> | null }))}
          >
            <option value="">Noch kein Platz</option>
            {data.cars.map((c) => (
              <option key={c.id} value={c.id} disabled={c.free === 0 && c.id !== data.carId}>
                {c.name} {c.id === data.carId ? '' : `(${c.free} frei)`}
              </option>
            ))}
          </select>
        </Field>
      )}
    </>
  )
}
