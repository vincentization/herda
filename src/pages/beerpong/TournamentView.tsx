// One tournament: standings, logged results, end (crowns everyone tied at the top) / reopen.
import { useEffect, useState } from 'react'
import { useMutation, useQuery } from 'convex/react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { api } from '../../../convex/_generated/api'
import { AvatarStack, Button, ErrorText, Eyebrow, Loading, Sheet, Slip, SlipHead, Stack, Stamp } from '../../components/ui'
import { Confetti, MatchCard, Podium, RoundStats, Standings } from './parts'
import { quoted, useUndoDelete } from '../../lib/undo'
import { BASE, dateShort, errText, joinNames, leadersOf, podiumOf } from './utils'

export default function TournamentView() {
  const { tournamentId } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const data = useQuery(api.beerpong.tournament, tournamentId ? { tournamentId } : 'skip')
  const endTournament = useMutation(api.beerpong.endTournament)
  const reopenTournament = useMutation(api.beerpong.reopenTournament)
  const removeTournament = useMutation(api.beerpong.removeTournament)
  const { remove: undoable, isHidden } = useUndoDelete()

  const [endOpen, setEndOpen] = useState(false)
  const [celebrate, setCelebrate] = useState(false)
  const [saved, setSaved] = useState<string | null>((location.state as { saved?: string } | null)?.saved ?? null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!saved) return
    const t = window.setTimeout(() => setSaved(null), 3000)
    return () => window.clearTimeout(t)
  }, [saved])
  useEffect(() => {
    if (!celebrate) return
    const t = window.setTimeout(() => setCelebrate(false), 4000)
    return () => window.clearTimeout(t)
  }, [celebrate])

  if (data === undefined) return <Loading />
  if (data === null) {
    return (
      <Stack>
        <Slip callout>Dieses Turnier gibt es nicht mehr.</Slip>
        <Button onClick={() => navigate(BASE)}>Zur Übersicht</Button>
      </Stack>
    )
  }

  const { info, rows, minGames, stats } = data
  // Results waiting in the undo toast are hidden; standings update once the delete is final.
  const matches = data.matches.filter((m) => !isHidden(m.id))
  const open = info.status === 'open'
  const leaders = leadersOf(rows)
  const leader = leaders[0] ?? null
  const champions = info.champions
  const anyQualified = rows.some((r) => r.qualified)

  const run = async (p: Promise<unknown>) => {
    if (busy) return false
    setBusy(true)
    setError('')
    try {
      await p
      return true
    } catch (e) {
      setError(errText(e))
      return false
    } finally {
      setBusy(false)
    }
  }

  const end = async () => {
    if (await run(endTournament({ tournamentId: info.id }))) {
      setEndOpen(false)
      setCelebrate(true)
    }
  }

  return (
    <Stack>
      <div style={{ padding: '0 4px' }}>
        <div style={{ font: 'var(--type-display-m)' }}>{info.name}</div>
        <div style={{ font: 'var(--type-meta)', color: 'var(--ink-2)', marginTop: 4 }}>
          {info.trip ? `${info.trip.name} · ` : ''}{open ? `Läuft seit ${dateShort(info.createdAt)}` : `Beendet am ${dateShort(info.endedAt ?? info.createdAt)}`} · {matches.length}{' '}
          {matches.length === 1 ? 'Spiel' : 'Spiele'}
        </div>
      </div>

      {saved && <Slip callout>{saved}</Slip>}

      {!open && rows.length > 0 && (
        <Slip size="lg" tape="mustard">
          <Eyebrow>{champions.length > 1 ? 'Turniersieger · gleichauf' : 'Turniersieger'}</Eyebrow>
          <div style={{ font: 'var(--type-display-m)', marginTop: 4 }}>{joinNames(champions)}</div>
          <Podium places={podiumOf(rows)} />
        </Slip>
      )}

      {!open && stats && (
        <Slip>
          <SlipHead title="Die Runde in Zahlen" />
          <RoundStats stats={stats} />
        </Slip>
      )}

      {open && (
        <Button
          variant="primary"
          onClick={() => navigate(`${BASE}/turnier/${info.id}/eintragen`)}
          style={{ justifyContent: 'center', padding: '16px 20px', fontSize: 16 }}
        >
          Ergebnis eintragen
        </Button>
      )}

      <Slip>
        <SlipHead title={open ? 'Live Rangliste' : 'Endstand'} meta={rows.length > 0 ? `${rows.length} Spieler` : undefined} />
        {rows.length === 0 ? (
          <div style={{ font: 'var(--type-meta)', color: 'var(--ink-3)', marginTop: 8 }}>Noch keine Ergebnisse. Die Rangliste füllt sich mit dem ersten Spiel.</div>
        ) : (
          <div style={{ marginTop: 6 }}>
            <Standings rows={rows} highlightTop />
          </div>
        )}
      </Slip>
      {rows.length > 0 && (
        <div style={{ font: 'var(--type-caption)', color: 'var(--ink-3)', padding: '0 4px' }}>
          Sortiert nach Elo (Start 1000, Teams zählen mit dem Durchschnitt). Wer weniger als {minGames} Spiele hat, steht hinten (blass).
        </div>
      )}

      {matches.length > 0 && <Eyebrow style={{ marginTop: 6 }}>Ergebnisse</Eyebrow>}
      {matches.map((m) => (
        <MatchCard key={m.id} match={m} onClick={open ? () => navigate(`${BASE}/turnier/${info.id}/spiel/${m.id}`) : undefined} />
      ))}
      {open && matches.length > 0 && (
        <div style={{ font: 'var(--type-caption)', color: 'var(--ink-3)', padding: '0 4px' }}>Tippe ein Ergebnis an, um es zu ändern oder zu löschen.</div>
      )}

      <ErrorText>{error}</ErrorText>

      {open && matches.length > 0 && (
        <Button onClick={() => setEndOpen(true)} style={{ justifyContent: 'center', marginTop: 6 }}>
          Turnier beenden
        </Button>
      )}
      {open && matches.length === 0 && (
        <Button variant="ghost" size="sm" onClick={() => {
            undoable({ message: `Turnier ${quoted(info.name)} gelöscht`, hide: info.id, commit: () => removeTournament({ tournamentId: info.id }) })
            navigate(BASE)
          }} style={{ alignSelf: 'flex-start' }}>
          Turnier löschen
        </Button>
      )}
      {!open && (
        <Button variant="ghost" size="sm" onClick={() => run(reopenTournament({ tournamentId: info.id }))} style={{ alignSelf: 'flex-start' }}>
          Wieder öffnen
        </Button>
      )}

      {endOpen && leader && (
        <Sheet title="Turnier beenden" onClose={() => setEndOpen(false)}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '0 4px' }}>
            <Stamp value={leader.rating} label="Elo" />
            <div style={{ minWidth: 0 }}>
              <Eyebrow>{leaders.length > 1 ? 'Gleichauf, Sieger werden' : 'Sieger wird'}</Eyebrow>
              <div style={{ font: 'var(--type-display-m)', marginTop: 4 }}>{joinNames(leaders.map((r) => r.player))}</div>
              <div style={{ font: 'var(--type-meta)', color: 'var(--ink-2)' }}>
                {leader.wins} {leader.wins === 1 ? 'Sieg' : 'Siege'} aus {leader.games} {leader.games === 1 ? 'Spiel' : 'Spielen'}
                {leaders.length > 1 && ' (je)'}
              </div>
            </div>
          </div>
          {!anyQualified && (
            <div style={{ font: 'var(--type-meta)', color: 'var(--ink-2)', padding: '0 4px' }}>
              Noch niemand hat {minGames} Spiele. Es gewinnt trotzdem, wer gerade vorne steht.
            </div>
          )}
          <div style={{ font: 'var(--type-meta)', color: 'var(--ink-2)', padding: '0 4px' }}>
            Danach können keine Ergebnisse mehr eingetragen werden. Du kannst das Turnier später wieder öffnen.
          </div>
          <ErrorText>{error}</ErrorText>
          <Button variant="primary" disabled={busy} onClick={end} style={{ justifyContent: 'center', padding: '14px 20px' }}>
            Beenden und Sieger küren
          </Button>
        </Sheet>
      )}

      {celebrate && champions.length > 0 && (
        <div className="bp-celebrate" onClick={() => setCelebrate(false)}>
          <Confetti />
          <div className="bp-celebrate__card">
            <AvatarStack people={champions} size="lg" />
            <Eyebrow>Turniersieger</Eyebrow>
            <div style={{ font: 'var(--type-display-l)', textAlign: 'center' }}>{joinNames(champions)}</div>
          </div>
        </div>
      )}
    </Stack>
  )
}
