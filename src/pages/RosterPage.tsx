// KÜCHENDIENST — meals + duties per day ("Herda App v4 DE": DIENSTE block).
import { useState } from 'react'
import { useMutation, useQuery } from 'convex/react'
import { ConvexError } from 'convex/values'
import { api } from '../../convex/_generated/api'
import { TripModuleLayout } from '../components/layouts'
import { AvatarStack, Button, ButtonRow, Chip, ChipRow, ErrorText, Eyebrow, Loading, Slip, SlipHead, TextField } from '../components/ui'
import { dayShort, daysBetween, todayISO } from '../lib/dates'
import { useIsOrga, useSession, useTrip } from '../lib/session'

function errText(e: unknown) {
  return e instanceof ConvexError ? String(e.data) : 'Das hat nicht geklappt. Versuch es nochmal.'
}

const EMPTY = 'Noch nicht geplant'

export default function RosterPage() {
  return (
    <TripModuleLayout module="roster" title="Küchendienst" sub="Wer kocht, wer spült, Tag für Tag.">
      <Roster />
    </TripModuleLayout>
  )
}

type MealForm = { breakfast: string; lunch: string; dinner: string; diet: string }

function Roster() {
  const trip = useTrip()
  const { me } = useSession()
  const isOrga = useIsOrga()
  const days = daysBetween(trip.startDate, trip.endDate)
  const today = todayISO()
  const [picked, setPicked] = useState<string | null>(null)
  const date = picked && days.includes(picked) ? picked : days.includes(today) ? today : days[0]

  const day = useQuery(api.roster.getDay, date ? { tripId: trip.id, date } : 'skip')
  const shifts = useQuery(api.roster.myShifts, { tripId: trip.id })
  const setMeal = useMutation(api.roster.setMeal)
  const redistribute = useMutation(api.roster.redistribute)

  const [edit, setEdit] = useState<(MealForm & { date: string }) | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const canEdit = isOrga && !trip.archived

  const dayChips = (
    <ChipRow style={{ padding: '16px 16px 0' }}>
      {days.map((d) => (
        <Chip key={d} tone={d === date ? 'accent' : 'default'} onClick={() => setPicked(d)} style={{ flex: 'none', padding: '8px 12px' }}>
          {dayShort(d)}
        </Chip>
      ))}
    </ChipRow>
  )

  if (!date) return dayChips
  if (day === undefined || shifts === undefined) {
    return (
      <>
        {dayChips}
        <Loading />
      </>
    )
  }

  const { meal, duties } = day
  const editing = edit && edit.date === date ? edit : null

  const startEdit = () =>
    setEdit({ date, breakfast: meal.breakfast ?? '', lunch: meal.lunch ?? '', dinner: meal.dinner ?? '', diet: meal.diet ?? '' })

  const save = async () => {
    if (!editing) return
    setBusy(true)
    setError('')
    try {
      const { date: d, ...fields } = editing
      await setMeal({ tripId: trip.id, date: d, ...fields })
      setEdit(null)
    } catch (e) {
      setError(errText(e))
    } finally {
      setBusy(false)
    }
  }

  const reshuffle = async () => {
    if (!window.confirm('Alle Küchendienste neu verteilen? Die bisherige Einteilung wird ersetzt.')) return
    setBusy(true)
    setError('')
    try {
      await redistribute({ tripId: trip.id })
    } catch (e) {
      setError(errText(e))
    } finally {
      setBusy(false)
    }
  }

  const field = (key: keyof MealForm, label: string) =>
    editing && <TextField label={label} value={editing[key]} onChange={(value) => setEdit({ ...editing, [key]: value })} style={{ padding: '8px 12px' }} />

  const myShifts = shifts.map((s) => `${s.kind} ${dayShort(s.date).split(' ')[0]}`).join(' · ')

  return (
    <>
      {dayChips}
      <div style={{ padding: '16px 16px 0', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Slip>
          <Eyebrow>Frühstück · 08:30</Eyebrow>
          <MealText value={meal.breakfast} />
        </Slip>
        <Slip>
          <Eyebrow>Mittag</Eyebrow>
          <MealText value={meal.lunch} />
        </Slip>
        <Slip size="lg" tape="terracotta">
          <Eyebrow>Abendessen · 19:00</Eyebrow>
          <div style={{ font: 'var(--type-display-m)', marginTop: 6, color: meal.dinner ? undefined : 'var(--ink-3)' }}>{meal.dinner ?? EMPTY}</div>
          {editing ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 14 }}>
              {field('breakfast', 'Frühstück')}
              {field('lunch', 'Mittag')}
              {field('dinner', 'Abendessen')}
              {field('diet', 'Ernährung')}
              <ButtonRow style={{ gap: 8 }}>
                <Button variant="primary" size="sm" disabled={busy} onClick={save}>
                  Speichern
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setEdit(null)}>
                  Abbrechen
                </Button>
              </ButtonRow>
            </div>
          ) : (
            (meal.diet || canEdit) && (
              <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
                {meal.diet && <Chip tone="quiet">{meal.diet}</Chip>}
                {canEdit && (
                  <Button variant="ghost" size="sm" onClick={startEdit}>
                    Bearbeiten
                  </Button>
                )}
              </div>
            )
          )}
        </Slip>
        <Slip>
          <SlipHead title="Wer macht was" meta={dayShort(date)} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 10 }}>
            {duties.map((d) => (
              <div
                key={d.kind}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: 8,
                  margin: '0 -8px',
                  borderRadius: 10,
                  background: d.people.some((p) => p.id === me.id) ? 'var(--terracotta-tint)' : 'transparent',
                }}
              >
                <span style={{ width: 72, flex: 'none', font: '600 12px var(--font-ui)', color: 'var(--ink-3)' }}>{d.kind}</span>
                <AvatarStack people={d.people} />
                <span style={{ font: 'var(--type-body-s)', color: d.people.length ? undefined : 'var(--ink-3)' }}>
                  {d.people.length ? d.people.map((p) => p.name).join(' & ') : 'Noch niemand'}
                </span>
              </div>
            ))}
          </div>
        </Slip>
        <Slip callout>
          <Eyebrow alert>Deine Küchendienste diese Woche</Eyebrow>
          <div style={{ font: '500 14px var(--font-ui)', marginTop: 6 }}>{myShifts || 'Noch keine Dienste eingeteilt.'}</div>
        </Slip>
        <ErrorText>{error}</ErrorText>
        {canEdit && (
          <ButtonRow>
            <Button variant="ghost" disabled={busy} onClick={reshuffle}>
              Neu verteilen
            </Button>
          </ButtonRow>
        )}
      </div>
    </>
  )
}

function MealText({ value }: { value: string | null }) {
  return <div style={{ font: 'var(--type-body)', marginTop: 6, color: value ? undefined : 'var(--ink-3)' }}>{value ?? EMPTY}</div>
}
