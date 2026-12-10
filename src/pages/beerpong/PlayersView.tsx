// Spieler: global name list (no accounts). Add, rename, remove (only without games).
import { useState, type FormEvent } from 'react'
import { useMutation, useQuery } from 'convex/react'
import { api } from '../../../convex/_generated/api'
import { Avatar, Button, ErrorText, Input, Loading, Slip, SlipHead, Stack } from '../../components/ui'
import { quoted, useUndoDelete } from '../../lib/undo'
import { errText, type PlayerId } from './utils'

export default function PlayersView() {
  const all = useQuery(api.beerpong.players)
  const { remove: undoable, isHidden } = useUndoDelete()
  const data = all?.filter((d) => !isHidden(d.player.id))
  const addPlayer = useMutation(api.beerpong.addPlayer)
  const renamePlayer = useMutation(api.beerpong.renamePlayer)
  const removePlayer = useMutation(api.beerpong.removePlayer)
  const [name, setName] = useState('')
  const [edit, setEdit] = useState<{ id: PlayerId; name: string } | null>(null)
  const [error, setError] = useState('')

  if (data === undefined) return <Loading />

  const run = async (p: Promise<unknown>) => {
    setError('')
    try {
      await p
      return true
    } catch (e) {
      setError(errText(e))
      return false
    }
  }

  const add = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    if (await run(addPlayer({ name }))) setName('')
  }

  const saveEdit = async (e: FormEvent) => {
    e.preventDefault()
    if (!edit) return
    if (await run(renamePlayer({ playerId: edit.id, name: edit.name }))) setEdit(null)
  }

  return (
    <Stack>
      <Slip>
        <SlipHead title="Spieler" meta={`${data.length}`} />
        {data.length === 0 && (
          <div style={{ font: 'var(--type-meta)', color: 'var(--ink-3)', marginTop: 8 }}>
            Noch keine Spieler. Wer einmal angelegt ist, kann bei jedem Ergebnis ausgewählt werden.
          </div>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
          {data.map(({ player, games }) =>
            edit && edit.id === player.id ? (
              <form key={player.id} onSubmit={saveEdit} style={{ display: 'flex', gap: 8 }}>
                <Input value={edit.name} onChange={(v) => setEdit({ ...edit, name: v })} style={{ flex: 1 }} />
                <Button type="submit" size="sm" variant="primary" disabled={!edit.name.trim()}>Speichern</Button>
                <Button size="sm" variant="ghost" onClick={() => setEdit(null)}>Abbrechen</Button>
              </form>
            ) : (
              <div key={player.id} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Avatar person={player} size="sm" />
                <span style={{ flex: 1, minWidth: 0 }}>
                  {player.name}
                  <span style={{ font: 'var(--type-caption)', color: 'var(--ink-3)', marginLeft: 6 }}>
                    {games} {games === 1 ? 'Spiel' : 'Spiele'}
                  </span>
                </span>
                <Button size="sm" variant="ghost" onClick={() => setEdit({ id: player.id, name: player.name })}>
                  Umbenennen
                </Button>
                {games === 0 && (
                  <Button size="sm" variant="ghost" onClick={() => undoable({ message: `${quoted(player.name)} entfernt`, hide: player.id, commit: () => removePlayer({ playerId: player.id }) })} style={{ color: 'var(--ink-3)' }}>
                    ×
                  </Button>
                )}
              </div>
            ),
          )}
        </div>
        <form onSubmit={add} style={{ display: 'flex', gap: 8, marginTop: 14 }}>
          <Input value={name} onChange={setName} placeholder="Name…" style={{ flex: 1 }} />
          <Button type="submit" variant="primary" disabled={!name.trim()}>Anlegen</Button>
        </form>
      </Slip>
      <ErrorText>{error}</ErrorText>
    </Stack>
  )
}
