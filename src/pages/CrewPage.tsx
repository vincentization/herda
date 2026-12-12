// CREW "Die Herde" (design: "Herda App v4 DE" → CREW).
import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router'
import { useMutation, useQuery } from 'convex/react'
import { ConvexError } from 'convex/values'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { TripModuleLayout } from '../components/layouts'
import { Avatar, Button, ButtonRow, Chip, ErrorText, Field, Loading, Segmented, Sheet, Slip, Stack, TextField, type Color, type DogLook } from '../components/ui'
import { useIsOrga, useSession, type ActiveTrip } from '../lib/session'

type Companion = 'kind' | 'hund'
type OpenName = { id: Id<'users'>; name: string; color: Color; companion?: Companion | null; dogLook?: DogLook | null }

const COMPANION_LABEL: Record<Companion, string> = { kind: 'Kind', hund: 'Hund' }

const DOG_LOOKS: Array<{ value: DogLook; label: string }> = [
  { value: 'schlapp', label: 'Schlappohren' },
  { value: 'spitz', label: 'Spitzohren' },
  { value: 'knick', label: 'Knickohren' },
  { value: 'wuschel', label: 'Wuschel' },
  { value: 'mops', label: 'Mops' },
]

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

  const sub = crew
    ? [
        `${crew.dabei} dabei`,
        `${crew.vielleicht} vielleicht`,
        crew.gaeste ? `${crew.gaeste} ${crew.gaeste === 1 ? 'Gast' : 'Gäste'}` : null,
        crew.kinder ? `${crew.kinder} ${crew.kinder === 1 ? 'Kind' : 'Kinder'}` : null,
        crew.hunde ? `${crew.hunde} ${crew.hunde === 1 ? 'Hund' : 'Hunde'}` : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : undefined

  return (
    <TripModuleLayout
      module="crew"
      title="Die Herde"
      sub={sub}
      action={
        <Button size="sm" onClick={() => void shareLink()}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 3v12" />
            <path d="m7 8 5-5 5 5" />
            <path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
          </svg>
          {copied ? 'Kopiert' : 'Link teilen'}
        </Button>
      }
    >
      {crew === undefined ? (
        <Loading />
      ) : (
        <Stack>
          <div className="hd-slip" style={{ padding: '6px 14px' }}>
            {crew.members.map((m) => {
              // Only two things per person: registered or not, and who is Orga.
              // Kinder and Hunde show what they are instead.
              const registered = !m.placeholder
              const status = m.companion ? COMPANION_LABEL[m.companion] : registered ? 'Registriert' : 'Noch nicht registriert'
              const openName = m.placeholder ? { id: m.person.id, name: m.placeholder.name, color: m.person.color, companion: m.companion, dogLook: m.person.dogLook } : null
              const guestOf = m.status === 'gast' && isOrga && !m.isSelf ? { id: m.person.id, name: m.person.name, color: m.person.color } : null
              const content = (
                <>
                  <Avatar person={m.person} size="lg" />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ font: '500 14px var(--font-ui)' }}>{m.isSelf ? `${m.person.name} (du)` : m.person.name}</div>
                    <div style={{ font: 'var(--type-caption)', color: registered || m.companion ? 'var(--ink-3)' : 'var(--terracotta-deep)' }}>{status}</div>
                  </div>
                  {m.tag === 'Orga' && <Chip tone="quiet">Orga</Chip>}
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
          {!trip.archived && (
            <ButtonRow>
              <Button variant="primary" onClick={() => { setNotice(null); setAdding(true) }}>
                Mitreisende hinzufügen
              </Button>
            </ButtonRow>
          )}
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
  const [kind, setKind] = useState<'mensch' | Companion>('mensch')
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
      const n = await add({ tripId, names, companion: kind === 'mensch' ? undefined : kind })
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
          <Segmented
            label="Wen hinzufügen"
            options={[
              { value: 'mensch', label: 'Mitreisende' },
              { value: 'kind', label: 'Kinder' },
              { value: 'hund', label: 'Hunde' },
            ]}
            value={kind}
            onChange={setKind}
          />
          <Field label="Namen">
            <textarea
              className="hd-input"
              rows={5}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={kind === 'hund' ? 'Bello\nLuna' : kind === 'kind' ? 'Mia\nLeo' : 'Anna\nBen\nCarla'}
              autoComplete="off"
              style={{ width: '100%', resize: 'vertical', font: 'var(--type-body-s)' }}
            />
          </Field>
          <div style={{ font: 'var(--type-caption)', color: 'var(--ink-3)' }}>
            {kind === 'mensch'
              ? 'Ein Name pro Zeile. Du kannst sie sofort für Autos, Zimmer und Dienste einplanen. Sobald sich jemand über den Link anmeldet, wählt er seinen Namen aus und übernimmt alles.'
              : `Ein Name pro Zeile. ${kind === 'hund' ? 'Hunde' : 'Kinder'} bekommen einen Platz im Auto, machen keinen Küchendienst und tauchen bei „Wer bist du?“ nicht auf.`}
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
            {person.companion
              ? `${COMPANION_LABEL[person.companion]} · fährt mit, macht keinen Küchendienst.`
              : 'Noch nicht angemeldet. Wer sich über den Link anmeldet und diesen Namen wählt, übernimmt Zimmer, Platz und Dienste.'}
          </div>
          <ButtonRow>
            <Button type="submit" variant="primary" disabled={busy || !name.trim() || name.trim() === person.name}>
              Namen speichern
            </Button>
          </ButtonRow>
          {person.companion === 'hund' && <DogLookPicker tripId={tripId} person={person} onError={setError} />}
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

/** Hunde: pick one of the dog heads as avatar. Saves right away. */
function DogLookPicker({ tripId, person, onError }: { tripId: Id<'trips'>; person: OpenName; onError: (e: string | null) => void }) {
  const setDogLook = useMutation(api.standIns.setDogLook)
  const [look, setLook] = useState<DogLook>(person.dogLook ?? 'schlapp')

  async function pick(value: DogLook) {
    const before = look
    setLook(value)
    onError(null)
    try {
      await setDogLook({ tripId, userId: person.id, look: value })
    } catch (err) {
      setLook(before)
      onError(errorText(err))
    }
  }

  return (
    // Not <Field>: its <label> would pass taps between the buttons on to the first one.
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <span style={{ font: '600 12px var(--font-ui)', color: 'var(--ink-2)' }}>Avatar</span>
      <div role="radiogroup" aria-label="Hundekopf" style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 6 }}>
        {DOG_LOOKS.map((d) => {
          const selected = d.value === look
          return (
            <button
              key={d.value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => void pick(d.value)}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 5,
                padding: '8px 2px 6px',
                borderRadius: 12,
                border: selected ? '1.5px solid var(--ink)' : '1.5px solid transparent',
                background: selected ? 'var(--paper-raised)' : 'none',
                cursor: 'pointer',
                color: 'inherit',
                minWidth: 0,
              }}
            >
              <Avatar person={{ initials: '', color: person.color, companion: 'hund', dogLook: d.value }} size="lg" style={{ width: 44, height: 44 }} />
              <span style={{ font: '500 10.5px/1.2 var(--font-ui)', color: selected ? 'var(--ink)' : 'var(--ink-3)', textAlign: 'center', overflowWrap: 'anywhere' }}>{d.label}</span>
            </button>
          )
        })}
      </div>
    </div>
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
