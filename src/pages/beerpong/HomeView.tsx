// Start: the running tournament (or a form to start one) + finished tournaments.
import { useState, type FormEvent } from 'react'
import { useMutation, useQuery } from 'convex/react'
import { useNavigate } from 'react-router'
import { api } from '../../../convex/_generated/api'
import { AvatarStack, Button, ErrorText, Eyebrow, Input, Loading, Slip, SlipHead, Stack } from '../../components/ui'
import { Standings } from './parts'
import { useUndoDelete } from '../../lib/undo'
import { BASE, dateShort, errText, joinNames } from './utils'

const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']

export default function HomeView() {
  const navigate = useNavigate()
  const data = useQuery(api.beerpong.overview)
  const { isHidden } = useUndoDelete()
  const start = useMutation(api.beerpong.startTournament)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [suggestion] = useState(() => {
    const now = new Date()
    return `Turnier ${MONTHS[now.getMonth()]} ${now.getFullYear()}`
  })

  if (data === undefined) return <Loading />
  const open = data.open && !isHidden(data.open.info.id) ? data.open : null
  const past = data.past.filter((t) => !isHidden(t.id))

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const id = await start({ name: name.trim() || suggestion })
      setName('')
      navigate(`${BASE}/turnier/${id}`)
    } catch (err) {
      setError(errText(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Stack>
      {open ? (
        <>
          <Eyebrow style={{ marginTop: 4 }}>Läuft gerade</Eyebrow>
          <Slip tape="sage" onClick={() => navigate(`${BASE}/turnier/${open.info.id}`)}>
            <SlipHead title={open.info.name} meta={`${open.info.matches} ${open.info.matches === 1 ? 'Spiel' : 'Spiele'}`} />
            <div style={{ font: 'var(--type-meta)', color: 'var(--ink-2)', marginTop: 4 }}>seit {dateShort(open.info.createdAt)}</div>
            {open.top.length > 0 ? (
              <div style={{ marginTop: 8 }}>
                <Standings rows={open.top} highlightTop />
              </div>
            ) : (
              <div style={{ font: 'var(--type-meta)', color: 'var(--ink-3)', marginTop: 10 }}>Noch keine Ergebnisse.</div>
            )}
          </Slip>
          <Button
            variant="primary"
            onClick={() => navigate(`${BASE}/turnier/${open.info.id}/eintragen`)}
            style={{ justifyContent: 'center', padding: '16px 20px', fontSize: 16 }}
          >
            Ergebnis eintragen
          </Button>
        </>
      ) : (
        <Slip>
          <SlipHead title="Neues Turnier" />
          <div style={{ font: 'var(--type-meta)', color: 'var(--ink-2)', marginTop: 4 }}>
            Kein fester Spielplan: Jeder spielt, so oft und gegen wen er will. Am Ende gewinnt, wer in der Rangliste vorne steht.
          </div>
          <form onSubmit={submit} style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <Input value={name} onChange={setName} placeholder={suggestion} style={{ flex: 1 }} />
            <Button type="submit" variant="primary" disabled={busy}>Starten</Button>
          </form>
          <ErrorText>{error}</ErrorText>
        </Slip>
      )}

      {past.length > 0 && (
        <>
          <Eyebrow style={{ marginTop: 6 }}>Frühere Turniere</Eyebrow>
          {past.map((t) => (
            <Slip key={t.id} onClick={() => navigate(`${BASE}/turnier/${t.id}`)} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              {t.champions.length > 0 ? <AvatarStack people={t.champions} size="md" /> : <span className="bp-dot" />}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="hd-slip__title">{t.name}</div>
                <div style={{ font: 'var(--type-meta)', color: 'var(--ink-2)', marginTop: 2 }}>
                  {t.champions.length > 0 ? `Sieger: ${joinNames(t.champions)}` : 'Kein Sieger'} · {t.matches} {t.matches === 1 ? 'Spiel' : 'Spiele'}
                </div>
              </div>
              {t.endedAt && <span style={{ font: 'var(--type-caption)', color: 'var(--ink-3)' }}>{dateShort(t.endedAt)}</span>}
            </Slip>
          ))}
        </>
      )}
    </Stack>
  )
}
