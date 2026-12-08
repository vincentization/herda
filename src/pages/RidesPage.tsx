// FAHRTEN · Wer fährt (design: Herda App v4 DE).
import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router'
import { useMutation, useQuery } from 'convex/react'
import { ConvexError } from 'convex/values'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { TripModuleLayout } from '../components/layouts'
import { AvatarStack, Button, ButtonRow, ErrorText, Eyebrow, Loading, SeatRow, Slip, SlipHead, Stack, TextField } from '../components/ui'
import { useSession, type ActiveTrip, type Me } from '../lib/session'

/** "Kai", "Kai & Lou", "Kai, Lou & Ida" */
function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? ''
  return names.slice(0, -1).join(', ') + ' & ' + names[names.length - 1]
}

/** "Mayas Auto", "Jonas’ Auto" */
function carNameFor(name: string): string {
  return /[sxzß]$/i.test(name) ? `${name}’ Auto` : `${name}s Auto`
}

const errorText = (err: unknown) => (err instanceof ConvexError ? String(err.data) : 'Das hat nicht geklappt.')

export default function RidesPage() {
  const { me, trip } = useSession()
  if (!trip) return <Navigate to="/" replace />
  return <Rides me={me} trip={trip} />
}

function Rides({ me, trip }: { me: Me; trip: NonNullable<ActiveTrip> }) {
  const data = useQuery(api.rides.list, { tripId: trip.id })
  const takeSeat = useMutation(api.rides.takeSeat)
  const leaveSeat = useMutation(api.rides.leaveSeat)
  const removeCar = useMutation(api.rides.removeCar)
  const setTrain = useMutation(api.rides.setTrain)
  const [offering, setOffering] = useState(false)
  const [error, setError] = useState('')
  const readOnly = trip.archived

  const run = async (fn: () => Promise<unknown>) => {
    setError('')
    try {
      await fn()
    } catch (err) {
      setError(errorText(err))
    }
  }

  const sub = data
    ? `${data.cars.length} ${data.cars.length === 1 ? 'Auto' : 'Autos'} · ${data.placed} von ${data.dabei} haben einen Platz`
    : undefined
  const nameOf = (p: { id: string; name: string }) => (p.id === me.id ? 'Du' : p.name)

  return (
    <TripModuleLayout module="rides" title="Wer fährt" sub={sub}>
      {data === undefined ? (
        <Loading />
      ) : (
        <>
          {data.needSeat.length > 0 && (
            <Slip callout style={{ margin: '18px 16px 0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <div>
                <Eyebrow alert>Brauchen einen Platz · {data.needSeat.length}</Eyebrow>
                <div style={{ font: '500 14px var(--font-ui)', marginTop: 6 }}>{joinNames(data.needSeat.map(nameOf))}</div>
              </div>
              <AvatarStack people={data.needSeat} size="md" />
            </Slip>
          )}
          <Stack>
            {data.cars.map((car) => {
              const free = car.seats - 1 - car.passengers.length
              const seats = [car.driver, ...car.passengers, ...Array.from({ length: Math.max(0, free) }, () => null)]
              const isDriver = car.driver.id === me.id
              const sitsHere = !isDriver && data.me.carId === car.id
              const canTake = !readOnly && !data.me.drives && !sitsHere
              return (
                <Slip key={car.id}>
                  <SlipHead title={car.name} meta={free + (free === 1 ? ' Platz frei' : ' Plätze frei')} alert={free > 0} />
                  {car.from && <div style={{ font: 'var(--type-meta)', color: 'var(--ink-2)', marginTop: 4 }}>{car.from}</div>}
                  <div style={{ marginTop: 12 }}>
                    <SeatRow size="lg" seats={seats} onSeatClick={canTake ? () => void run(() => takeSeat({ carId: car.id })) : undefined} />
                  </div>
                  {!readOnly && (sitsHere || isDriver) && (
                    <ButtonRow style={{ marginTop: 12 }}>
                      {sitsHere && (
                        <Button variant="ghost" size="sm" onClick={() => void run(() => leaveSeat({ tripId: trip.id }))}>
                          Aussteigen
                        </Button>
                      )}
                      {isDriver && (
                        <Button variant="ghost" size="sm" onClick={() => void run(() => removeCar({ carId: car.id }))}>
                          Fahrt löschen
                        </Button>
                      )}
                    </ButtonRow>
                  )}
                </Slip>
              )
            })}
            {offering && !readOnly && <OfferForm tripId={trip.id} defaultName={carNameFor(me.name)} onDone={() => setOffering(false)} />}
            <ErrorText>{error}</ErrorText>
            {!readOnly && (
              <ButtonRow>
                {!offering && (
                  <Button variant="primary" disabled={data.me.drives} onClick={() => setOffering(true)}>
                    Fahrt anbieten
                  </Button>
                )}
                <Button disabled={data.me.drives} onClick={() => void run(() => setTrain({ tripId: trip.id, takesTrain: !data.me.takesTrain }))}>
                  {data.me.takesTrain ? 'Doch nicht mit dem Zug' : 'Ich nehme den Zug'}
                </Button>
              </ButtonRow>
            )}
          </Stack>
        </>
      )}
    </TripModuleLayout>
  )
}

function OfferForm({ tripId, defaultName, onDone }: { tripId: Id<'trips'>; defaultName: string; onDone: () => void }) {
  const offer = useMutation(api.rides.offer)
  const [name, setName] = useState(defaultName)
  const [from, setFrom] = useState('')
  const [seats, setSeats] = useState('5')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      await offer({ tripId, name, from, seats: Number(seats) })
      onDone()
    } catch (err) {
      setError(errorText(err))
      setSaving(false)
    }
  }

  return (
    <Slip>
      <form onSubmit={(e) => void submit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="hd-slip__title">Fahrt anbieten</div>
        <TextField label="Name des Autos" value={name} onChange={setName} />
        <TextField label="Abfahrt" value={from} onChange={setFrom} placeholder="Zürich HB · Sa 08:00" />
        <TextField label="Plätze inkl. dir" type="number" value={seats} onChange={setSeats} style={{ width: 90 }} />
        <ErrorText>{error}</ErrorText>
        <ButtonRow>
          <Button variant="primary" type="submit" disabled={saving}>
            Speichern
          </Button>
          <Button variant="ghost" onClick={onDone}>
            Abbrechen
          </Button>
        </ButtonRow>
      </form>
    </Slip>
  )
}
