// Rezept erfassen / bearbeiten: title, category, servings, ingredient rows, step rows.
import { useState, type FormEvent } from 'react'
import { useMutation, useQuery } from 'convex/react'
import { useNavigate, useParams } from 'react-router'
import { api } from '../../../convex/_generated/api'
import type { Id } from '../../../convex/_generated/dataModel'
import { SubpageLayout } from '../../components/layouts'
import { Button, ButtonRow, Checkbox, Chip, ChipRow, ErrorText, Field, Loading, Slip, SlipHead, Stack, TextField } from '../../components/ui'
import { useSession } from '../../lib/session'
import { ServingsStepper } from './shared'
import { CATEGORIES, errText, type RecipeDetail } from './util'

const UNITS = ['g', 'kg', 'ml', 'dl', 'l', 'EL', 'TL', 'Stk', 'Prise', 'Bund', 'Dose', 'Pck']
const GROUPS = ['Gemüse & Früchte', 'Kühlregal', 'Fleisch & Fisch', 'Brot & Backwaren', 'Vorrat', 'Gewürze', 'Getränke', 'Tiefkühl']

type Row = { key: number; name: string; amount: string; unit: string; group: string }
type StepRow = { key: number; text: string }

let nextKey = 1
const newRow = (): Row => ({ key: nextKey++, name: '', amount: '', unit: '', group: '' })
const newStep = (text = ''): StepRow => ({ key: nextKey++, text })

/** "1,5" / "1.5" / "½" / "1 1/2" / "3/4" → number; "" → undefined; garbage → NaN. */
function parseAmount(raw: string): number | undefined {
  const s = raw.trim().replace(',', '.').replace('½', '.5').replace('¼', '.25').replace('¾', '.75')
  if (!s) return undefined
  const mixed = /^(\d+)\s+(\d+)\/(\d+)$/.exec(s)
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3])
  const frac = /^(\d+)\/(\d+)$/.exec(s)
  if (frac) return Number(frac[1]) / Number(frac[2])
  const n = Number(s.startsWith('.') ? '0' + s : s)
  return Number.isFinite(n) && n >= 0 ? n : Number.NaN
}

function amountText(n: number | null) {
  return n === null ? '' : String(n).replace('.', ',')
}

export default function RecipeFormScreen() {
  const { recipeId } = useParams()
  const existing = useQuery(api.recipes.get, recipeId ? { recipeId } : 'skip')
  const back = recipeId ? `/extras/rezepte/${recipeId}` : '/extras/rezepte'

  if (recipeId) {
    if (existing === undefined) {
      return (
        <SubpageLayout back={back} backLabel="Zurück" title="Rezept bearbeiten">
          <Loading />
        </SubpageLayout>
      )
    }
    if (existing === null || !existing.canEdit) {
      return (
        <SubpageLayout back="/extras/rezepte" backLabel="Herdenrezepte" title="Rezept bearbeiten">
          <Stack>
            <Slip callout>
              <div className="rc-hint">
                {existing === null ? 'Dieses Rezept gibt es nicht mehr.' : 'Nur wer das Rezept erfasst hat oder das Orga-Team kann es ändern.'}
              </div>
            </Slip>
          </Stack>
        </SubpageLayout>
      )
    }
    return <RecipeForm key={existing.id} existing={existing} back={back} />
  }
  return <RecipeForm existing={null} back={back} />
}

function RecipeForm({ existing, back }: { existing: RecipeDetail | null; back: string }) {
  const { trip } = useSession()
  const navigate = useNavigate()
  const create = useMutation(api.recipes.create)
  const update = useMutation(api.recipes.update)

  const [title, setTitle] = useState(existing?.title ?? '')
  const [description, setDescription] = useState(existing?.description ?? '')
  const [category, setCategory] = useState(existing?.category ?? '')
  const [customCategory, setCustomCategory] = useState(
    existing?.category != null && !(CATEGORIES as readonly string[]).includes(existing.category),
  )
  const [servings, setServings] = useState(existing?.servings ?? 4)
  const [rows, setRows] = useState<Row[]>(() =>
    existing && existing.ingredients.length > 0
      ? existing.ingredients.map((i) => ({ key: nextKey++, name: i.name, amount: amountText(i.amount), unit: i.unit ?? '', group: i.group ?? '' }))
      : [newRow(), newRow(), newRow()],
  )
  const [showGroups, setShowGroups] = useState(() => existing?.ingredients.some((i) => i.group) ?? false)
  const [steps, setSteps] = useState<StepRow[]>(() => (existing && existing.steps.length > 0 ? existing.steps.map((s) => newStep(s)) : [newStep()]))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const writableTrip = trip !== null && !trip.archived ? trip : null
  if (!existing && !writableTrip) {
    return (
      <SubpageLayout back={back} backLabel="Herdenrezepte" title="Neues Rezept">
        <Stack>
          <Slip callout>
            <div className="rc-hint">
              Rezepte gehören zu einer Reise, damit die ganze Herde sie sieht. Wechsle zu einer aktiven Reise, um eins zu erfassen.
            </div>
          </Slip>
        </Stack>
      </SubpageLayout>
    )
  }

  const setRow = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  const setStep = (key: number, text: string) => setSteps((ss) => ss.map((s) => (s.key === key ? { ...s, text } : s)))

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    const ingredients: Array<{ name: string; amount?: number; unit?: string; group?: string }> = []
    for (const r of rows) {
      const name = r.name.trim()
      if (!name) continue
      const amount = parseAmount(r.amount)
      if (amount !== undefined && Number.isNaN(amount)) {
        setError(`Menge bei «${name}» verstehe ich nicht. Zum Beispiel 400 oder 1,5.`)
        return
      }
      ingredients.push({
        name,
        amount,
        unit: r.unit.trim() || undefined,
        group: showGroups ? r.group.trim() || undefined : undefined,
      })
    }
    const payload = {
      title,
      description: description.trim() || undefined,
      servings,
      category: category.trim() || undefined,
      steps: steps.map((s) => s.text.trim()).filter(Boolean),
      ingredients,
    }
    setBusy(true)
    try {
      if (existing) {
        await update({ recipeId: existing.id, ...payload })
        navigate(`/extras/rezepte/${existing.id}`, { replace: true })
      } else if (writableTrip) {
        const id: Id<'recipes'> = await create({ tripId: writableTrip.id, ...payload })
        navigate(`/extras/rezepte/${id}`, { replace: true })
      }
    } catch (err) {
      setError(errText(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <SubpageLayout
      back={back}
      backLabel={existing ? 'Zurück' : 'Herdenrezepte'}
      title={existing ? 'Rezept bearbeiten' : 'Neues Rezept'}
      sub={existing ? undefined : `Sichtbar für alle, die bei «${writableTrip?.short || writableTrip?.name}» dabei sind.`}
    >
      <form onSubmit={(e) => void submit(e)}>
        <Stack>
          <Slip>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <TextField label="Titel" value={title} onChange={setTitle} placeholder="Käsefondue" />
              <Field label="Beschreibung (optional)">
                <textarea
                  className="hd-input rc-textarea"
                  rows={2}
                  maxLength={500}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Klassiker für den ersten Abend."
                />
              </Field>
              <Field label="Kategorie">
                <ChipRow style={{ flexWrap: 'wrap', overflowX: 'visible' }}>
                  {CATEGORIES.map((c) => (
                    <Chip
                      key={c}
                      tone={!customCategory && category === c ? 'accent' : 'default'}
                      onClick={() => {
                        setCustomCategory(false)
                        setCategory(category === c ? '' : c)
                      }}
                    >
                      {c}
                    </Chip>
                  ))}
                  <Chip
                    tone={customCategory ? 'accent' : 'quiet'}
                    onClick={() => {
                      setCustomCategory(!customCategory)
                      setCategory('')
                    }}
                  >
                    + Eigene
                  </Chip>
                </ChipRow>
              </Field>
              {customCategory && <TextField label="Eigene Kategorie" value={category} onChange={setCategory} placeholder="Apéro" />}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <span style={{ font: '600 12px var(--font-ui)', color: 'var(--ink-2)' }}>Mengen gelten für</span>
                <ServingsStepper value={servings} onChange={setServings} />
              </div>
            </div>
          </Slip>

          <Slip tape="sage">
            <SlipHead title="Zutaten" meta={`${rows.filter((r) => r.name.trim()).length}/60`} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
              <div className="rc-row" style={{ font: 'var(--type-caption)', color: 'var(--ink-3)' }}>
                <span>Zutat</span>
                <span>Menge</span>
                <span>Einheit</span>
                <span />
              </div>
              {rows.map((r) => (
                <div key={r.key} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div className="rc-row">
                    <input className="hd-input" value={r.name} maxLength={60} placeholder="Gruyère" aria-label="Zutat" onChange={(e) => setRow(r.key, { name: e.target.value })} />
                    <input className="hd-input" value={r.amount} inputMode="decimal" placeholder="400" aria-label="Menge" onChange={(e) => setRow(r.key, { amount: e.target.value })} />
                    <input className="hd-input" value={r.unit} maxLength={16} list="rc-units" placeholder="g" aria-label="Einheit" onChange={(e) => setRow(r.key, { unit: e.target.value })} />
                    <button type="button" className="rc-x" aria-label="Zutat entfernen" onClick={() => setRows((rs) => (rs.length > 1 ? rs.filter((x) => x.key !== r.key) : [newRow()]))}>
                      ×
                    </button>
                  </div>
                  {showGroups && (
                    <div className="rc-row rc-row--group">
                      <input
                        className="hd-input"
                        value={r.group}
                        maxLength={40}
                        list="rc-groups"
                        placeholder="Einkaufsgruppe, z. B. Kühlregal"
                        aria-label="Einkaufsgruppe"
                        onChange={(e) => setRow(r.key, { group: e.target.value })}
                        style={{ font: 'var(--type-meta)' }}
                      />
                      <span />
                    </div>
                  )}
                </div>
              ))}
              <datalist id="rc-units">
                {UNITS.map((u) => (
                  <option key={u} value={u} />
                ))}
              </datalist>
              <datalist id="rc-groups">
                {GROUPS.map((g) => (
                  <option key={g} value={g} />
                ))}
              </datalist>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 4 }}>
                <Button size="sm" disabled={rows.length >= 60} onClick={() => setRows((rs) => [...rs, newRow()])}>
                  + Zutat
                </Button>
                <Checkbox plain label="Einkaufsgruppen" checked={showGroups} onChange={setShowGroups} />
              </div>
              <div className="rc-hint" style={{ font: 'var(--type-caption)' }}>
                Ohne Gruppe landen die Zutaten auf der Einkaufsliste unter dem Rezepttitel.
              </div>
            </div>
          </Slip>

          <Slip>
            <SlipHead title="Zubereitung" meta="optional" />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
              {steps.map((s, i) => (
                <div key={s.key} className="rc-step-row">
                  <span>{i + 1}</span>
                  <textarea
                    className="hd-input rc-textarea"
                    rows={2}
                    maxLength={600}
                    value={s.text}
                    aria-label={`Schritt ${i + 1}`}
                    placeholder={i === 0 ? 'Knoblauch halbieren und das Caquelon damit ausreiben.' : 'Nächster Schritt…'}
                    onChange={(e) => setStep(s.key, e.target.value)}
                  />
                  <button type="button" className="rc-x" aria-label="Schritt entfernen" onClick={() => setSteps((ss) => (ss.length > 1 ? ss.filter((x) => x.key !== s.key) : [newStep()]))}>
                    ×
                  </button>
                </div>
              ))}
              <div>
                <Button size="sm" disabled={steps.length >= 40} onClick={() => setSteps((ss) => [...ss, newStep()])}>
                  + Schritt
                </Button>
              </div>
            </div>
          </Slip>

          <ErrorText>{error}</ErrorText>
          <ButtonRow>
            <Button type="submit" variant="primary" disabled={busy || !title.trim()}>
              {existing ? 'Speichern' : 'Rezept speichern'}
            </Button>
            <Button variant="ghost" onClick={() => navigate(back)}>
              Abbrechen
            </Button>
          </ButtonRow>
          <div style={{ height: 24 }} />
        </Stack>
      </form>
    </SubpageLayout>
  )
}
