// WER BRINGT WAS MIT — categories with things; anyone can claim, several people per thing.
import { useState, type CSSProperties, type FormEvent } from 'react'
import { useMutation, useQuery } from 'convex/react'
import { ConvexError } from 'convex/values'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { TripModuleLayout } from '../components/layouts'
import { Avatar, Button, ErrorText, Input, Loading, Placeholder, Slip, SlipHead } from '../components/ui'
import { useTrip } from '../lib/session'
import { quoted, useUndoDelete } from '../lib/undo'

function errText(e: unknown) {
  return e instanceof ConvexError ? String(e.data) : 'Das hat nicht geklappt. Versuch es nochmal.'
}

const removeStyle: CSSProperties = { padding: '2px 8px', flex: 'none', color: 'var(--ink-3)' }

export default function BringPage() {
  return (
    <TripModuleLayout module="packing" title="Wer bringt was mit" sub="Leg Kategorien an und sag, was du mitbringst.">
      <Bring />
    </TripModuleLayout>
  )
}

function Bring() {
  const trip = useTrip()
  const allCategories = useQuery(api.bring.list, { tripId: trip.id })
  const { remove: undoable, isHidden } = useUndoDelete()
  const addCategory = useMutation(api.bring.addCategory)
  const removeCategory = useMutation(api.bring.removeCategory)
  const addItem = useMutation(api.bring.addItem)
  const removeItem = useMutation(api.bring.removeItem)
  const toggleClaim = useMutation(api.bring.toggleClaim)
  const [error, setError] = useState('')
  const [addingCategory, setAddingCategory] = useState(false)
  const readOnly = trip.archived

  if (allCategories === undefined) return <Loading />
  const categories = allCategories
    .filter((c) => !isHidden(c.id))
    .map((c) => ({ ...c, items: c.items.filter((i) => !isHidden(i.id)) }))

  const run = (p: Promise<unknown>) => {
    setError('')
    p.catch((e: unknown) => setError(errText(e)))
  }

  const deleteCategory = (id: Id<'bringCategories'>, name: string, count: number) => {
    const what = count > 0 ? ` mit ${count} ${count === 1 ? 'Ding' : 'Dingen'}` : ''
    undoable({ message: `${quoted(name)}${what} gelöscht`, hide: id, commit: () => removeCategory({ categoryId: id }) })
  }

  return (
    <div style={{ padding: '16px 16px 0', display: 'flex', flexDirection: 'column', gap: 14 }}>
      <ErrorText>{error}</ErrorText>
      {categories.length === 0 && <Placeholder>Noch keine Kategorien. Leg unten die erste an, z.B. „Küche" oder „Spiele".</Placeholder>}
      {categories.map((cat) => {
        const open = cat.items.filter((i) => i.claimers.length === 0).length
        return (
          <Slip key={cat.id}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <SlipHead
                  title={cat.name}
                  meta={cat.items.length === 0 ? undefined : open ? `${open} offen` : 'Alles vergeben'}
                  alert={open > 0}
                />
              </div>
              {!readOnly && (
                <button
                  type="button"
                  className="hd-btn hd-btn--ghost hd-btn--sm"
                  style={removeStyle}
                  aria-label={`Kategorie ${cat.name} löschen`}
                  onClick={() => deleteCategory(cat.id, cat.name, cat.items.length)}
                >
                  ×
                </button>
              )}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
              {cat.items.map((it) => (
                <div key={it.id} style={{ display: 'flex', alignItems: 'center', gap: 8, font: 'var(--type-body-s)' }}>
                  <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{it.name}</span>
                  {it.claimers.length > 0 && (
                    <span style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 3, flex: 'none', maxWidth: '45%' }}>
                      {it.claimers.map((p) => (
                        <span key={p.id} title={p.name}>
                          <Avatar person={p} size="sm" />
                        </span>
                      ))}
                    </span>
                  )}
                  {!readOnly && (
                    <Button
                      size="sm"
                      variant={it.claimedByMe ? 'ghost' : 'secondary'}
                      style={{ flex: 'none' }}
                      onClick={() => run(toggleClaim({ itemId: it.id }))}
                    >
                      {it.claimedByMe ? 'Doch nicht' : 'Bring ich'}
                    </Button>
                  )}
                  {!readOnly && (
                    <button
                      type="button"
                      className="hd-btn hd-btn--ghost hd-btn--sm"
                      style={removeStyle}
                      aria-label={`${it.name} entfernen`}
                      onClick={() => undoable({ message: `${quoted(it.name)} gelöscht`, hide: it.id, commit: () => removeItem({ itemId: it.id }) })}
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>
            {!readOnly && <AddRow placeholder="Ding hinzufügen…" onAdd={(name) => addItem({ categoryId: cat.id, name })} onError={setError} />}
          </Slip>
        )
      })}
      {!readOnly &&
        (addingCategory ? (
          <Slip>
            <SlipHead title="Neue Kategorie" />
            <AddRow
              placeholder="z.B. Küche, Spiele, Musik…"
              label="Anlegen"
              onAdd={async (name) => {
                await addCategory({ tripId: trip.id, name })
                setAddingCategory(false)
              }}
              onCancel={() => setAddingCategory(false)}
              onError={setError}
            />
          </Slip>
        ) : (
          <button type="button" className="hd-btn hd-btn--ghost hd-btn--sm" style={{ alignSelf: 'flex-start' }} onClick={() => setAddingCategory(true)}>
            + Kategorie hinzufügen
          </button>
        ))}
    </div>
  )
}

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
