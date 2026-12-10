// EINKAUF — shared shopping list ("Herda App v4 DE": EINKAUF block).
import { useState, type CSSProperties, type FormEvent } from 'react'
import { useMutation, useQuery } from 'convex/react'
import { ConvexError } from 'convex/values'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { TripModuleLayout } from '../components/layouts'
import { Avatar, Button, Checkbox, ErrorText, Input, Loading, Placeholder, ProgressBar, Sheet, Slip, SlipHead } from '../components/ui'
import { useTrip } from '../lib/session'
import { quoted, useUndoDelete } from '../lib/undo'
import { AddToGroceriesForm, RecipePicker } from './recipes/shared'

const FALLBACK_GROUP = 'Sonstiges'

function errText(e: unknown) {
  return e instanceof ConvexError ? String(e.data) : 'Das hat nicht geklappt. Versuch es nochmal.'
}

const removeButton: CSSProperties = { padding: '2px 8px', flex: 'none', color: 'var(--ink-3)' }

export default function GroceriesPage() {
  return (
    <TripModuleLayout module="groceries" title="Einkauf" sub="Abhaken, sobald es im Auto ist.">
      <Groceries />
    </TripModuleLayout>
  )
}

function Groceries() {
  const trip = useTrip()
  const allGroups = useQuery(api.groceries.list, { tripId: trip.id })
  const { remove: undoable, isHidden } = useUndoDelete()
  const add = useMutation(api.groceries.add)
  const toggleDone = useMutation(api.groceries.toggleDone)
  const remove = useMutation(api.groceries.remove)
  const addGroup = useMutation(api.groceries.addGroup)
  const removeGroup = useMutation(api.groceries.removeGroup)

  const [addingGroup, setAddingGroup] = useState(false)
  const [error, setError] = useState('')
  const [recipeSheet, setRecipeSheet] = useState(false)
  const readOnly = trip.archived

  if (allGroups === undefined) return <Loading />
  const groups = allGroups
    .filter((g) => !isHidden(groupKey(g.name)))
    .map((g) => ({ ...g, items: g.items.filter((i) => !isHidden(i.id)) }))
  // Empty list: offer one category to type into right away (stored with its first item).
  const showFallback = groups.length === 0 && !readOnly
  if (showFallback) groups.push({ name: FALLBACK_GROUP, items: [] })
  const items = groups.flatMap((g) => g.items)

  const done = items.filter((i) => i.done).length
  const total = items.length

  const run = (p: Promise<unknown>) => {
    setError('')
    p.catch((e: unknown) => setError(errText(e)))
  }

  const deleteGroup = (g: string, count: number) => {
    const what = count > 0 ? ` mit ${count} ${count === 1 ? 'Artikel' : 'Artikeln'}` : ''
    undoable({ message: `${quoted(g)}${what} gelöscht`, hide: groupKey(g), commit: () => removeGroup({ tripId: trip.id, group: g }) })
  }

  return (
    <>
      <div style={{ padding: '14px 20px 0', display: 'flex', alignItems: 'center', gap: 12 }}>
        <ProgressBar value={total ? done / total : 0} style={{ flex: 1 }} />
        <span style={{ font: '600 13px var(--font-ui)' }}>
          {done}/{total}
        </span>
      </div>
      {recipeSheet && !readOnly && <FromRecipeSheet tripId={trip.id} onClose={() => setRecipeSheet(false)} />}
      <div style={{ padding: '16px 16px 0', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <ErrorText>{error}</ErrorText>
        {groups.length === 0 && <Placeholder>Die Einkaufsliste ist leer.</Placeholder>}
        {groups.map(({ name: g, items: list }) => {
          return (
            <Slip key={g}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <SlipHead title={g} meta={list.length ? `${list.filter((i) => i.done).length}/${list.length}` : undefined} />
                </div>
                {!readOnly && !showFallback && (
                  <button
                    type="button"
                    className="hd-btn hd-btn--ghost hd-btn--sm"
                    style={removeButton}
                    aria-label={`Kategorie ${g} löschen`}
                    onClick={() => deleteGroup(g, list.length)}
                  >
                    ×
                  </button>
                )}
              </div>
              {list.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
                  {list.map((it) => (
                    <div key={it.id} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <Checkbox
                          label={it.name}
                          checked={it.done}
                          disabled={readOnly}
                          who={it.checkedBy && (
                            <span title={`Abgehakt von ${it.checkedBy.name}`} style={{ display: 'inline-flex' }}>
                              <Avatar person={it.checkedBy} size="sm" />
                            </span>
                          )}
                          onChange={() => run(toggleDone({ itemId: it.id }))}
                        />
                      </div>
                      {!readOnly && (
                        <button
                          type="button"
                          className="hd-btn hd-btn--ghost hd-btn--sm"
                          style={removeButton}
                          aria-label={`${it.name} entfernen`}
                          onClick={() => undoable({ message: `${quoted(it.name)} gelöscht`, hide: it.id, commit: () => remove({ itemId: it.id }) })}
                        >
                          ×
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {!readOnly && <AddRow placeholder="Artikel hinzufügen…" onAdd={(name) => add({ tripId: trip.id, group: g, name })} onError={setError} />}
            </Slip>
          )
        })}
        {!readOnly &&
          (addingGroup ? (
            <Slip>
              <SlipHead title="Neue Kategorie" />
              <AddRow
                placeholder="z.B. Getränke, Frühstück, Grillen…"
                label="Anlegen"
                onAdd={async (name) => {
                  await addGroup({ tripId: trip.id, name })
                  setAddingGroup(false)
                }}
                onCancel={() => setAddingGroup(false)}
                onError={setError}
              />
            </Slip>
          ) : (
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              <button type="button" className="hd-btn hd-btn--ghost hd-btn--sm" onClick={() => setAddingGroup(true)}>
                + Kategorie hinzufügen
              </button>
              <button type="button" className="hd-btn hd-btn--ghost hd-btn--sm" onClick={() => setRecipeSheet(true)}>
                + Aus Rezept
              </button>
            </div>
          ))}
      </div>
    </>
  )
}

/** Undo key for hiding a whole category. */
const groupKey = (g: string) => `group:${g}`

function AddRow({ placeholder, label = 'Hinzufügen', onAdd, onCancel, onError }: {
  placeholder: string
  label?: string
  onAdd: (name: string) => Promise<unknown>
  onCancel?: () => void
  onError: (msg: string) => void
}) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const name = text.trim()
    if (!name) return
    setBusy(true)
    onError('')
    try {
      await onAdd(name)
      setText('')
    } catch (err) {
      onError(errText(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={submit} style={{ display: 'flex', gap: 8, marginTop: 12 }}>
      <Input value={text} onChange={setText} placeholder={placeholder} style={{ flex: 1, minWidth: 0, padding: '7px 12px' }} />
      <Button type="submit" size="sm" disabled={busy || !text.trim()}>
        {label}
      </Button>
      {onCancel && (
        <Button variant="ghost" size="sm" onClick={onCancel}>
          Abbrechen
        </Button>
      )}
    </form>
  )
}

/** "Aus Rezept": pick a recipe, set servings, tick ingredients → recipes.addToGroceries. */
function FromRecipeSheet({ tripId, onClose }: { tripId: Id<'trips'>; onClose: () => void }) {
  const [recipeId, setRecipeId] = useState<Id<'recipes'> | null>(null)
  const recipe = useQuery(api.recipes.get, recipeId ? { recipeId } : 'skip')

  if (recipeId === null) {
    return (
      <Sheet title="Aus Rezept" onClose={onClose}>
        <RecipePicker onPick={setRecipeId} />
      </Sheet>
    )
  }
  return (
    <Sheet title={recipe?.title ?? 'Aus Rezept'} onClose={onClose}>
      <div>
        <Button variant="ghost" size="sm" onClick={() => setRecipeId(null)}>
          Anderes Rezept
        </Button>
      </div>
      {recipe === undefined ? (
        <Loading />
      ) : recipe === null ? (
        <ErrorText>Rezept nicht gefunden.</ErrorText>
      ) : (
        <AddToGroceriesForm key={recipe.id} recipe={recipe} tripId={tripId} onAdded={onClose} />
      )}
    </Sheet>
  )
}
