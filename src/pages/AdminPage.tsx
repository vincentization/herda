// ADMIN (design: "Herda App v4 DE" → ADMIN). Orga-only management of the active trip.
import { useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { useMutation, useQuery } from 'convex/react'
import { ConvexError } from 'convex/values'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { SubpageLayout } from '../components/layouts'
import { Avatar, Button, ButtonRow, Checkbox, Chip, ErrorText, Grid2, Input, Sheet, Slip, SlipHead, Stack, TextField } from '../components/ui'
import { MODULE_LABELS, type ModuleKey } from '../lib/routes'
import { useSession, type ActiveTrip } from '../lib/session'

type Trip = NonNullable<ActiveTrip>

function errorText(e: unknown): string {
  return e instanceof ConvexError && typeof e.data === 'string' ? e.data : 'Das hat nicht geklappt. Versuch es nochmal.'
}

const MODULE_KEYS = Object.keys(MODULE_LABELS) as ModuleKey[]

export default function AdminPage() {
  const { trip } = useSession()
  const navigate = useNavigate()
  const newTrip = (
    <ButtonRow>
      <Button variant="primary" onClick={() => navigate('/admin/neu')}>
        Neue Reise starten
      </Button>
    </ButtonRow>
  )
  return (
    <SubpageLayout back="/extras" backLabel="Extras" eyebrow="Orga" title="Admin" sub={trip?.name}>
      <Stack>
        {!trip ? (
          newTrip
        ) : trip.role !== 'orga' ? (
          <>
            <Slip callout>
              <div style={{ font: 'var(--type-body-s)' }}>Nur das Orga-Team kann diese Reise verwalten.</div>
            </Slip>
            {newTrip}
          </>
        ) : (
          <OrgaAdmin trip={trip} />
        )}
      </Stack>
    </SubpageLayout>
  )
}

function OrgaAdmin({ trip }: { trip: Trip }) {
  const navigate = useNavigate()
  const setArchived = useMutation(api.admin.setArchived)
  const [error, setError] = useState<string | null>(null)
  const settingsKey = [trip.id, trip.name, trip.short, trip.startDate, trip.endDate, trip.joinCode, trip.splidUrl].join('|')

  async function toggleArchived() {
    setError(null)
    try {
      await setArchived({ tripId: trip.id, archived: !trip.archived })
    } catch (e) {
      setError(errorText(e))
    }
  }

  return (
    <>
      <TripSettings key={settingsKey} trip={trip} />
      <Modules trip={trip} />
      <Invitations trip={trip} />
      <OrgaTeam trip={trip} />
      <ButtonRow>
        <Button variant="primary" onClick={() => navigate('/admin/neu')}>
          Neue Reise starten
        </Button>
        <Button variant="ghost" onClick={() => void toggleArchived()}>
          {trip.archived ? 'Reise wiederherstellen' : 'Reise archivieren'}
        </Button>
      </ButtonRow>
      <ErrorText>{error}</ErrorText>
    </>
  )
}

/* ---------- Reise (settings, functional addition) ---------- */

function TripSettings({ trip }: { trip: Trip }) {
  const updateTrip = useMutation(api.admin.updateTrip)
  const [name, setName] = useState(trip.name)
  const [short, setShort] = useState(trip.short)
  const [startDate, setStartDate] = useState(trip.startDate)
  const [endDate, setEndDate] = useState(trip.endDate)
  const [joinCode, setJoinCode] = useState(trip.joinCode)
  const [splidUrl, setSplidUrl] = useState(trip.splidUrl ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ro = trip.archived
  const dirty =
    name !== trip.name ||
    short !== trip.short ||
    startDate !== trip.startDate ||
    endDate !== trip.endDate ||
    joinCode !== trip.joinCode ||
    splidUrl !== (trip.splidUrl ?? '')

  async function save(e: FormEvent) {
    e.preventDefault()
    if (endDate < startDate) {
      setError('Das Ende liegt vor dem Start.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await updateTrip({ tripId: trip.id, name, short, startDate, endDate, joinCode, splidUrl: splidUrl.trim() || undefined })
    } catch (err) {
      setError(errorText(err))
    }
    setBusy(false)
  }

  return (
    <Slip>
      <SlipHead title="Reise" meta={trip.archived ? 'Archiviert' : undefined} />
      <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 12 }}>
        <TextField label="Name" value={name} onChange={setName} readOnly={ro} />
        <TextField label="Kurzname" value={short} onChange={setShort} readOnly={ro} />
        <Grid2 gap={10}>
          <TextField label="Start" type="date" value={startDate} onChange={setStartDate} readOnly={ro} />
          <TextField label="Ende" type="date" value={endDate} onChange={setEndDate} readOnly={ro} />
        </Grid2>
        <TextField label="Einladungscode" value={joinCode} onChange={(v) => setJoinCode(v.toLowerCase())} readOnly={ro} />
        <TextField label="Splid-Link" type="url" value={splidUrl} onChange={setSplidUrl} placeholder="https://splid.app/…" readOnly={ro} />
        <ErrorText>{error}</ErrorText>
        {!ro && dirty && (
          <div>
            <Button type="submit" size="sm" variant="primary" disabled={busy}>
              Speichern
            </Button>
          </div>
        )}
      </form>
    </Slip>
  )
}

/* ---------- Module ---------- */

function Modules({ trip }: { trip: Trip }) {
  const setModule = useMutation(api.admin.setModule)
  const on = MODULE_KEYS.filter((k) => trip.modules[k]).length
  return (
    <Slip>
      <SlipHead title="Module" meta={`${on}/${MODULE_KEYS.length} an`} />
      <div style={{ font: 'var(--type-caption)', color: 'var(--ink-2)', marginTop: 4 }}>Was die Herde bei dieser Reise sieht.</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
        {MODULE_KEYS.map((k) => (
          <Checkbox
            key={k}
            plain
            label={MODULE_LABELS[k]}
            checked={trip.modules[k]}
            disabled={trip.archived}
            onChange={(checked) => void setModule({ tripId: trip.id, module: k, on: checked })}
          />
        ))}
      </div>
    </Slip>
  )
}

/* ---------- Einladungen ---------- */

function Invitations({ trip }: { trip: Trip }) {
  const list = useQuery(api.invitations.listForTrip, { tripId: trip.id })
  const invite = useMutation(api.invitations.invite)
  const remind = useMutation(api.invitations.remind)
  const remindMember = useMutation(api.invitations.remindMember)
  const [copied, setCopied] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reminded, setReminded] = useState<Set<string>>(() => new Set())

  const link = `${window.location.origin}/j/${trip.joinCode}`
  const shownLink = `${window.location.host}/j/${trip.joinCode}`

  async function copy() {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard not available: the link stays selectable in the field.
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const address = email.trim()
    const who = name.trim()
    if (!address || !who) return
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const r = await invite({ tripId: trip.id, name: who, email: address })
      const result = r.result
      switch (result) {
        case 'invited':
          setNotice(r.emailSent ? `Einladung an ${address} geschickt.` : `Einladung gespeichert, die E-Mail konnte aber nicht gesendet werden.`)
          break
        case 'added':
          setNotice(`${address} hat schon ein Konto und ist jetzt dabei.`)
          break
        case 'alreadyMember':
          setNotice(`${address} ist schon dabei.`)
          break
        default:
          throw new Error(result satisfies never)
      }
      setEmail('')
      setName('')
    } catch (err) {
      setError(errorText(err))
    }
    setBusy(false)
  }

  async function nudge(key: string, run: () => Promise<{ emailSent: boolean }>) {
    setError(null)
    try {
      const r = await run()
      if (!r.emailSent) setError('Die Erinnerung konnte nicht gesendet werden.')
      else setReminded((s) => new Set(s).add(key))
    } catch (err) {
      setError(errorText(err))
    }
  }

  const pending = list?.pending ?? []
  const maybe = list?.maybe ?? []
  const meta = [pending.length ? `${pending.length} offen` : null, maybe.length ? `${maybe.length} vielleicht` : null].filter(Boolean).join(' · ')

  return (
    <Slip>
      <SlipHead title="Einladungen" meta={meta || undefined} alert />
      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        <Input value={shownLink} onChange={() => {}} readOnly style={{ flex: 1 }} />
        <Button onClick={() => void copy()}>{copied ? 'Kopiert' : 'Kopieren'}</Button>
      </div>
      {!trip.archived && (
        <form onSubmit={submit} style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
          <Input value={name} onChange={setName} placeholder="Name" autoComplete="off" style={{ flex: '1 1 120px' }} />
          <Input type="email" value={email} onChange={setEmail} placeholder="E-Mail-Adresse" autoComplete="off" style={{ flex: '2 1 180px' }} />
          <Button type="submit" disabled={busy || !email.trim() || !name.trim()}>
            Einladen
          </Button>
        </form>
      )}
      {(notice || error) && (
        <div style={{ marginTop: 8 }}>
          {notice && <div style={{ font: 'var(--type-meta)', color: 'var(--ink-2)' }}>{notice}</div>}
          <ErrorText>{error}</ErrorText>
        </div>
      )}
      {pending.length + maybe.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 14 }}>
          {pending.map((p) => (
            <PersonRow key={p.id} person={p} name={p.name}>
              <RemindButton done={reminded.has(p.id)} disabled={trip.archived} onClick={() => void nudge(p.id, () => remind({ invitationId: p.id }))} />
            </PersonRow>
          ))}
          {maybe.map((p) => (
            <PersonRow key={p.id} person={p} name={p.name}>
              <RemindButton
                done={reminded.has(p.id)}
                disabled={trip.archived}
                onClick={() => void nudge(p.id, () => remindMember({ tripId: trip.id, userId: p.id }))}
              />
            </PersonRow>
          ))}
        </div>
      )}
    </Slip>
  )
}

function RemindButton({ done, disabled, onClick }: { done: boolean; disabled: boolean; onClick: () => void }) {
  return (
    <Button size="sm" variant="ghost" disabled={done || disabled} onClick={onClick}>
      {done ? 'Erinnert' : 'Erinnern'}
    </Button>
  )
}

function PersonRow({ person, name, children }: { person: Parameters<typeof Avatar>[0]['person']; name: string; children?: ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <Avatar person={person} size="sm" />
      <span style={{ flex: 1, minWidth: 0, font: 'var(--type-body-s)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
      {children}
    </div>
  )
}

/* ---------- Orga-Team ---------- */

function OrgaTeam({ trip }: { trip: Trip }) {
  const members = useQuery(api.admin.members, { tripId: trip.id })
  const setRole = useMutation(api.admin.setRole)
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const orgas = (members ?? []).filter((m) => m.role === 'orga')
  const others = (members ?? []).filter((m) => m.role !== 'orga' && m.status !== 'abgesagt')

  async function promote(userId: Id<'users'>) {
    setError(null)
    try {
      await setRole({ tripId: trip.id, userId, role: 'orga' })
    } catch (e) {
      setError(errorText(e))
    }
  }

  return (
    <Slip>
      <div className="hd-slip__title">Orga-Team</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
        {orgas.map((m) => (
          <PersonRow key={m.person.id} person={m.person} name={m.isSelf ? 'Du' : m.person.name}>
            <Chip tone="tint">Orga</Chip>
          </PersonRow>
        ))}
      </div>
      {!trip.archived && (
        <Button size="sm" style={{ marginTop: 14 }} onClick={() => setOpen(true)}>
          Zum Orga-Team hinzufügen
        </Button>
      )}
      {open && (
        <Sheet title="Zum Orga-Team hinzufügen" onClose={() => setOpen(false)}>
          <Slip style={{ padding: '4px 14px' }}>
            {others.length === 0 ? (
              <div style={{ font: 'var(--type-body-s)', color: 'var(--ink-2)', padding: '11px 0' }}>Alle aus der Herde sind schon im Orga-Team.</div>
            ) : (
              others.map((m) => (
                <div key={m.person.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 0', borderBottom: '1.5px solid var(--paper-sunk)' }}>
                  <Avatar person={m.person} size="sm" />
                  <span style={{ flex: 1, minWidth: 0, font: '500 14px var(--font-ui)' }}>{m.person.name}</span>
                  <Button size="sm" onClick={() => void promote(m.person.id)}>
                    Hinzufügen
                  </Button>
                </div>
              ))
            )}
          </Slip>
          <ErrorText>{error}</ErrorText>
        </Sheet>
      )}
    </Slip>
  )
}
