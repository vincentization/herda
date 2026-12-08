// PACKLISTE — personal bag + "Bringt jemand mit" ("Herda App v4 DE": PACKLISTE block).
import { useState, type CSSProperties, type FormEvent } from 'react'
import { useMutation, useQuery } from 'convex/react'
import { ConvexError } from 'convex/values'
import { api } from '../../convex/_generated/api'
import { TripModuleLayout } from '../components/layouts'
import { Button, Checkbox, ErrorText, Input, Loading, Slip, SlipHead } from '../components/ui'
import { useTrip } from '../lib/session'

function errText(e: unknown) {
  return e instanceof ConvexError ? String(e.data) : 'Das hat nicht geklappt. Versuch es nochmal.'
}

const removeStyle: CSSProperties = { padding: '2px 8px', flex: 'none', color: 'var(--ink-3)' }

export default function PackingPage() {
  return (
    <TripModuleLayout module="packing" title="Packliste" sub="Deine Liste und was die Herde gemeinsam mitbringt.">
      <Packing />
    </TripModuleLayout>
  )
}

function Packing() {
  const trip = useTrip()
  const data = useQuery(api.packing.list, { tripId: trip.id })
  const addPersonal = useMutation(api.packing.addPersonal)
  const togglePersonal = useMutation(api.packing.togglePersonal)
  const addGroup = useMutation(api.packing.addGroup)
  const claimGroup = useMutation(api.packing.claimGroup)
  const unclaimGroup = useMutation(api.packing.unclaimGroup)
  const remove = useMutation(api.packing.remove)
  const [error, setError] = useState('')
  const readOnly = trip.archived

  if (data === undefined) return <Loading />

  const run = (p: Promise<unknown>) => {
    setError('')
    p.catch((e: unknown) => setError(errText(e)))
  }

  const { mine, group } = data
  const packed = mine.filter((i) => i.done).length
  const open = group.filter((i) => !i.claimedBy).length

  const removeBtn = (id: (typeof mine)[number]['id']) =>
    readOnly ? null : (
      <button type="button" className="hd-btn hd-btn--ghost hd-btn--sm" style={removeStyle} aria-label="Entfernen" onClick={() => run(remove({ itemId: id }))}>
        ×
      </button>
    )

  return (
    <div style={{ padding: '16px 16px 0', display: 'flex', flexDirection: 'column', gap: 14 }}>
      <ErrorText>{error}</ErrorText>
      <Slip>
        <SlipHead title="Deine Tasche" meta={`${packed}/${mine.length} gepackt`} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
          {mine.map((it) => (
            <div key={it.id} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <Checkbox label={it.name} checked={it.done} disabled={readOnly} onChange={() => run(togglePersonal({ itemId: it.id }))} />
              </div>
              {removeBtn(it.id)}
            </div>
          ))}
        </div>
        {!readOnly && <AddRow onAdd={(name) => addPersonal({ tripId: trip.id, name })} onError={setError} />}
      </Slip>
      <Slip tape="mustard">
        <SlipHead title="Bringt jemand mit" meta={open ? `${open} offen` : 'Alles vergeben'} alert={open > 0} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
          {group.map((it) => (
            <div key={it.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, font: 'var(--type-body-s)' }}>
              <span style={{ minWidth: 0 }}>{it.name}</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 'none' }}>
                {it.claimedBy ? (
                  <>
                    <span style={{ font: '500 13px var(--font-ui)', color: 'var(--ink-2)' }}>{it.claimedByMe ? 'Du' : it.claimedBy.name}</span>
                    {it.claimedByMe && !readOnly && (
                      <Button variant="ghost" size="sm" onClick={() => run(unclaimGroup({ itemId: it.id }))}>
                        Doch nicht
                      </Button>
                    )}
                  </>
                ) : (
                  <Button size="sm" disabled={readOnly} onClick={() => run(claimGroup({ itemId: it.id }))}>
                    Bring ich mit
                  </Button>
                )}
                {removeBtn(it.id)}
              </span>
            </div>
          ))}
        </div>
        {!readOnly && <AddRow onAdd={(name) => addGroup({ tripId: trip.id, name })} onError={setError} />}
      </Slip>
    </div>
  )
}

/** Compact "Hinzufügen…" input below a list (functional addition, not in the design). */
function AddRow({ onAdd, onError }: { onAdd: (name: string) => Promise<unknown>; onError: (msg: string) => void }) {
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
      <Input value={text} onChange={setText} placeholder="Hinzufügen…" style={{ flex: 1, padding: '7px 12px' }} />
      <Button type="submit" size="sm" disabled={busy || !text.trim()}>
        Hinzufügen
      </Button>
    </form>
  )
}
