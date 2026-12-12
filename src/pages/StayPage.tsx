// UNTERKUNFT (design: Herda App v4 DE) + orga edit form (functional addition).
import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router'
import { useMutation, useQuery } from 'convex/react'
import { ConvexError } from 'convex/values'
import type { FunctionReturnType } from 'convex/server'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { TripModuleLayout } from '../components/layouts'
import { LinkText, ShortLink } from '../components/LinkText'
import { Button, ButtonRow, EditButton, ErrorText, Eyebrow, Field, Grid2, InfoRow, Loading, NumberField, Placeholder, SeatRow, Segmented, Slip, SlipHead, Stack, TextField } from '../components/ui'
import { useIsOrga, useSession, type ActiveTrip } from '../lib/session'
import { quoted, useUndoDelete } from '../lib/undo'

type StayData = FunctionReturnType<typeof api.stay.get>
type Linen = StayData['stay']['towels']

const LINEN_OPTIONS: Array<{ value: Linen; label: string }> = [
  { value: null, label: 'Unklar' },
  { value: 'provided', label: 'Vorhanden' },
  { value: 'bring', label: 'Mitbringen' },
]

const errorText = (err: unknown) => (err instanceof ConvexError ? String(err.data) : 'Das hat nicht geklappt.')

export default function StayPage() {
  const { trip } = useSession()
  if (!trip) return <Navigate to="/" replace />
  return <Stay trip={trip} />
}

function Stay({ trip }: { trip: NonNullable<ActiveTrip> }) {
  const raw = useQuery(api.stay.get, { tripId: trip.id })
  const { isHidden } = useUndoDelete()
  const data = raw && { ...raw, rooms: raw.rooms.filter((r) => !isHidden(r.id)) }
  const isOrga = useIsOrga()
  const [editing, setEditing] = useState(false)
  const canEdit = isOrga && !trip.archived

  return (
    <TripModuleLayout
      module="stay"
      title={data?.stay.name ?? 'Unterkunft'}
      sub={data?.stay.summary ? <LinkText text={data.stay.summary} /> : undefined}
      action={canEdit && !editing && data ? <EditButton glass label="Unterkunft bearbeiten" onClick={() => setEditing(true)} /> : undefined}
    >
      {data === undefined ? (
        <Loading />
      ) : editing && canEdit ? (
        <StayEdit tripId={trip.id} data={data} onDone={() => setEditing(false)} />
      ) : (
        <StayView data={data} readOnly={trip.archived} />
      )}
    </TripModuleLayout>
  )
}

/** Shown for a field nobody has filled in yet, so it's clear it's still open rather than missing. */
const OPEN = 'Noch offen'
const openStyle = { color: 'var(--ink-3)', fontWeight: 400 } as const

function StayView({ data, readOnly }: { data: StayData; readOnly: boolean }) {
  const takeBed = useMutation(api.stay.takeBed)
  const [error, setError] = useState('')
  const s = data.stay
  const info: Array<[string, string | null]> = [
    ['WLAN', s.wifiName],
    ['Passwort', s.wifiPassword],
    ['Schlüsselbox', s.keybox],
    ['Gastgeber', s.host],
  ]
  const myRoom = data.rooms.find((r) => r.id === data.myRoomId)
  const linen: Array<[string, Linen]> = [
    ['Handtücher', s.towels],
    ['Bettwäsche', s.bedding],
  ]

  const take = async (roomId: Id<'rooms'>) => {
    setError('')
    try {
      await takeBed({ roomId })
    } catch (err) {
      setError(errorText(err))
    }
  }

  return (
    <Stack>
      <Slip style={{ padding: 10 }}>
        {s.address ? (
          <MapPreview address={s.address} />
        ) : (
          <Placeholder style={{ height: 150 }}>Adresse noch offen</Placeholder>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '10px 4px 4px', font: 'var(--type-body-s)' }}>
          <InfoRow label="Adresse">{s.address ? <span style={{ overflowWrap: 'anywhere' }}><LinkText text={s.address} /></span> : <span style={openStyle}>{OPEN}</span>}</InfoRow>
          <InfoRow label="Link">{s.link ? <ShortLink url={s.link} /> : <span style={openStyle}>{OPEN}</span>}</InfoRow>
        </div>
      </Slip>
      <Grid2>
        {(
          [
            ['Check-in', s.checkIn],
            ['Check-out', s.checkOut],
          ] as const
        ).map(([label, value]) => (
          <Slip key={label} style={{ padding: 14 }}>
            <Eyebrow>{label}</Eyebrow>
            <div style={{ font: 'var(--type-display-s)', marginTop: 6, color: value ? undefined : 'var(--ink-3)' }}>{value ?? OPEN}</div>
          </Slip>
        ))}
      </Grid2>
      <Grid2>
        {linen.map(([label, value]) => (
          <Slip key={label} style={{ padding: 14 }}>
            <Eyebrow alert={value === 'bring'}>{label}</Eyebrow>
            <div style={{ font: 'var(--type-display-s)', marginTop: 6, color: value === 'bring' ? 'var(--terracotta-ink)' : value ? undefined : 'var(--ink-3)' }}>
              {value === 'bring' ? 'Selber mitbringen' : value === 'provided' ? 'Vorhanden' : 'Unklar'}
            </div>
          </Slip>
        ))}
      </Grid2>
      <Slip>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, font: 'var(--type-body-s)' }}>
          {info.map(([label, value]) => (
            <InfoRow key={label} label={label}>
              {value ? <span style={{ overflowWrap: 'anywhere' }}><LinkText text={value} /></span> : <span style={openStyle}>{OPEN}</span>}
            </InfoRow>
          ))}
        </div>
      </Slip>
      <Slip tape="sage">
        <SlipHead
          title="Zimmer"
          meta={data.rooms.length === 0 ? undefined : myRoom ? `Du schläfst im ${myRoom.name}` : 'Du hast noch keins gewählt'}
          alert={data.rooms.length > 0 && !myRoom}
        />
        {data.rooms.length === 0 ? (
          <div style={{ font: 'var(--type-body-s)', color: 'var(--ink-3)', marginTop: 8 }}>Zimmer noch offen</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 12 }}>
            {data.rooms.map((r) => {
              const seats = [...r.occupants, ...Array.from({ length: Math.max(0, r.capacity - r.occupants.length) }, () => null)]
              const canTake = !readOnly && r.id !== data.myRoomId
              return (
                <div key={r.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <div>
                    <div style={{ font: '500 14px var(--font-ui)' }}>{r.name}</div>
                    {r.beds && <div style={{ font: 'var(--type-caption)', color: 'var(--ink-3)' }}>{r.beds}</div>}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <SeatRow size="lg" seats={seats} onSeatClick={canTake ? () => void take(r.id) : undefined} />
                  </div>
                </div>
              )
            })}
          </div>
        )}
        <ErrorText>{error}</ErrorText>
      </Slip>
      <Slip>
        <div className="hd-slip__title">Hausregeln</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 10, font: 'var(--type-body-s)', color: s.houseRules.length ? 'var(--ink-2)' : 'var(--ink-3)' }}>
          {s.houseRules.length === 0 ? (
            <span>Noch keine</span>
          ) : (
            s.houseRules.map((rule, i) => (
              <span key={i} style={{ overflowWrap: 'anywhere' }}>
                <LinkText text={rule} />
              </span>
            ))
          )}
        </div>
      </Slip>
    </Stack>
  )
}

/**
 * Map of the area around the address (Google Maps embed, needs no key). It can't be dragged or zoomed in
 * place, so swiping the page still works; a tap opens the address in the maps app.
 */
function MapPreview({ address }: { address: string }) {
  const q = encodeURIComponent(address)
  return (
    <a
      href={`https://www.google.com/maps/search/?api=1&query=${q}`}
      target="_blank"
      rel="noreferrer"
      aria-label={`${address} in Karten öffnen`}
      style={{ position: 'relative', display: 'block', height: 160, borderRadius: 10, overflow: 'hidden', border: 'var(--border)', background: 'var(--paper-sunk)' }}
    >
      <iframe
        title={`Karte: ${address}`}
        src={`https://maps.google.com/maps?q=${q}&z=14&output=embed`}
        loading="lazy"
        tabIndex={-1}
        referrerPolicy="no-referrer-when-downgrade"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0, pointerEvents: 'none' }}
      />
      <span className="hd-btn hd-btn--sm" style={{ position: 'absolute', right: 8, bottom: 8 }}>
        In Karten öffnen →
      </span>
    </a>
  )
}

/* ---------- Orga: edit (functional addition) ---------- */

function StayEdit({ tripId, data, onDone }: { tripId: Id<'trips'>; data: StayData; onDone: () => void }) {
  const update = useMutation(api.stay.update)
  const s = data.stay
  const [f, setF] = useState({
    name: s.name ?? '',
    summary: s.summary ?? '',
    address: s.address ?? '',
    link: s.link ?? '',
    checkIn: s.checkIn ?? '',
    checkOut: s.checkOut ?? '',
    wifiName: s.wifiName ?? '',
    wifiPassword: s.wifiPassword ?? '',
    keybox: s.keybox ?? '',
    host: s.host ?? '',
  })
  const [rules, setRules] = useState(s.houseRules.join('\n'))
  const [towels, setTowels] = useState<Linen>(s.towels)
  const [bedding, setBedding] = useState<Linen>(s.bedding)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (k: keyof typeof f) => (value: string) => setF((prev) => ({ ...prev, [k]: value }))

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      await update({ tripId, ...f, towels, bedding, houseRules: rules.split('\n').map((r) => r.trim()).filter(Boolean) })
      onDone()
    } catch (err) {
      setError(errorText(err))
      setSaving(false)
    }
  }

  return (
    <Stack>
      <Slip>
        <form onSubmit={(e) => void submit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="hd-slip__title">Unterkunft</div>
          <TextField label="Name" value={f.name} onChange={set('name')} placeholder="Chalet Bergsonne" />
          <TextField label="Kurzbeschreibung" value={f.summary} onChange={set('summary')} placeholder="6 Zimmer · 16 Schlafplätze · Whirlpool" />
          <TextField label="Adresse" value={f.address} onChange={set('address')} placeholder="Voa Principala 41, 7078 Lenzerheide" />
          <TextField label="Link zur Unterkunft" value={f.link} onChange={set('link')} placeholder="airbnb.ch/rooms/…" />
          <Grid2>
            <TextField label="Check-in" value={f.checkIn} onChange={set('checkIn')} placeholder="Sa 16:00" />
            <TextField label="Check-out" value={f.checkOut} onChange={set('checkOut')} placeholder="Sa 10:00" />
          </Grid2>
          <LinenField label="Handtücher" value={towels} onChange={setTowels} />
          <LinenField label="Bettwäsche" value={bedding} onChange={setBedding} />
          <TextField label="WLAN" value={f.wifiName} onChange={set('wifiName')} />
          <TextField label="Passwort" value={f.wifiPassword} onChange={set('wifiPassword')} />
          <TextField label="Schlüsselbox" value={f.keybox} onChange={set('keybox')} />
          <TextField label="Gastgeber" value={f.host} onChange={set('host')} />
          <Field label="Hausregeln (eine pro Zeile)">
            <textarea className="hd-input" rows={4} value={rules} onChange={(e) => setRules(e.target.value)} style={{ width: '100%', resize: 'vertical', font: 'var(--type-body-s)' }} />
          </Field>
          <ErrorText>{error}</ErrorText>
          <ButtonRow>
            <Button variant="primary" type="submit" disabled={saving}>
              Speichern
            </Button>
            <Button variant="ghost" onClick={onDone}>
              Fertig
            </Button>
          </ButtonRow>
        </form>
      </Slip>
      <RoomsEdit tripId={tripId} rooms={data.rooms} />
    </Stack>
  )
}

function LinenField({ label, value, onChange }: { label: string; value: Linen; onChange: (v: Linen) => void }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
      <span style={{ font: '600 12px var(--font-ui)', color: 'var(--ink-2)' }}>{label}</span>
      <Segmented label={label} options={LINEN_OPTIONS} value={value} onChange={onChange} />
    </div>
  )
}

function RoomsEdit({ tripId, rooms }: { tripId: Id<'trips'>; rooms: StayData['rooms'] }) {
  const addRoom = useMutation(api.stay.addRoom)
  const removeRoom = useMutation(api.stay.removeRoom)
  const [name, setName] = useState('')
  const [beds, setBeds] = useState('')
  const [capacity, setCapacity] = useState('2')
  const [error, setError] = useState('')
  const { remove: undoable } = useUndoDelete()

  const add = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    try {
      await addRoom({ tripId, name, beds, capacity: Number(capacity) })
      setName('')
      setBeds('')
      setCapacity('2')
    } catch (err) {
      setError(errorText(err))
    }
  }

  const remove = (room: StayData['rooms'][number]) =>
    undoable({ message: `Zimmer ${quoted(room.name)} gelöscht`, hide: room.id, commit: () => removeRoom({ roomId: room.id }) })

  return (
    <Slip tape="sage">
      <SlipHead title="Zimmer" meta={rooms.length > 0 ? `${rooms.length} Zimmer` : undefined} />
      {rooms.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 12 }}>
          {rooms.map((r) => (
            <div key={r.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ font: '500 14px var(--font-ui)' }}>{r.name}</div>
                <div style={{ font: 'var(--type-caption)', color: 'var(--ink-3)' }}>
                  {[r.beds, `${r.capacity} ${r.capacity === 1 ? 'Platz' : 'Plätze'}`].filter(Boolean).join(' · ')}
                </div>
              </div>
              <Button variant="ghost" size="sm" onClick={() => remove(r)}>
                Entfernen
              </Button>
            </div>
          ))}
        </div>
      )}
      <form onSubmit={(e) => void add(e)} style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 14, paddingTop: 12, borderTop: '1.5px dashed var(--paper-sunk)' }}>
        <TextField label="Zimmername" value={name} onChange={setName} placeholder="Gipfel" />
        <TextField label="Betten" value={beds} onChange={setBeds} placeholder="Doppelbett + Etagenbett" />
        <NumberField label="Schlafplätze" value={capacity} onChange={setCapacity} min={1} max={20} />
        <ErrorText>{error}</ErrorText>
        <Button type="submit" size="sm" style={{ alignSelf: 'flex-start' }}>
          Zimmer hinzufügen
        </Button>
      </form>
    </Slip>
  )
}
