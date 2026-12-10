// Shared pieces of the Rezepte feature (also used by GroceriesPage → "Aus Rezept").
import { useMemo, useState } from 'react'
import { useMutation, useQuery } from 'convex/react'
import { api } from '../../../convex/_generated/api'
import type { Id } from '../../../convex/_generated/dataModel'
import { Avatar, Button, Checkbox, ErrorText, Input, Loading, Slip } from '../../components/ui'
import { MAX_SERVINGS, errText, filterRecipes, ingredientLabel, portions, type RecipeDetail, type RecipeSummary } from './util'
import { useUndoDelete } from '../../lib/undo'
import './recipes.css'

/** − 4 Portionen + */
export function ServingsStepper({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <span className="rc-stepper">
      <button type="button" aria-label="Weniger Portionen" disabled={value <= 1} onClick={() => onChange(Math.max(1, value - 1))}>
        −
      </button>
      <span className="rc-stepper__value" aria-live="polite">
        {portions(value)}
      </span>
      <button type="button" aria-label="Mehr Portionen" disabled={value >= MAX_SERVINGS} onClick={() => onChange(Math.min(MAX_SERVINGS, value + 1))}>
        +
      </button>
    </span>
  )
}

/** Recipe slip in lists: title, category · servings, creator avatar. */
export function RecipeCard({ recipe, onClick }: { recipe: RecipeSummary; onClick: () => void }) {
  const meta = [recipe.category, portions(recipe.servings), `${recipe.ingredientCount} Zutaten`].filter(Boolean).join(' · ')
  return (
    <Slip onClick={onClick}>
      <div className="rc-card">
        <div className="rc-card__body">
          <div className="rc-card__title">{recipe.title}</div>
          <div className="rc-card__meta">{meta}</div>
        </div>
        {recipe.createdBy && <Avatar person={recipe.createdBy} size="sm" />}
      </div>
    </Slip>
  )
}

/**
 * Body of the "Zur Einkaufsliste" sheet: servings + ingredient checkboxes.
 * Calls recipes.addToGroceries for `tripId`, then reports the count via onAdded.
 */
export function AddToGroceriesForm({
  recipe,
  tripId,
  initialServings,
  onAdded,
}: {
  recipe: RecipeDetail
  tripId: Id<'trips'>
  initialServings?: number
  onAdded: (count: number) => void
}) {
  const addToGroceries = useMutation(api.recipes.addToGroceries)
  const [servings, setServings] = useState(initialServings ?? recipe.servings)
  const [selected, setSelected] = useState<Set<number>>(() => new Set(recipe.ingredients.map((_, i) => i)))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (recipe.ingredients.length === 0) {
    return <div className="rc-hint" style={{ padding: '4px' }}>Dieses Rezept hat noch keine Zutaten.</div>
  }

  const allOn = selected.size === recipe.ingredients.length
  const toggle = (i: number) =>
    setSelected((s) => {
      const next = new Set(s)
      if (next.has(i)) next.delete(i)
      else next.add(i)
      return next
    })

  const submit = async () => {
    setError('')
    setBusy(true)
    try {
      const count = await addToGroceries({ recipeId: recipe.id, tripId, servings, ingredientIndexes: [...selected] })
      onAdded(count)
    } catch (e) {
      setError(errText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '4px 4px 0' }}>
        <span className="rc-hint">Für wie viele?</span>
        <ServingsStepper value={servings} onChange={setServings} />
      </div>
      <Slip>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="hd-eyebrow">Zutaten</span>
          <button
            type="button"
            className="text-button"
            style={{ font: 'var(--type-label)', color: 'var(--terracotta-ink)' }}
            onClick={() => setSelected(allOn ? new Set() : new Set(recipe.ingredients.map((_, i) => i)))}
          >
            {allOn ? 'Keine' : 'Alle'}
          </button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
          {recipe.ingredients.map((ing, i) => (
            <Checkbox
              key={i}
              plain
              label={ingredientLabel(ing, servings, recipe.servings)}
              who={ing.group ?? undefined}
              whoColor="var(--ink-3)"
              checked={selected.has(i)}
              onChange={() => toggle(i)}
            />
          ))}
        </div>
      </Slip>
      <ErrorText>{error}</ErrorText>
      <Button variant="primary" disabled={busy || selected.size === 0} onClick={() => void submit()} style={{ justifyContent: 'center' }}>
        {selected.size === 1 ? '1 Zutat hinzufügen' : `${selected.size} Zutaten hinzufügen`}
      </Button>
    </>
  )
}

/** Searchable recipe picker (Einkauf → "Aus Rezept"). */
export function RecipePicker({ onPick }: { onPick: (id: Id<'recipes'>) => void }) {
  const all = useQuery(api.recipes.list)
  const { isHidden } = useUndoDelete()
  const recipes = all?.filter((r) => !isHidden(r.id))
  const [search, setSearch] = useState('')
  const shown = useMemo(() => filterRecipes(recipes ?? [], search, null), [recipes, search])

  if (recipes === undefined) return <Loading />
  if (recipes.length === 0) {
    return (
      <div className="rc-hint" style={{ padding: '4px' }}>
        Noch keine Rezepte. Erfasse eins unter Extras → Herdenrezepte.
      </div>
    )
  }
  return (
    <>
      <Input value={search} onChange={setSearch} placeholder="Rezept suchen…" />
      {shown.length === 0 && <div className="rc-hint" style={{ padding: '4px' }}>Nichts gefunden.</div>}
      {shown.map((r) => (
        <RecipeCard key={r.id} recipe={r} onClick={() => onPick(r.id)} />
      ))}
    </>
  )
}

