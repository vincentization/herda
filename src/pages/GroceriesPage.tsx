// EINKAUF — shared shopping list ("Herda App v4 DE": EINKAUF block).
import { useState, type CSSProperties, type FormEvent, type MouseEvent, type ReactNode } from 'react'
import { useMutation, useQuery } from 'convex/react'
import { ConvexError } from 'convex/values'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { TripModuleLayout } from '../components/layouts'
import { Button, Checkbox, Chip, ChipRow, ErrorText, Input, Loading, ProgressBar, Slip, SlipHead } from '../components/ui'
import { useTrip } from '../lib/session'

const FALLBACK_GROUP = 'Sonstiges'

function errText(e: unknown) {
  return e instanceof ConvexError ? String(e.data) : 'Das hat nicht geklappt. Versuch es nochmal.'
}

/** The `who` text as a tappable text button (keeps the design's look). */
const textButton: CSSProperties = { background: 'none', border: 0, padding: 0, font: 'inherit', color: 'inherit', cursor: 'pointer' }
const removeButton: CSSProperties = { padding: '2px 8px', flex: 'none', color: 'var(--ink-3)' }

export default function GroceriesPage() {
  return (
    <TripModuleLayout module="groceries" title="Einkauf" sub="Übernimm, was du kaufst. Abhaken, sobald es im Auto ist.">
      <Groceries />
    </TripModuleLayout>
  )
}

function Groceries() {
  const trip = useTrip()
  const items = useQuery(api.groceries.list, { tripId: trip.id })
  const add = useMutation(api.groceries.add)
  const toggleDone = useMutation(api.groceries.toggleDone)
  const claim = useMutation(api.groceries.claim)
  const unclaim = useMutation(api.groceries.unclaim)
  const remove = useMutation(api.groceries.remove)

  const [text, setText] = useState('')
  const [groupMode, setGroupMode] = useState(false)
  const [picked, setPicked] = useState<string | null>(null)
  const [newGroups, setNewGroups] = useState<string[]>([])
  const [error, setError] = useState('')
  const readOnly = trip.archived

  if (items === undefined) return <Loading />

  // Groups in first-created order (items come back in creation order).
  const groupNames: string[] = []
  for (const it of items) if (!groupNames.includes(it.group)) groupNames.push(it.group)
  const chipGroups = [...groupNames, ...newGroups.filter((g) => !groupNames.includes(g))]
  const group = picked && chipGroups.includes(picked) ? picked : (chipGroups[0] ?? FALLBACK_GROUP)

  const done = items.filter((i) => i.done).length
  const total = items.length

  const run = (p: Promise<unknown>) => {
    setError('')
    p.catch((e: unknown) => setError(errText(e)))
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const value = text.trim()
    if (!value) return
    if (groupMode) {
      if (!chipGroups.includes(value)) setNewGroups((g) => [...g, value])
      setPicked(value)
      setGroupMode(false)
      setText('')
      return
    }
    setError('')
    try {
      await add({ tripId: trip.id, group, name: value })
      setPicked(group)
      setText('')
    } catch (err) {
      setError(errText(err))
    }
  }

  const onWho = (e: MouseEvent, fn: () => Promise<unknown>) => {
    e.preventDefault()
    e.stopPropagation()
    run(fn())
  }

  return (
    <>
      <div style={{ padding: '14px 20px 0', display: 'flex', alignItems: 'center', gap: 12 }}>
        <ProgressBar value={total ? done / total : 0} style={{ flex: 1 }} />
        <span style={{ font: '600 13px var(--font-ui)' }}>
          {done}/{total}
        </span>
      </div>
      {!readOnly && (
        <>
          <form onSubmit={submit} style={{ padding: '14px 16px 0', display: 'flex', gap: 8 }}>
            <Input
              value={text}
              onChange={setText}
              placeholder={groupMode ? 'Neue Gruppe…' : 'Artikel hinzufügen…'}
              style={{ flex: 1 }}
            />
            <Button type="submit" variant="primary" disabled={!text.trim()}>
              {groupMode ? 'Anlegen' : 'Hinzufügen'}
            </Button>
          </form>
          <ChipRow style={{ padding: '10px 16px 0' }}>
            {(chipGroups.length ? chipGroups : [FALLBACK_GROUP]).map((g) => (
              <Chip key={g} tone={!groupMode && g === group ? 'accent' : 'default'} onClick={() => { setPicked(g); setGroupMode(false) }} style={{ flex: 'none' }}>
                {g}
              </Chip>
            ))}
            <Chip tone={groupMode ? 'accent' : 'quiet'} onClick={() => { setGroupMode(!groupMode); setText('') }} style={{ flex: 'none' }}>
              + Gruppe
            </Chip>
          </ChipRow>
        </>
      )}
      {error && <div style={{ padding: '10px 20px 0' }}><ErrorText>{error}</ErrorText></div>}
      <div style={{ padding: '16px 16px 0', display: 'flex', flexDirection: 'column', gap: 14 }}>
        {groupNames.map((g) => {
          const list = items.filter((i) => i.group === g)
          return (
            <Slip key={g}>
              <SlipHead title={g} meta={`${list.filter((i) => i.claimedBy).length}/${list.length} vergeben`} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
                {list.map((it) => {
                  const whoText = it.claimedBy ? (it.claimedByMe ? 'Du' : it.claimedBy.name) : 'Übernehmen'
                  let who: ReactNode = whoText
                  if (!readOnly && !it.claimedBy) {
                    who = (
                      <button type="button" style={textButton} onClick={(e) => onWho(e, () => claim({ itemId: it.id }))}>
                        Übernehmen
                      </button>
                    )
                  } else if (!readOnly && it.claimedByMe && !it.done) {
                    who = (
                      <button type="button" style={textButton} title="Nicht mehr übernehmen" onClick={(e) => onWho(e, () => unclaim({ itemId: it.id }))}>
                        Du
                      </button>
                    )
                  }
                  return (
                    <div key={it.id} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <Checkbox
                          label={it.name}
                          checked={it.done}
                          disabled={readOnly}
                          who={who}
                          whoColor={it.claimedBy ? 'var(--ink-2)' : 'var(--terracotta-ink)'}
                          onChange={() => run(toggleDone({ itemId: it.id }))}
                        />
                      </div>
                      {!readOnly && <RemoveButton id={it.id} onRemove={(id) => run(remove({ itemId: id }))} />}
                    </div>
                  )
                })}
              </div>
            </Slip>
          )
        })}
      </div>
    </>
  )
}

function RemoveButton({ id, onRemove }: { id: Id<'groceryItems'>; onRemove: (id: Id<'groceryItems'>) => void }) {
  return (
    <button type="button" className="hd-btn hd-btn--ghost hd-btn--sm" style={removeButton} aria-label="Entfernen" onClick={() => onRemove(id)}>
      ×
    </button>
  )
}
