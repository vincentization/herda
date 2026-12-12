// KÜCHENDIENST — every meal of every day is its own entry; people sign up as cook or as
// Küchendienst helper. Shows open places, the fair share and who still has some to do.
import { useState, type CSSProperties, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useMutation, useQuery } from 'convex/react'
import { ConvexError } from 'convex/values'
import type { FunctionReturnType } from 'convex/server'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { TripModuleLayout } from '../components/layouts'
import { Avatar, Button, ButtonRow, Checkbox, Chip, ChipRow, EditButton, ErrorText, Eyebrow, Field, Loading, NumberField, Sheet, Slip, SlipHead, TextField } from '../components/ui'
import { dayShort, daysBetween, todayISO } from '../lib/dates'
import { useSession, useTrip } from '../lib/session'

type Plan = FunctionReturnType<typeof api.roster.plan>
type Meal = Plan['days'][number]['meals'][number]
type Role = 'koch' | 'dienst'
type Person = Meal['cookPeople'][number]

const ROLE_NOUN: Record<Role, string> = { koch: 'Kochen', dienst: 'Küchendienst' }
/** Recipe categories that belong to one meal only; other categories fit every meal. */
const SLOT_CATEGORY: Record<Meal['slot'], string> = { fruehstueck: 'Frühstück', mittag: 'Mittagessen', abend: 'Abendessen' }
const MEAL_CATEGORIES = Object.values(SLOT_CATEGORY)
const OVERVIEW = 'overview'

function errText(e: unknown) {
  return e instanceof ConvexError ? String(e.data) : 'Das hat nicht geklappt. Versuch es nochmal.'
}

export default function RosterPage() {
  return (
    <TripModuleLayout module="roster" title="Küchendienst" sub="Wer kocht, wer hilft, Mahlzeit für Mahlzeit.">
      <Roster />
    </TripModuleLayout>
  )
}

function Roster() {
  const trip = useTrip()
  const { me } = useSession()
  const plan = useQuery(api.roster.plan, { tripId: trip.id })
  const fillOpen = useMutation(api.roster.fillOpen)
  const days = daysBetween(trip.startDate, trip.endDate)
  const today = todayISO()
  const [picked, setPicked] = useState<string | null>(null)
  const [editing, setEditing] = useState<{ date: string; slot: Meal['slot'] } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // "overview" = the Übersicht tab (Deine Dienste, Stand, hat noch offen, fair verteilen) before the day chips.
  const showOverview = picked === OVERVIEW
  const date = picked && days.includes(picked) ? picked : days.includes(today) ? today : days[0]

  // Your shifts; their days get a dot on the day chips.
  const mine = (plan?.days ?? []).flatMap((d) =>
    d.meals.flatMap((m): Array<{ date: string; label: string; role: Role }> => {
      if (m.hidden) return []
      if (m.cookPeople.some((p) => p.id === me.id)) return [{ date: d.date, label: m.label, role: 'koch' }]
      if (m.helperPeople.some((p) => p.id === me.id)) return [{ date: d.date, label: m.label, role: 'dienst' }]
      return []
    }),
  )
  const myDays = new Set(mine.map((s) => s.date))

  const dayChips = (
    <ChipRow style={{ padding: '16px 16px 0' }}>
      <Chip tone={showOverview ? 'accent' : 'default'} onClick={() => setPicked(OVERVIEW)} style={{ flex: 'none', padding: '8px 12px' }}>
        Übersicht
      </Chip>
      {days.map((d) => (
        <Chip key={d} tone={!showOverview && d === date ? 'accent' : 'default'} onClick={() => setPicked(d)} style={{ flex: 'none', padding: '8px 12px' }}>
          {dayShort(d)}
          {myDays.has(d) && <span title="Du hast hier einen Dienst" aria-label="mit Dienst" className="day-chip-dot" />}
        </Chip>
      ))}
    </ChipRow>
  )

  if (!date) return dayChips
  if (plan === undefined) {
    return (
      <>
        {dayChips}
        <Loading />
      </>
    )
  }

  const readOnly = trip.archived
  const day = plan.days.find((d) => d.date === date)
  const meals = (day?.meals ?? []).filter((m) => !m.hidden || plan.canManage)
  const editMeal = editing ? plan.days.find((d) => d.date === editing.date)?.meals.find((m) => m.slot === editing.slot) : undefined

  const fill = async () => {
    if (!window.confirm('Alle offenen Plätze fair verteilen? Bestehende Einträge bleiben.')) return
    setBusy(true)
    setError('')
    try {
      await fillOpen({ tripId: trip.id })
    } catch (e) {
      setError(errText(e))
    } finally {
      setBusy(false)
    }
  }

  if (showOverview) {
    return (
      <>
        {dayChips}
        <div style={{ padding: '16px 16px 0', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <Slip callout>
            <Eyebrow alert>Deine Dienste</Eyebrow>
            <div style={{ font: '500 14px var(--font-ui)', marginTop: 6 }}>
              {mine.length ? mine.map((s) => `${ROLE_NOUN[s.role]} ${dayShort(s.date).split(' ')[0]} ${s.label}`).join(' · ') : 'Du bist noch nirgends eingetragen.'}
            </div>
          </Slip>
          <Overview plan={plan} />
          <ErrorText>{error}</ErrorText>
          {plan.canManage && !readOnly && (
            <ButtonRow>
              <Button variant="ghost" disabled={busy} onClick={fill}>
                Offene Plätze fair verteilen
              </Button>
            </ButtonRow>
          )}
        </div>
      </>
    )
  }

  return (
    <>
      {dayChips}
      <div style={{ padding: '16px 16px 0', display: 'flex', flexDirection: 'column', gap: 14 }}>
        {meals.length === 0 && (
          <Slip>
            <div style={{ font: 'var(--type-body-s)', color: 'var(--ink-3)' }}>An diesem Tag gibt es keine gemeinsamen Mahlzeiten.</div>
          </Slip>
        )}
        {meals.map((m) => (
          <MealCard key={m.slot} meal={m} meId={me.id} readOnly={readOnly} onEdit={() => setEditing({ date, slot: m.slot })} />
        ))}
      </div>
      {editing && editMeal && (
        <MealSheet key={`${editing.date}-${editing.slot}`} date={editing.date} meal={editMeal} plan={plan} meId={me.id} onClose={() => setEditing(null)} />
      )}
    </>
  )
}

function MealCard({ meal, meId, readOnly, onEdit }: { meal: Meal; meId: string; readOnly: boolean; onEdit: () => void }) {
  const trip = useTrip()
  const join = useMutation(api.roster.join)
  const leave = useMutation(api.roster.leave)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const myRole: Role | null = meal.cookPeople.some((p) => p.id === meId) ? 'koch' : meal.helperPeople.some((p) => p.id === meId) ? 'dienst' : null
  const big = meal.slot === 'abend'
  // Without a meal nobody needs to cook or clean up. Frühstück is planned once set up, title or not.
  const breakfast = meal.slot === 'fruehstueck'
  const planned = meal.planned

  const run = async (action: () => Promise<null>) => {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (e) {
      setError(errText(e))
    } finally {
      setBusy(false)
    }
  }

  const showKoch = meal.cooks > 0 && (planned || meal.cookPeople.length > 0)
  const showDienst = meal.dutyRequired && (planned || meal.helperPeople.length > 0)
  const roles: Array<{ role: Role; need: number; people: Person[] }> = [
    ...(showKoch ? [{ role: 'koch' as const, need: meal.cooks, people: meal.cookPeople }] : []),
    ...(showDienst ? [{ role: 'dienst' as const, need: meal.helpers, people: meal.helperPeople }] : []),
  ]
  const canAct = !readOnly && !meal.hidden

  return (
    <Slip size={big ? 'lg' : 'md'} tape={big ? 'terracotta' : undefined} style={meal.hidden ? { opacity: 0.6 } : undefined}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 28 }}>
        <Eyebrow>{[meal.label, meal.time].filter(Boolean).join(' · ')}</Eyebrow>
        {!readOnly &&
          (planned || meal.hidden ? (
            <EditButton onClick={onEdit} />
          ) : (
            <Button variant="ghost" size="sm" onClick={onEdit}>
              Anlegen
            </Button>
          ))}
      </div>
      {meal.hidden ? (
        <div style={{ font: 'var(--type-body-s)', color: 'var(--ink-3)', marginTop: 4 }}>Ausgeblendet: an diesem Tag keine gemeinsame Mahlzeit.</div>
      ) : (
        <>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap', marginTop: 4 }}>
              <span style={{ font: big && planned ? 'var(--type-display-m)' : 'var(--type-body)', color: planned ? undefined : 'var(--ink-3)' }}>
                {meal.title ?? 'Noch nicht geplant'}
              </span>
              {meal.recipeId && (
                <Link to={`/extras/rezepte/${meal.recipeId}`} style={{ font: '600 12px var(--font-ui)', color: 'var(--lake-deep, var(--ink-2))' }}>
                  Details
                </Link>
              )}
            </div>
          {breakfast && planned && meal.rolls !== null && (
            <div style={{ font: 'var(--type-body-s)', color: 'var(--ink-2)', marginTop: 4 }}>
              <b>{meal.rolls}</b> Brötchen
            </div>
          )}
          {roles.length > 0 && (
            // Kochen | Küchendienst side by side; the button sits right next to the avatars.
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 12, marginTop: 10 }}>
              {roles.map((r) => (
                <div key={r.role} style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 6, minWidth: 0 }}>
                  <span style={{ font: '600 12px var(--font-ui)', color: 'var(--ink-3)' }}>{ROLE_NOUN[r.role]}</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap', minHeight: 28 }}>
                      {r.people.map((p) => (
                        <span key={p.id} title={p.id === meId ? 'Du' : p.name} style={{ display: 'inline-flex' }}>
                          <Avatar person={p} size="sm" />
                        </span>
                      ))}
                      {planned &&
                        Array.from({ length: Math.max(0, r.need - r.people.length) }, (_, i) => <span key={`open-${i}`} title="Frei" style={EMPTY_BUBBLE} />)}
                    </span>
                    {canAct && planned &&
                      (myRole === r.role ? (
                        <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(() => leave({ tripId: trip.id, date: meal.date, slot: meal.slot }))}>
                          Austragen
                        </Button>
                      ) : (
                        myRole === null && (
                          <Button
                            size="sm"
                            disabled={busy || r.people.length >= r.need}
                            onClick={() => void run(() => join({ tripId: trip.id, date: meal.date, slot: meal.slot, role: r.role }))}
                          >
                            {r.role === 'koch' ? 'Ich koche' : 'Ich helfe'}
                          </Button>
                        )
                      ))}
                  </div>
                </div>
              ))}
            </div>
          )}
          {planned && meal.cooks === 0 && !meal.dutyRequired && (
            <div style={{ font: 'var(--type-caption)', color: 'var(--ink-3)', marginTop: 8 }}>Hier braucht es niemanden in der Küche.</div>
          )}
          {canAct && myRole !== null && !roles.some((r) => r.role === myRole) && (
            <ButtonRow style={{ marginTop: 8 }}>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(() => leave({ tripId: trip.id, date: meal.date, slot: meal.slot }))}>
                Austragen
              </Button>
            </ButtonRow>
          )}
        </>
      )}
      <ErrorText>{error}</ErrorText>
    </Slip>
  )
}

const EMPTY_BUBBLE: CSSProperties = {
  width: 28,
  height: 28,
  borderRadius: '50%',
  border: '1.5px dashed var(--ink-3)',
  boxSizing: 'border-box',
  flex: 'none',
}

/** Open places, fair share per person and who still has some to do. */
function Overview({ plan }: { plan: Plan }) {
  const n = plan.groupSize
  const range = (s: Plan['koch']) => (s.extra > 0 ? `${s.base}–${s.base + 1}×` : `${s.base}×`)
  // Places beyond everyone's base share that are not taken yet ("für Freiwillige").
  const extrasLeft = (role: Role) => {
    const s = plan[role]
    const over = plan.people.reduce((sum, p) => sum + Math.max(0, p[role] - s.base), 0)
    return Math.max(0, s.extra - over)
  }
  const open = plan.people
    .map((p) => ({ ...p, openKoch: Math.max(0, plan.koch.base - p.koch), openDienst: Math.max(0, plan.dienst.base - p.dienst) }))
    .filter((p) => p.openKoch > 0 || p.openDienst > 0)
  const line = (role: Role) => {
    const s = plan[role]
    const missing = s.needed - s.filled
    return (
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, font: 'var(--type-body-s)' }}>
        <span>
          <b>{ROLE_NOUN[role]}</b> · {s.filled} von {s.needed} besetzt
        </span>
        <span style={{ color: missing > 0 ? 'var(--terracotta-deep)' : 'var(--ink-3)' }}>{missing > 0 ? `noch ${missing} offen` : 'alles besetzt'}</span>
      </div>
    )
  }
  const extraNote = (['koch', 'dienst'] as const)
    .map((role) => [role, extrasLeft(role)] as const)
    .filter(([, x]) => x > 0)
    .map(([role, x]) => `${x}× ${ROLE_NOUN[role]}`)
    .join(' und ')

  return (
    <Slip>
      <SlipHead title="Stand" meta={`${n} ${n === 1 ? 'Person' : 'Leute'}`} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 10 }}>
        {line('koch')}
        {line('dienst')}
      </div>
      {n > 0 && (
        <div style={{ font: 'var(--type-caption)', color: 'var(--ink-3)', marginTop: 8 }}>
          Faire Verteilung: jede Person kocht {range(plan.koch)} und macht {range(plan.dienst)} Küchendienst.
        </div>
      )}
      <div className="hd-slip__title" style={{ marginTop: 14 }}>
        Hat noch offen
      </div>
      {open.length === 0 ? (
        <div style={{ font: 'var(--type-body-s)', color: 'var(--ink-3)', marginTop: 6 }}>Alle haben ihren Teil übernommen.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
          {open.map((p) => (
            <div key={p.person.id} style={{ display: 'flex', alignItems: 'center', gap: 10, font: 'var(--type-body-s)' }}>
              <Avatar person={p.person} size="sm" />
              <span style={{ flex: 1, minWidth: 0 }}>
                {p.isSelf ? 'Du' : p.person.name}
                {p.pending && <span style={{ color: 'var(--ink-3)' }}> · noch nicht angemeldet</span>}
              </span>
              <span style={{ color: 'var(--ink-2)' }}>
                {[p.openKoch > 0 && `${p.openKoch}× Kochen`, p.openDienst > 0 && `${p.openDienst}× Küchendienst`].filter(Boolean).join(' · ')}
              </span>
            </div>
          ))}
        </div>
      )}
      {extraNote && (
        <div style={{ font: 'var(--type-caption)', color: 'var(--ink-3)', marginTop: 8 }}>
          Dazu noch {extraNote} für alle, die schon ihren Teil haben.
        </div>
      )}
    </Slip>
  )
}

function MealSheet({ date, meal, plan, meId, onClose }: { date: string; meal: Meal; plan: Plan; meId: string; onClose: () => void }) {
  const trip = useTrip()
  const recipes = useQuery(api.recipes.list)
  const setMenu = useMutation(api.roster.setMenu)
  const setSettings = useMutation(api.roster.setSettings)
  const join = useMutation(api.roster.join)
  const leave = useMutation(api.roster.leave)
  const [title, setTitle] = useState(meal.title ?? '')
  const [description, setDescription] = useState(meal.description ?? '')
  const [recipeId, setRecipeId] = useState<Id<'recipes'> | null>(meal.recipeId)
  const [time, setTime] = useState(meal.time ?? '')
  const [cooks, setCooks] = useState(String(meal.cooks))
  const [hidden, setHidden] = useState(meal.hidden)
  const [dutyRequired, setDutyRequired] = useState(meal.dutyRequired)
  const [helpers, setHelpers] = useState(String(meal.helpers || 1))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [addWho, setAddWho] = useState('')

  const category = SLOT_CATEGORY[meal.slot]
  const suggestions = (recipes ?? []).filter((r) => !r.category || !MEAL_CATEGORIES.includes(r.category) || r.category === category)

  // Who the caller may sign up / take off: Orga anyone, everyone else invited people.
  const assignable = plan.people.filter((p) => !p.isSelf && (plan.canManage || p.pending))
  const assignableIds = new Set(assignable.map((p) => p.person.id))
  const onMeal = new Set([...meal.cookPeople, ...meal.helperPeople].map((p) => p.id))

  const run = async (action: () => Promise<unknown>, close = false) => {
    setBusy(true)
    setError('')
    try {
      await action()
      if (close) onClose()
    } catch (e) {
      setError(errText(e))
    } finally {
      setBusy(false)
    }
  }

  const save = (e: FormEvent) => {
    e.preventDefault()
    void run(async () => {
      await setMenu({ tripId: trip.id, date, slot: meal.slot, title, description, recipeId })
      if (plan.canManage) {
        await setSettings({
          tripId: trip.id,
          date,
          slot: meal.slot,
          time,
          cooks: Number(cooks),
          hidden,
          dutyRequired,
          helpers: dutyRequired ? Number(helpers) : 0,
        })
      }
    }, true)
  }

  const pickRecipe = (r: { id: Id<'recipes'>; title: string; description: string | null }) => {
    if (recipeId === r.id) {
      setRecipeId(null)
      return
    }
    setRecipeId(r.id)
    setTitle(r.title)
    if (!description.trim() && r.description) setDescription(r.description)
  }

  const peopleRow = (role: Role, people: Person[]) =>
    people.length > 0 && (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {people.map((p) => (
          <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 8, font: 'var(--type-body-s)' }}>
            <Avatar person={p} size="sm" />
            <span style={{ flex: 1 }}>
              {p.id === meId ? 'Du' : p.name} · {ROLE_NOUN[role]}
            </span>
            {(p.id === meId || assignableIds.has(p.id)) && (
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => void run(() => leave({ tripId: trip.id, date, slot: meal.slot, userId: p.id === meId ? undefined : p.id }))}
              >
                Austragen
              </Button>
            )}
          </div>
        ))}
      </div>
    )

  const free = assignable.filter((p) => !onMeal.has(p.person.id))
  const planned = meal.planned

  return (
    <Sheet title={`${meal.label} · ${dayShort(date)}`} onClose={onClose}>
      <form onSubmit={save}>
        <Slip style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {suggestions.length > 0 && (
            <Field label="Aus den Rezepten">
              <ChipRow>
                {suggestions.map((r) => (
                  <Chip key={r.id} tone={recipeId === r.id ? 'accent' : 'default'} onClick={() => pickRecipe(r)} style={{ flex: 'none' }}>
                    {r.title}
                  </Chip>
                ))}
              </ChipRow>
            </Field>
          )}
          <TextField label="Titel" value={title} onChange={setTitle} placeholder={recipeId ? undefined : meal.slot === 'fruehstueck' ? 'z. B. Pancakes' : 'z. B. Käsefondue'} />

          {plan.canManage && (
            <>
              <TextField label="Uhrzeit" value={time} onChange={setTime} placeholder="19:00" />
              <NumberField label="Anzahl Köche" value={cooks} onChange={setCooks} min={0} max={20} />
              {meal.slot !== 'fruehstueck' && <Checkbox plain label="Küchendienst erforderlich" checked={dutyRequired} onChange={setDutyRequired} />}
              {meal.slot !== 'fruehstueck' && dutyRequired && <NumberField label="Anzahl Küchendienst-Hilfen" value={helpers} onChange={setHelpers} min={1} max={20} />}
              <Checkbox plain label="Verstecken (an diesem Tag keine gemeinsame Mahlzeit)" checked={hidden} onChange={setHidden} />
            </>
          )}

          <ErrorText>{error}</ErrorText>
          <ButtonRow>
            <Button type="submit" variant="primary" disabled={busy}>
              Speichern
            </Button>
          </ButtonRow>
        </Slip>
        </form>

      {!meal.hidden && (assignable.length > 0 || onMeal.size > 0) && (
        <Slip style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
          <div className="hd-slip__title">Eingetragen</div>
          {peopleRow('koch', meal.cookPeople)}
          {peopleRow('dienst', meal.helperPeople)}
          {onMeal.size === 0 && <div style={{ font: 'var(--type-body-s)', color: 'var(--ink-3)' }}>Noch niemand.</div>}
          {!planned && (
            <div style={{ font: 'var(--type-caption)', color: 'var(--ink-3)' }}>Trag zuerst ein, was es gibt. Dann kann man Leute zum Kochen und für den Küchendienst eintragen.</div>
          )}
          {planned && free.length > 0 && (
            <>
              <Field label={plan.canManage ? 'Jemanden eintragen' : 'Jemanden ohne Konto eintragen'}>
                <select className="hd-input" value={addWho} onChange={(e) => setAddWho(e.target.value)}>
                  <option value="">Person wählen</option>
                  {free.map((p) => (
                    <option key={p.person.id} value={p.person.id}>
                      {p.person.name}
                      {p.pending ? ' (noch nicht angemeldet)' : ''}
                    </option>
                  ))}
                </select>
              </Field>
              <ButtonRow>
                {(['koch', 'dienst'] as const).map((role) => {
                  const need = role === 'koch' ? meal.cooks : meal.dutyRequired ? meal.helpers : 0
                  const have = role === 'koch' ? meal.cookPeople.length : meal.helperPeople.length
                  if (need === 0) return null
                  return (
                    <Button
                      key={role}
                      size="sm"
                      disabled={busy || !addWho || have >= need}
                      onClick={() =>
                        void run(async () => {
                          await join({ tripId: trip.id, date, slot: meal.slot, role, userId: addWho as Id<'users'> })
                          setAddWho('')
                        })
                      }
                    >
                      Als {role === 'koch' ? 'Koch' : 'Küchendienst'}
                    </Button>
                  )
                })}
              </ButtonRow>
            </>
          )}
        </Slip>
      )}
    </Sheet>
  )
}
