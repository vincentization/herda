// CREW "Die Herde" (design: "Herda App v4 DE" → CREW).
import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router'
import { useMutation, useQuery } from 'convex/react'
import { ConvexError } from 'convex/values'
import { api } from '../../convex/_generated/api'
import type { FunctionReturnType } from 'convex/server'
import type { Id } from '../../convex/_generated/dataModel'
import { TripModuleLayout } from '../components/layouts'
import { Avatar, Button, ButtonRow, Chip, ErrorText, Eyebrow, Field, Loading, Segmented, Sheet, Slip, Stack, TextField, type Color, type DogLook } from '../components/ui'
import { DOG_LOOKS } from '../lib/dogHeads'
import { useIsOrga, useSession, type ActiveTrip } from '../lib/session'

type Companion = 'kind' | 'hund'
type OpenName = { id: Id<'users'>; name: string; color: Color; companion?: Companion | null; dogLook?: DogLook | null }
type Member = FunctionReturnType<typeof api.crew.list>['members'][number]

const COMPANION_LABEL: Record<Companion, string> = { kind: 'Kind', hund: 'Hund' }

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
  const [open, setOpen] = useState<Member | null>(null)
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

  const guests = crew ? crew.members.filter((m) => m.status === 'gast') : []
  // Names nobody has picked yet: anyone may edit them. Everyone else: only the Orga (status, Mail, entfernen).
  const canOpen = (m: Member) => !trip.archived && (!!m.placeholder || (isOrga && !m.isSelf))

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
          <MemberList members={crew.members.filter((m) => m.status !== 'gast')} canOpen={canOpen} onOpen={setOpen} />
          {guests.length > 0 && (
            <div>
              <Eyebrow style={{ padding: '0 4px 8px' }}>Gäste · {guests.length}</Eyebrow>
              <MemberList members={guests} canOpen={canOpen} onOpen={setOpen} />
              <div style={{ font: 'var(--type-caption)', color: 'var(--ink-3)', padding: '8px 4px 0', textWrap: 'pretty' }}>
                Über den Link dazugekommen, aber nicht auf der Liste der Orga. Zählen bei Küchendienst, Brötchen und Plätzen erst mit, wenn die Orga sie aufnimmt.
              </div>
            </div>
          )}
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
      {open && <PersonSheet tripId={trip.id} member={open} isOrga={isOrga} onClose={() => setOpen(null)} onDone={(msg) => { setOpen(null); setNotice(msg) }} />}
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

/** Rows of die Herde (or of the Gäste): avatar, name, what they are, Orga / Gast. */
function MemberList({ members, canOpen, onOpen }: { members: Member[]; canOpen: (m: Member) => boolean; onOpen: (m: Member) => void }) {
  return (
    <div className="hd-slip" style={{ padding: '6px 14px' }}>
      {members.map((m) => {
        // Only two things per person: registered or not, and who is Orga. Kinder and Hunde show what they are instead.
        const registered = !m.placeholder
        const status = m.companion ? COMPANION_LABEL[m.companion] : registered ? 'Registriert' : 'Noch nicht registriert'
        const content = (
          <>
            <Avatar person={m.person} size="lg" />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ font: '500 14px var(--font-ui)' }}>{m.isSelf ? `${m.person.name} (du)` : m.person.name}</div>
              <div style={{ font: 'var(--type-caption)', color: registered || m.companion ? 'var(--ink-3)' : 'var(--terracotta-deep)' }}>{status}</div>
            </div>
            {m.tag === 'Orga' && <Chip tone="quiet">Orga</Chip>}
            {m.status === 'gast' && <Chip tone="tint">Gast</Chip>}
          </>
        )
        if (!canOpen(m)) {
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
            onClick={() => onOpen(m)}
            style={{ ...rowStyle, width: '100%', background: 'none', border: 'none', borderBottom: rowStyle.borderBottom, textAlign: 'left', cursor: 'pointer', color: 'inherit' }}
          >
            {content}
          </button>
        )
      })}
    </div>
  )
}

/**
 * A person of die Herde. Names nobody has picked yet: rename (and a Hund's head). Registered people
 * (Orga only): their Mail, and Gäste can be taken in as Teilnehmer. The Orga can remove anyone but themselves;
 * other members only names nobody has picked yet.
 */
function PersonSheet({ tripId, member, isOrga, onClose, onDone }: { tripId: Id<'trips'>; member: Member; isOrga: boolean; onClose: () => void; onDone: (notice: string) => void }) {
  const rename = useMutation(api.standIns.rename)
  const removePlaceholder = useMutation(api.standIns.remove)
  const removeMember = useMutation(api.crew.removeMember)
  const makeParticipant = useMutation(api.standIns.makeParticipant)
  const person: OpenName = { id: member.person.id, name: member.placeholder?.name ?? member.person.name, color: member.person.color, companion: member.companion, dogLook: member.person.dogLook }
  const [name, setName] = useState(person.name)
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const guest = member.status === 'gast'

  async function run(action: () => Promise<null>, notice: string | null) {
    setBusy(true)
    setError(null)
    try {
      await action()
      if (notice) onDone(notice)
      else onClose()
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }

  function save(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    void run(() => rename({ tripId, userId: person.id, name: name.trim() }), null)
  }

  const remove = () =>
    run(
      () => (isOrga ? removeMember({ tripId, userId: person.id }) : removePlaceholder({ tripId, userId: person.id })),
      `${person.name} ist nicht mehr in der Herde.`,
    )

  const caption = member.placeholder
    ? person.companion
      ? `${COMPANION_LABEL[person.companion]} · fährt mit, macht keinen Küchendienst.`
      : 'Noch nicht angemeldet. Wer sich über den Link anmeldet und diesen Namen wählt, übernimmt Zimmer, Platz und Dienste.'
    : guest
      ? `${person.name} ist über den Link als Gast dazugekommen und zählt bei Küchendienst, Brötchen und Plätzen noch nicht mit.`
      : member.role === 'orga'
        ? 'Registriert · im Orga-Team.'
        : 'Registriert.'

  return (
    <Sheet title={person.name} onClose={onClose}>
      <form onSubmit={save}>
        <Slip style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {member.placeholder && <TextField label="Name" value={name} onChange={setName} autoComplete="off" />}
          <div style={{ font: 'var(--type-caption)', color: 'var(--ink-3)', textWrap: 'pretty' }}>{caption}</div>
          {member.email && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ font: '600 12px var(--font-ui)', color: 'var(--ink-2)' }}>E-Mail</span>
              <a href={`mailto:${member.email}`} style={{ font: 'var(--type-body-s)', color: 'var(--ink)', overflowWrap: 'anywhere' }}>
                {member.email}
              </a>
            </div>
          )}
          {member.placeholder && (
            <ButtonRow>
              <Button type="submit" variant="primary" disabled={busy || !name.trim() || name.trim() === person.name}>
                Namen speichern
              </Button>
            </ButtonRow>
          )}
          {guest && isOrga && (
            <ButtonRow>
              <Button
                variant="primary"
                disabled={busy}
                onClick={() => void run(() => makeParticipant({ tripId, userId: person.id }), `${person.name} ist jetzt Teilnehmer und zählt bei der Planung mit.`)}
              >
                Als Teilnehmer aufnehmen
              </Button>
            </ButtonRow>
          )}
          {member.placeholder && person.companion === 'hund' && <DogLookPicker tripId={tripId} person={person} onError={setError} />}
          <ErrorText>{error}</ErrorText>
          <ButtonRow>
            {confirmDelete ? (
              <Button disabled={busy} onClick={() => void remove()}>
                Wirklich entfernen
              </Button>
            ) : (
              <Button variant="ghost" disabled={busy} onClick={() => setConfirmDelete(true)}>
                Aus der Herde entfernen
              </Button>
            )}
          </ButtonRow>
          {confirmDelete && !member.placeholder && (
            <div style={{ font: 'var(--type-caption)', color: 'var(--ink-3)', textWrap: 'pretty' }}>
              Platz im Auto, Bett, Dienste und Mitbringsel werden frei. Fährt {person.name} ein Auto, bleibt es mit „Fahrer gesucht“. Das Konto bleibt bestehen.
            </div>
          )}
        </Slip>
      </form>
    </Sheet>
  )
}

/** Hunde: pick one of the dog heads as avatar. Saves right away. */
function DogLookPicker({ tripId, person, onError }: { tripId: Id<'trips'>; person: OpenName; onError: (e: string | null) => void }) {
  const setDogLook = useMutation(api.standIns.setDogLook)
  const [look, setLook] = useState<DogLook>(person.dogLook ?? 'labrador')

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
      <div role="radiogroup" aria-label="Hundekopf" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, justifyItems: 'center' }}>
        {DOG_LOOKS.map((d) => {
          const selected = d.value === look
          return (
            <button
              key={d.value}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={d.label}
              onClick={() => void pick(d.value)}
              style={{
                padding: 3,
                borderRadius: '50%',
                border: 'none',
                background: 'none',
                boxShadow: selected ? '0 0 0 2px var(--ink)' : 'none',
                cursor: 'pointer',
                lineHeight: 0,
              }}
            >
              <Avatar person={{ initials: '', color: person.color, companion: 'hund', dogLook: d.value }} size="lg" style={{ width: 52, height: 52 }} />
            </button>
          )
        })}
      </div>
    </div>
  )
}
