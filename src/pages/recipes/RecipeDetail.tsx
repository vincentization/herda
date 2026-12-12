// Rezept detail: servings stepper (live scaling), ingredients, steps, "Zur Einkaufsliste".
import { useState } from 'react'
import { useMutation, useQuery } from 'convex/react'
import { useNavigate, useParams } from 'react-router'
import { api } from '../../../convex/_generated/api'
import { ingredientAmountText } from '../../../convex/lib/recipeFormat'
import { SubpageLayout } from '../../components/layouts'
import { Avatar, Button, ButtonRow, EditButton, ErrorText, Loading, Sheet, Slip, SlipHead, Stack } from '../../components/ui'
import { useSession } from '../../lib/session'
import { quoted, useUndoDelete } from '../../lib/undo'
import { AddToGroceriesForm, ServingsStepper } from './shared'
import { errText, portions, type RecipeDetail } from './util'

export default function RecipeDetailScreen() {
  const { recipeId = '' } = useParams()
  const recipe = useQuery(api.recipes.get, { recipeId })

  if (recipe === undefined) {
    return (
      <SubpageLayout back="/extras/rezepte" backLabel="Herdenrezepte" title="Rezept">
        <Loading />
      </SubpageLayout>
    )
  }
  if (recipe === null) {
    return (
      <SubpageLayout back="/extras/rezepte" backLabel="Herdenrezepte" title="Nicht gefunden">
        <Stack>
          <Slip callout>
            <div className="rc-hint">Dieses Rezept gibt es nicht mehr, oder es gehört zu einer Reise, bei der du nicht dabei bist.</div>
          </Slip>
        </Stack>
      </SubpageLayout>
    )
  }
  return <Detail key={recipe.id} recipe={recipe} />
}

function Detail({ recipe }: { recipe: RecipeDetail }) {
  const { trip } = useSession()
  const navigate = useNavigate()
  const remove = useMutation(api.recipes.remove)
  const duplicate = useMutation(api.recipes.duplicate)
  const [servings, setServings] = useState(recipe.servings)
  const [sheet, setSheet] = useState(false)
  const [added, setAdded] = useState<number | null>(null)
  const { remove: undoable } = useUndoDelete()
  const [error, setError] = useState('')

  const writableTrip = trip !== null && !trip.archived ? trip : null
  const groceriesOn = writableTrip !== null && writableTrip.modules.groceries
  const groceryHint = !trip
    ? 'Für die Einkaufsliste brauchst du eine aktive Reise.'
    : trip.archived
      ? 'Die aktive Reise ist vorbei. Ihre Einkaufsliste ist nur lesbar.'
      : !trip.modules.groceries
        ? 'Die Einkaufsliste ist bei dieser Reise ausgeschaltet.'
        : null

  // Ingredient groups in first-appearance order (ungrouped first).
  const groups: Array<{ name: string | null; items: RecipeDetail['ingredients'] }> = []
  for (const ing of recipe.ingredients) {
    const g = groups.find((x) => x.name === ing.group)
    if (g) g.items.push(ing)
    else groups.push({ name: ing.group, items: [ing] })
  }
  groups.sort((a, b) => Number(a.name !== null) - Number(b.name !== null))
  const showGroupLabels = groups.length > 1 || groups[0]?.name != null

  const doDelete = () => {
    undoable({ message: `Rezept ${quoted(recipe.title)} gelöscht`, hide: recipe.id, commit: () => remove({ recipeId: recipe.id }) })
    navigate('/extras/rezepte', { replace: true })
  }

  const doDuplicate = async () => {
    if (!writableTrip) return
    setError('')
    try {
      const id = await duplicate({ recipeId: recipe.id, tripId: writableTrip.id })
      navigate(`/extras/rezepte/${id}/bearbeiten`)
    } catch (e) {
      setError(errText(e))
    }
  }

  const meta = [recipe.category, recipe.tripName && `aus ${recipe.tripName}`].filter(Boolean).join(' · ')

  return (
    <SubpageLayout back="/extras/rezepte" backLabel="Herdenrezepte" eyebrow={recipe.category ?? undefined} title={recipe.title}
      action={recipe.canEdit ? <EditButton glass onClick={() => navigate(`/extras/rezepte/${recipe.id}/bearbeiten`)} /> : undefined}
    >
      <div style={{ padding: '10px 20px 0', display: 'flex', alignItems: 'center', gap: 8 }}>
        {recipe.createdBy && <Avatar person={recipe.createdBy} size="sm" />}
        <span className="rc-hint">
          {recipe.createdBy ? (recipe.createdByMe ? 'Von dir' : `Von ${recipe.createdBy.name}`) : 'Unbekannt'}
          {meta && ` · ${meta}`}
        </span>
      </div>
      {recipe.description && (
        <div style={{ padding: '10px 20px 0', font: 'var(--type-body-s)', color: 'var(--ink-2)', whiteSpace: 'pre-wrap' }}>{recipe.description}</div>
      )}

      <Stack>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <span className="rc-hint">Basis: {portions(recipe.servings)}</span>
          <ServingsStepper value={servings} onChange={setServings} />
        </div>

        <Slip tape="sage">
          <SlipHead title="Zutaten" meta={recipe.ingredients.length || undefined} />
          {recipe.ingredients.length === 0 ? (
            <div className="rc-hint" style={{ marginTop: 10 }}>Noch keine Zutaten erfasst.</div>
          ) : (
            groups.map((g) => (
              <div key={g.name ?? ''}>
                {showGroupLabels && <div className="rc-group-label">{g.name ?? 'Allgemein'}</div>}
                <ul className="rc-ingredients" style={showGroupLabels ? { marginTop: 2 } : undefined}>
                  {g.items.map((ing, i) => (
                    <li key={i}>
                      <span className="rc-amount">{ingredientAmountText(ing, servings, recipe.servings) || '–'}</span>
                      <span>{ing.name}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}
        </Slip>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <Button variant="primary" disabled={!groceriesOn || recipe.ingredients.length === 0} onClick={() => { setAdded(null); setSheet(true) }} style={{ justifyContent: 'center' }}>
            Zur Einkaufsliste
          </Button>
          {groceryHint && <div className="rc-hint" style={{ padding: '0 4px' }}>{groceryHint}</div>}
        </div>

        {recipe.steps.length > 0 && (
          <Slip>
            <SlipHead title="Zubereitung" meta={`${recipe.steps.length} Schritte`} />
            <ol className="rc-steps">
              {recipe.steps.map((s, i) => (
                <li key={i}>
                  <span style={{ whiteSpace: 'pre-wrap', paddingTop: 3 }}>{s}</span>
                </li>
              ))}
            </ol>
          </Slip>
        )}

        <ErrorText>{error}</ErrorText>
        <ButtonRow>
          {writableTrip && <Button onClick={() => void doDuplicate()}>Kopieren</Button>}
          {recipe.canEdit && (
            <Button variant="ghost" onClick={doDelete}>
              Löschen
            </Button>
          )}
        </ButtonRow>
        <div style={{ height: 24 }} />
      </Stack>

      {sheet && writableTrip && (
        <Sheet title={added === null ? 'Zur Einkaufsliste' : 'Erledigt'} onClose={() => setSheet(false)}>
          {added === null ? (
            <>
              <div className="rc-hint" style={{ padding: '0 4px' }}>
                {recipe.title} → Einkauf «{writableTrip.short || writableTrip.name}»
              </div>
              <AddToGroceriesForm recipe={recipe} tripId={writableTrip.id} initialServings={servings} onAdded={setAdded} />
            </>
          ) : (
            <>
              <Slip callout>
                <div style={{ font: 'var(--type-display-xs)' }}>
                  {added === 1 ? '1 Zutat' : `${added} Zutaten`} auf der Einkaufsliste
                </div>
                <div className="rc-hint" style={{ marginTop: 4 }}>
                  Jetzt kann sie jemand übernehmen.
                </div>
              </Slip>
              <ButtonRow>
                <Button variant="primary" onClick={() => navigate('/einkauf')}>
                  Zur Einkaufsliste
                </Button>
                <Button onClick={() => setSheet(false)}>Hier bleiben</Button>
              </ButtonRow>
            </>
          )}
        </Sheet>
      )}
    </SubpageLayout>
  )
}
