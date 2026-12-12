// FAHRTEN · Wer fährt (design: Herda App v4 DE).
import { useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { Navigate } from 'react-router'
import { useMutation, useQuery } from 'convex/react'
import { ConvexError } from 'convex/values'
import type { FunctionReturnType } from 'convex/server'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { TripModuleLayout } from '../components/layouts'
import { Avatar, Button, ButtonRow, Chip, EditButton, ErrorText, Eyebrow, Field, Input, Loading, NumberField, Sheet, Slip, SlipHead, Stack, TextField, type Person } from '../components/ui'
import { useSession, type ActiveTrip, type Me } from '../lib/session'
import { quoted, useUndoDelete } from '../lib/undo'
import { dayMonth } from '../lib/dates'
import { DraggablePerson, PersonDragProvider } from '../components/PersonDrag'
import { useDropZone, zoneOf, type DropTarget } from '../lib/personDrag'

/** "Mayas Auto", "Jonas’ Auto" */
function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name
}

function carNameFor(name: string): string {
  return /[sxzß]$/i.test(name) ? `${name}’ Auto` : `${name}s Auto`
}

type RidesData = NonNullable<FunctionReturnType<typeof api.rides.list>>
type Car = RidesData['cars'][number]

type Storage = NonNullable<Car['storage']>
/** Stauraum slider steps, little → lots. */
const STORAGE: Array<{ value: Storage; label: string }> = [
  { value: 'help', label: 'Help' },
  { value: 'geht', label: 'Geht' },
  { value: 'genug', label: 'Genug' },
]
const storageLabel = (s: Storage) => STORAGE.find((x) => x.value === s)?.label ?? s

/** "5 Sitze · Stauraum: Geht" */
function carFacts(car: Pick<Car, 'seats' | 'storage'>): string {
  const parts = [`${car.seats} Sitze`]
  if (car.storage !== null) parts.push(`Stauraum: ${storageLabel(car.storage)}`)
  return parts.join(' · ')
}

/** One leg of the trip: "Sa 19. Dez · 08:00", plus "später"/"früher" when it differs from the trip dates. */
function Leg({ label, date, time, note }: { label: string; date: string | null; time: string | null; note: string | null }) {
  if (!date && !time) return null
  return (
    <span style={{ whiteSpace: 'nowrap' }}>
      {label} {[date && dayMonth(date), time].filter(Boolean).join(' · ')}
      {note && <strong style={{ color: 'var(--terracotta-deep)', fontWeight: 600 }}> ({note})</strong>}
    </span>
  )
}

/** Hin- und Rückfahrt line of a car card; null when neither is set. */
function TravelLine({ car, trip }: { car: Car; trip: { startDate: string; endDate: string } }) {
  if (!car.outDate && !car.outTime && !car.backDate && !car.backTime) return null
  const later = car.outDate && car.outDate > trip.startDate ? 'später' : car.outDate && car.outDate < trip.startDate ? 'früher' : null
  const earlier = car.backDate && car.backDate < trip.endDate ? 'früher' : car.backDate && car.backDate > trip.endDate ? 'später' : null
  return (
    <div style={{ font: 'var(--type-meta)', color: 'var(--ink-2)', marginTop: 4, display: 'flex', flexWrap: 'wrap', columnGap: 10, rowGap: 2 }}>
      <Leg label="Hin:" date={car.outDate} time={car.outTime} note={later} />
      <Leg label="Rück:" date={car.backDate} time={car.backTime} note={earlier} />
    </div>
  )
}

/** Three-step slider: Help · Geht · Genug. */
function StorageSlider({ value, onChange }: { value: Storage; onChange: (v: Storage) => void }) {
  const index = STORAGE.findIndex((x) => x.value === value)
  return (
    <div className="storage-slider">
      <input
        type="range"
        min={0}
        max={STORAGE.length - 1}
        step={1}
        value={index}
        onChange={(e) => onChange(STORAGE[Number(e.target.value)].value)}
        aria-label="Stauraum"
        aria-valuetext={STORAGE[index].label}
      />
      <div className="storage-slider__labels">
        {STORAGE.map((x) => (
          <button key={x.value} type="button" className="text-button" aria-pressed={x.value === value} onClick={() => onChange(x.value)}>
            {x.label}
          </button>
        ))}
      </div>
    </div>
  )
}

const errorText = (err: unknown) => (err instanceof ConvexError ? String(err.data) : 'Das hat nicht geklappt.')

export default function RidesPage() {
  const { me, trip } = useSession()
  if (!trip) return <Navigate to="/" replace />
  return <Rides me={me} trip={trip} />
}

function Rides({ me, trip }: { me: Me; trip: NonNullable<ActiveTrip> }) {
  const raw = useQuery(api.rides.list, { tripId: trip.id })
  const { isHidden } = useUndoDelete()
  const data = raw && { ...raw, cars: raw.cars.filter((c) => !isHidden(c.id)) }
  const [error, setError] = useState('')
  const place = useMutation(api.rides.place).withOptimisticUpdate((store, args) => {
    const cur = store.getQuery(api.rides.list, { tripId: args.tripId })
    if (!cur) return
    const everyone = [...cur.needSeat, ...cur.individual, ...cur.cars.flatMap((c) => [...(c.driver ? [c.driver] : []), ...c.passengers])]
    const person = everyone.find((p) => p.id === args.userId)
    if (!person) return
    const strip = <T extends { id: string }>(list: T[]) => list.filter((p) => p.id !== args.userId)
    const to = args.to
    const inCar = to.kind === 'car' || to.kind === 'driver' ? to.carId : null
    store.setQuery(api.rides.list, { tripId: args.tripId }, {
      ...cur,
      cars: cur.cars.map((c) => {
        const passengers = strip(c.passengers)
        const driver = to.kind === 'driver' && to.carId === c.id ? person : c.driver?.id === person.id ? null : c.driver
        return { ...c, driver, passengers: to.kind === 'car' && to.carId === c.id ? [...passengers, person] : passengers }
      }),
      needSeat: to.kind === 'none' ? [...strip(cur.needSeat), person] : strip(cur.needSeat),
      individual: to.kind === 'individual' ? [...strip(cur.individual), person] : strip(cur.individual),
      me:
        args.userId === me.id
          ? { ...cur.me, carId: inCar, drives: to.kind === 'driver', individual: to.kind === 'individual' }
          : cur.me,
    })
  })

  if (data === undefined) {
    return (
      <TripModuleLayout module="rides" title="Wer fährt">
        <Loading />
      </TripModuleLayout>
    )
  }

  const sub = `${data.cars.length} ${data.cars.length === 1 ? 'Fahrzeug' : 'Fahrzeuge'} · ${data.placed} von ${data.dabei} haben einen Platz`

  const move = (person: Person, to: DropTarget) => {
    setError('')
    place({ tripId: trip.id, userId: person.id as Id<'users'>, to: parseTarget(to) }).catch((err: unknown) => setError(errorText(err)))
  }

  // Where a person may go: a passenger seat that is free, or a driver's seat that is empty.
  const canDrop = (person: Person, to: DropTarget) => {
    const target = parseTarget(to)
    if (target.kind === 'none' || target.kind === 'individual') return true
    const car = data.cars.find((c) => c.id === target.carId)
    if (!car) return false
    if (target.kind === 'driver') return car.driver === null || car.driver.id === person.id
    return car.passengers.some((p) => p.id === person.id) || car.passengers.length < car.seats - 1
  }

  return (
    <TripModuleLayout module="rides" title="Wer fährt" sub={sub}>
      <PersonDragProvider onDrop={(person, _from, to) => move(person, to)} canDrop={canDrop}>
        <Board me={me} trip={trip} data={data} error={error} setError={setError} move={move} canDrop={canDrop} />
      </PersonDragProvider>
    </TripModuleLayout>
  )
}

type Target = { kind: 'car' | 'driver'; carId: Id<'cars'> } | { kind: 'none' } | { kind: 'individual' }

/**
 * Drop zone ids: "car:<id>" (passenger; "car:<id>#<n>" is one of its free seats), "driver:<id>",
 * "none" (Brauchen einen Platz), "individual".
 */
function parseTarget(t: DropTarget): Target {
  if (t.startsWith('car:')) return { kind: 'car', carId: zoneOf(t).slice(4) as Id<'cars'> }
  if (t.startsWith('driver:')) return { kind: 'driver', carId: t.slice(7) as Id<'cars'> }
  return t === 'individual' ? { kind: 'individual' } : { kind: 'none' }
}

/** Wraps a block as a drop zone and highlights it while someone is dragged over it. */
function Zone({ target, slot, children, style, className }: { target: DropTarget; slot?: boolean; children: ReactNode; style?: CSSProperties; className?: string }) {
  const z = useDropZone(target, slot)
  const cls = [className, 'drop-zone', z.dragging && 'drop-zone--armed', z.over && (z.allowed ? 'drop-zone--over' : 'drop-zone--blocked')].filter(Boolean).join(' ')
  return (
    <div {...z.props} className={cls} style={style}>
      {children}
    </div>
  )
}

function Board({ me, trip, data, error, setError, move, canDrop }: {
  me: Me
  trip: NonNullable<ActiveTrip>
  data: RidesData
  error: string
  setError: (e: string) => void
  move: (person: Person, to: DropTarget) => void
  canDrop: (person: Person, to: DropTarget) => boolean
}) {
  const { remove: undoable } = useUndoDelete()
  const takeSeat = useMutation(api.rides.takeSeat)
  const leaveSeat = useMutation(api.rides.leaveSeat)
  const removeCar = useMutation(api.rides.removeCar)
  const setIndividual = useMutation(api.rides.setIndividual)
  const [adding, setAdding] = useState(false)
  const [editingId, setEditingId] = useState<Id<'cars'> | null>(null)
  const [moving, setMoving] = useState<{ person: Person; from: DropTarget } | null>(null)
  const dragging = useDropZone('none').dragging
  const readOnly = trip.archived

  const run = async (fn: () => Promise<unknown>) => {
    setError('')
    try {
      await fn()
    } catch (err) {
      setError(errorText(err))
    }
  }

  const nameOf = (p: { id: string; name: string }) => (p.id === me.id ? 'Du' : p.name)
  // Chips show first names only; "Kai L." when two people share a first name.
  const everyone = [...data.needSeat, ...data.individual, ...data.cars.flatMap((c) => [...(c.driver ? [c.driver] : []), ...c.passengers])]
  const firstCount = new Map<string, number>()
  for (const p of everyone) firstCount.set(firstName(p.name), (firstCount.get(firstName(p.name)) ?? 0) + 1)
  const chipName = (p: { id: string; name: string }) => {
    if (p.id === me.id) return 'Du'
    const first = firstName(p.name)
    const last = p.name.trim().split(/\s+/).slice(1).pop()
    return (firstCount.get(first) ?? 0) > 1 && last ? `${first} ${last[0]}.` : first
  }
  const person = (p: Person, from: DropTarget) => (
    <DraggablePerson key={p.id} person={p} from={from} label={chipName(p)} disabled={readOnly} onTap={readOnly ? undefined : () => setMoving({ person: p, from })} />
  )

  return (
    <>
      {(data.needSeat.length > 0 || dragging) && (
        <Zone target="none" style={{ margin: '18px 16px 0' }}>
          <Slip callout>
            <Eyebrow alert>Brauchen einen Platz · {data.needSeat.length}</Eyebrow>
            <div className="person-list" style={{ marginTop: 10 }}>
              {data.needSeat.map((p) => person(p, 'none'))}
              {data.needSeat.length === 0 && <span className="drop-hint">Hierher ziehen: braucht noch einen Platz</span>}
            </div>
            {!readOnly && data.needSeat.length > 0 && <div className="drop-hint" style={{ marginTop: 8 }}>Halten und ins Fahrzeug ziehen – oder antippen.</div>}
          </Slip>
        </Zone>
      )}
      <Stack>
        <ErrorText>{error}</ErrorText>
        {data.cars.map((car) => {
          if (editingId === car.id && !readOnly) {
            return (
              <CarForm
                key={car.id}
                trip={trip}
                me={me}
                data={data}
                car={car}
                onDone={() => setEditingId(null)}
                onDelete={() => {
                  setEditingId(null)
                  undoable({ message: `${quoted(car.name)} gelöscht`, hide: car.id, commit: () => removeCar({ carId: car.id }) })
                }}
              />
            )
          }
          const free = Math.max(0, car.seats - 1 - car.passengers.length)
          const isDriver = car.driver?.id === me.id
          const sitsHere = !isDriver && data.me.carId === car.id
          const canTake = !readOnly && !data.me.drives && !sitsHere
          const target = `car:${car.id}`
          return (
            <Zone key={car.id} target={target}>
              <Slip>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <SlipHead title={car.name} meta={free + (free === 1 ? ' Platz frei' : ' Plätze frei')} alert={free > 0} />
                  </div>
                  {!readOnly && car.canEdit && <EditButton onClick={() => { setAdding(false); setEditingId(car.id) }} />}
                </div>
                {car.description && <div style={{ font: 'var(--type-body-s)', color: 'var(--ink-2)', marginTop: 4 }}>{car.description}</div>}
                <div style={{ font: 'var(--type-meta)', color: 'var(--ink-3)', marginTop: 6 }}>
                  {carFacts(car)}
                  {car.homeTown && <> · Wohnort {car.homeTown}</>}
                  {car.from && <> · Treffpunkt {car.from}</>}
                </div>
                <TravelLine car={car} trip={trip} />
                <div className="car-seats">
                  <Zone target={`driver:${car.id}`} slot className="driver-slot">
                    {car.driver ? (
                      <DraggablePerson
                        person={car.driver}
                        from={`driver:${car.id}`}
                        className="car-seat--driver"
                        label={
                          <>
                            {chipName(car.driver)}
                            <small>fährt</small>
                          </>
                        }
                        disabled={readOnly}
                        onTap={readOnly ? undefined : () => setMoving({ person: car.driver!, from: `driver:${car.id}` })}
                      />
                    ) : (
                      <div className="car-seat car-seat--driver car-seat--missing">Fahrer gesucht</div>
                    )}
                  </Zone>
                  {car.passengers.map((p) => person(p, target))}
                  {Array.from({ length: free }, (_, i) => (
                    // Each free seat is a slot of the car: it lights up when a person is dragged near it.
                    <Zone key={`free-${i}`} target={`${target}#${i}`} slot className="seat-slot">
                      {canTake ? (
                        <button type="button" className="car-seat car-seat--free" aria-label="Platz nehmen" title="Platz nehmen" onClick={() => void run(() => takeSeat({ carId: car.id }))} />
                      ) : (
                        <div className="car-seat car-seat--free" aria-label="Freier Platz" role="img" />
                      )}
                    </Zone>
                  ))}
                </div>
                {!readOnly && sitsHere && (
                  <ButtonRow style={{ marginTop: 12 }}>
                    <Button variant="ghost" size="sm" onClick={() => void run(() => leaveSeat({ tripId: trip.id }))}>
                      Aussteigen
                    </Button>
                  </ButtonRow>
                )}
              </Slip>
            </Zone>
          )
        })}
        {(data.individual.length > 0 || dragging) && (
          <Zone target="individual">
            <Slip tape="sage">
              <SlipHead title="Individuelle Anreise" meta={`${data.individual.length}`} />
              <div className="person-list" style={{ marginTop: 12 }}>
                {data.individual.map((p) => person(p, 'individual'))}
                {data.individual.length === 0 && <span className="drop-hint">Hierher ziehen: reist individuell an</span>}
              </div>
            </Slip>
          </Zone>
        )}
        {adding && !readOnly && <CarForm trip={trip} me={me} data={data} onDone={() => setAdding(false)} />}
        {!readOnly && (
          <ButtonRow>
            {!adding && (
              <Button variant="primary" onClick={() => { setEditingId(null); setAdding(true) }}>
                Fahrzeug hinzufügen
              </Button>
            )}
            <Button disabled={data.me.drives} onClick={() => void run(() => setIndividual({ tripId: trip.id, individual: !data.me.individual }))}>
              {data.me.individual ? 'Doch nicht individuell' : 'Ich reise individuell an'}
            </Button>
          </ButtonRow>
        )}
      </Stack>
      {moving && (
        <MoveSheet
          person={moving.person}
          from={moving.from}
          data={data}
          name={nameOf(moving.person)}
          canDrop={canDrop}
          onPick={(to) => {
            move(moving.person, to)
            setMoving(null)
          }}
          onClose={() => setMoving(null)}
        />
      )}
    </>
  )
}

/** Tap fallback for drag & drop (and keyboard users): pick where the person goes. */
function MoveSheet({ person, from, data, name, canDrop, onPick, onClose }: {
  person: Person
  from: DropTarget
  data: RidesData
  name: string
  canDrop: (person: Person, to: DropTarget) => boolean
  onPick: (to: DropTarget) => void
  onClose: () => void
}) {
  const options: Array<{ to: DropTarget; label: string; meta: string }> = [
    ...data.cars.flatMap((c) => {
      const free = Math.max(0, c.seats - 1 - c.passengers.length)
      return [
        { to: `driver:${c.id}`, label: `${c.name} · fahren`, meta: c.driver && c.driver.id !== person.id ? `fährt: ${c.driver.name}` : 'Fahrer gesucht' },
        { to: `car:${c.id}`, label: `${c.name} · mitfahren`, meta: free === 0 ? 'voll' : `${free} ${free === 1 ? 'Platz' : 'Plätze'} frei` },
      ]
    }),
    { to: 'none', label: 'Braucht noch einen Platz', meta: '' },
    { to: 'individual', label: 'Individuelle Anreise', meta: '' },
  ]
  return (
    <Sheet title={`${name} verschieben`} onClose={onClose}>
      {options.map((o) => {
        const here = o.to === from
        const ok = !here && canDrop(person, o.to)
        return (
          <Slip key={o.to} onClick={ok ? () => onPick(o.to) : undefined} style={{ opacity: ok ? 1 : 0.5, display: 'flex', justifyContent: 'space-between', gap: 10 }}>
            <span className="hd-slip__title" style={{ fontSize: 16 }}>{o.label}</span>
            <span style={{ font: 'var(--type-meta)', color: 'var(--ink-3)' }}>{here ? 'hier' : o.meta}</span>
          </Slip>
        )
      })}
    </Sheet>
  )
}

/** Add (no `car`) or edit a vehicle: name, description, driver, seats, Stauraum, Hin-/Rückfahrt, Treffpunkt. */
function CarForm({ trip, me, data, car, onDone, onDelete }: {
  trip: NonNullable<ActiveTrip>
  me: Me
  data: RidesData
  car?: Car
  onDone: () => void
  /** Edit mode only: delete the car (with the undo toast). */
  onDelete?: () => void
}) {
  const tripId = trip.id
  const addCar = useMutation(api.rides.addCar)
  const updateCar = useMutation(api.rides.updateCar)
  // Someone already driving another vehicle can't be picked.
  const free = (c: RidesData['candidates'][number]) => c.drivesCarId === null || c.drivesCarId === car?.id
  // New car: I drive if I'm free, otherwise it starts as "Noch offen".
  const initialDriver = car ? (car.driver?.id ?? null) : (data.candidates.find((c) => c.person.id === me.id && free(c))?.person.id ?? null)
  const [driverId, setDriverId] = useState<Id<'users'> | null>((initialDriver as Id<'users'> | null) ?? null)
  const driverName = data.candidates.find((c) => c.person.id === driverId)?.person.name
  const [name, setName] = useState(car?.name ?? (driverName ? carNameFor(driverName) : ''))
  const [nameTouched, setNameTouched] = useState(car !== undefined)
  const [description, setDescription] = useState(car?.description ?? '')
  const homeTownOf = (id: string | null) => data.candidates.find((c) => c.person.id === id)?.homeTown ?? ''
  const [homeTown, setHomeTown] = useState(car ? (car.homeTown ?? '') : homeTownOf(driverId))
  const [homeTownTouched, setHomeTownTouched] = useState(car !== undefined)
  const [seats, setSeats] = useState(String(car?.seats ?? 5))
  const [storage, setStorage] = useState<Storage>(car?.storage ?? 'geht')
  const [from, setFrom] = useState(car?.from ?? '')
  // New cars start on the trip's first and last day; times stay empty until someone knows.
  const [outDate, setOutDate] = useState(car ? (car.outDate ?? '') : trip.startDate)
  const [outTime, setOutTime] = useState(car?.outTime ?? '')
  const [backDate, setBackDate] = useState(car ? (car.backDate ?? '') : trip.endDate)
  const [backTime, setBackTime] = useState(car?.backTime ?? '')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const pickDriver = (id: Id<'users'> | null, personName?: string) => {
    setDriverId(id)
    if (!nameTouched) setName(personName ? carNameFor(personName) : '')
    if (!homeTownTouched) setHomeTown(homeTownOf(id))
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    const fields = {
      name,
      description: description.trim() || undefined,
      homeTown: homeTown.trim() || undefined,
      from,
      outDate: outDate || undefined,
      outTime: outTime || undefined,
      backDate: backDate || undefined,
      backTime: backTime || undefined,
      seats: Number(seats),
      storage,
      driverId: driverId ?? undefined,
    }
    try {
      if (car) await updateCar({ carId: car.id, ...fields })
      else await addCar({ tripId, ...fields })
      onDone()
    } catch (err) {
      setError(errorText(err))
      setSaving(false)
    }
  }

  return (
    <Slip>
      <form onSubmit={(e) => void submit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="hd-slip__title">{car ? 'Fahrzeug bearbeiten' : 'Fahrzeug hinzufügen'}</div>
        <Field label="Wer fährt">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <Chip tone={driverId === null ? 'accent' : 'default'} onClick={() => pickDriver(null)}>
              Noch offen
            </Chip>
            {data.candidates.map((c) => {
              const id = c.person.id as Id<'users'>
              const taken = !free(c)
              return (
                <Chip
                  key={id}
                  tone={driverId === id ? 'accent' : taken ? 'quiet' : 'default'}
                  onClick={taken ? undefined : () => pickDriver(id, c.person.name)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, opacity: taken ? 0.55 : 1 }}
                >
                  <Avatar person={c.person} size="sm" style={{ width: 18, height: 18, fontSize: 8 }} />
                  {c.person.id === me.id ? 'Ich' : c.person.name}
                  {taken && ' · fährt schon'}
                </Chip>
              )
            })}
          </div>
        </Field>
        <TextField
          label="Name"
          value={name}
          onChange={(v) => {
            setName(v)
            setNameTouched(true)
          }}
          placeholder="Mayas Bus"
        />
        <TextField label="Beschreibung (optional)" value={description} onChange={setDescription} placeholder="Mietbus, Dachbox, Skiträger …" />
        <TextField
          label="Wohnort (optional)"
          value={homeTown}
          onChange={(v) => {
            setHomeTown(v)
            setHomeTownTouched(true)
          }}
          placeholder="Zürich"
        />
        <NumberField label="Sitze inkl. Fahrer" value={seats} onChange={setSeats} min={2} max={9} />
        <Field label="Stauraum">
          <StorageSlider value={storage} onChange={setStorage} />
        </Field>
        <div className="car-when">
          <Field label="Hinfahrt · Datum">
            <Input type="date" value={outDate} onChange={setOutDate} />
          </Field>
          <Field label="Uhrzeit">
            <Input type="time" value={outTime} onChange={setOutTime} />
          </Field>
          <Field label="Rückfahrt · Datum">
            <Input type="date" value={backDate} onChange={setBackDate} />
          </Field>
          <Field label="Uhrzeit">
            <Input type="time" value={backTime} onChange={setBackTime} />
          </Field>
        </div>
        <TextField label="Treffpunkt (optional)" value={from} onChange={setFrom} placeholder="Zürich HB" />
        <ErrorText>{error}</ErrorText>
        <ButtonRow>
          <Button variant="primary" type="submit" disabled={saving}>
            Speichern
          </Button>
          <Button variant="ghost" onClick={onDone}>
            Abbrechen
          </Button>
          {onDelete && (
            <Button variant="ghost" onClick={onDelete} style={{ marginLeft: 'auto', color: 'var(--terracotta-deep)' }}>
              Fahrzeug löschen
            </Button>
          )}
        </ButtonRow>
      </form>
    </Slip>
  )
}
