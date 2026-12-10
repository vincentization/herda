// CREW "Die Herde" (design: "Herda App v4 DE" → CREW).
import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router'
import { useMutation, useQuery } from 'convex/react'
import { ConvexError } from 'convex/values'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { TripModuleLayout } from '../components/layouts'
import { Avatar, Button, ButtonRow, Chip, ErrorText, Field, Loading, Sheet, Slip, Stack, TextField } from '../components/ui'
import { useSession, type ActiveTrip } from '../lib/session'

type Invited = { id: Id<'invitations'>; email: string; name: string }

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
  const [inviting, setInviting] = useState(false)
  const [editing, setEditing] = useState<Invited | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/j/${trip.joinCode}`)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard not available (e.g. insecure context): nothing to do.
    }
  }

  const sub = crew
    ? [`${crew.dabei} dabei`, `${crew.vielleicht} vielleicht`].join(' · ')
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
              if (m.invitation) parts.push('Eingeladen, noch nicht angemeldet')
              if (trip.modules.rides) parts.push(m.car ?? (m.takesTrain ? 'Reist individuell an' : 'Braucht einen Platz'))
              if (trip.modules.stay) parts.push(m.room ?? 'Noch kein Bett')
              const tag = m.tag ?? (m.invitation ? 'Eingeladen' : m.status === 'vielleicht' ? 'Vielleicht' : null)
              const inv = m.invitation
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
              if (!inv || trip.archived) {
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
                  onClick={() => setEditing(inv)}
                  style={{ ...rowStyle, width: '100%', background: 'none', border: 'none', borderBottom: rowStyle.borderBottom, textAlign: 'left', cursor: 'pointer', color: 'inherit' }}
                >
                  {content}
                </button>
              )
            })}
          </div>
          {notice && <div style={{ font: 'var(--type-meta)', color: 'var(--ink-2)' }}>{notice}</div>}
          <ButtonRow>
            {!trip.archived && (
              <Button variant="primary" onClick={() => { setNotice(null); setInviting(true) }}>
                Jemanden einladen
              </Button>
            )}
            <Button onClick={() => void copyLink()}>{copied ? 'Kopiert' : 'Link kopieren'}</Button>
          </ButtonRow>
        </Stack>
      )}
      {inviting && <InviteSheet tripId={trip.id} onClose={() => setInviting(false)} onDone={(msg) => { setInviting(false); setNotice(msg) }} />}
      {editing && <EditInviteSheet invited={editing} modules={trip.modules} onClose={() => setEditing(null)} />}
    </TripModuleLayout>
  )
}

const rowStyle = { display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderBottom: '1.5px solid var(--paper-sunk)' } as const

function InviteSheet({ tripId, onClose, onDone }: { tripId: Id<'trips'>; onClose: () => void; onDone: (notice: string) => void }) {
  const invite = useMutation(api.invitations.invite)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ready = name.trim() !== '' && email.trim() !== ''

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!ready) return
    setBusy(true)
    setError(null)
    try {
      const r = await invite({ tripId, name: name.trim(), email: email.trim() })
      const n = name.trim()
      const result = r.result
      switch (result) {
        case 'invited':
          onDone(r.emailSent ? `${n} ist eingeladen. Die E-Mail ist unterwegs.` : `${n} ist eingeladen, die E-Mail konnte aber nicht gesendet werden.`)
          break
        case 'added':
          onDone(`${n} hat schon ein Konto und ist jetzt dabei.`)
          break
        case 'alreadyMember':
          onDone(`${n} ist schon dabei.`)
          break
        default:
          throw new Error(result satisfies never)
      }
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }

  return (
    <Sheet title="Jemanden einladen" onClose={onClose}>
      <form onSubmit={submit}>
        <Slip style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <TextField label="Name" value={name} onChange={setName} placeholder="Vorname" autoComplete="off" />
          <TextField label="E-Mail" type="email" value={email} onChange={setEmail} placeholder="name@beispiel.de" autoComplete="off" />
          <div style={{ font: 'var(--type-caption)', color: 'var(--ink-3)' }}>
            Die Person bekommt eine E-Mail mit dem Link zur Reise und steht bis dahin schon in der Herde.
          </div>
          <ErrorText>{error}</ErrorText>
          <ButtonRow>
            <Button type="submit" variant="primary" disabled={busy || !ready}>
              Einladen
            </Button>
          </ButtonRow>
        </Slip>
      </form>
    </Sheet>
  )
}

function EditInviteSheet({ invited, modules, onClose }: { invited: Invited; modules: { rides: boolean; stay: boolean }; onClose: () => void }) {
  const rename = useMutation(api.invitations.rename)
  const cancel = useMutation(api.invitations.cancel)
  const [name, setName] = useState(invited.name)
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
    void run(() => rename({ invitationId: invited.id, name: name.trim() }))
  }

  return (
    <Sheet title="Einladung" onClose={onClose}>
      <form onSubmit={save}>
        <Slip style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <TextField label="Name" value={name} onChange={setName} autoComplete="off" />
          <div style={{ font: 'var(--type-caption)', color: 'var(--ink-3)' }}>
            Eingeladen als {invited.email}. Noch nicht angemeldet.
          </div>
          <ButtonRow>
            <Button type="submit" variant="primary" disabled={busy || !name.trim() || name.trim() === invited.name}>
              Namen speichern
            </Button>
          </ButtonRow>
          <Placement invitationId={invited.id} modules={modules} onError={setError} />
          <ErrorText>{error}</ErrorText>
          <ButtonRow>
            {confirmDelete ? (
              <Button disabled={busy} onClick={() => void run(() => cancel({ invitationId: invited.id }))}>
                Wirklich löschen
              </Button>
            ) : (
              <Button variant="ghost" disabled={busy} onClick={() => setConfirmDelete(true)}>
                Einladung löschen
              </Button>
            )}
          </ButtonRow>
        </Slip>
      </form>
    </Sheet>
  )
}

function Placement({ invitationId, modules, onError }: { invitationId: Id<'invitations'>; modules: { rides: boolean; stay: boolean }; onError: (e: string | null) => void }) {
  const data = useQuery(api.invitations.placement, { invitationId })
  const setRoom = useMutation(api.invitations.setRoom)
  const setCar = useMutation(api.invitations.setCar)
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
            onChange={(e) => void run(() => setRoom({ invitationId, roomId: (e.target.value || null) as Id<'rooms'> | null }))}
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
            onChange={(e) => void run(() => setCar({ invitationId, carId: (e.target.value || null) as Id<'cars'> | null }))}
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
