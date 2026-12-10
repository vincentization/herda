// Log or edit one result: who played (2v2 default, 1v1 possible), who won, cups the winners had left.
// Anyone may edit or delete a result while the tournament is open.
import { useState, type FormEvent } from 'react'
import { useMutation, useQuery } from 'convex/react'
import { Navigate, useNavigate, useParams } from 'react-router'
import { api } from '../../../convex/_generated/api'
import { Avatar, Button, Chip, ErrorText, Eyebrow, Input, Loading, Slip, SlipHead, Stack } from '../../components/ui'
import { useUndoDelete } from '../../lib/undo'
import { BASE, CUPS, errText, teamName, type Match, type Player, type PlayerId, type Side, type TournamentData } from './utils'

type Slot = { side: Side; index: number }

const slotsFor = (n: number): Slot[] => [
  ...Array.from({ length: n }, (_, index) => ({ side: 'A' as Side, index })),
  ...Array.from({ length: n }, (_, index) => ({ side: 'B' as Side, index })),
]

/** Route `turnier/:tournamentId/eintragen` (new) or `turnier/:tournamentId/spiel/:matchId` (edit). */
export default function EnterMatchView() {
  const { tournamentId = '', matchId } = useParams()
  const navigate = useNavigate()
  const tournament = useQuery(api.beerpong.tournament, { tournamentId })
  const players = useQuery(api.beerpong.players)
  const { isHidden } = useUndoDelete()

  if (tournament === undefined || players === undefined) return <Loading />
  const match = matchId ? tournament?.matches.find((m) => m.id === matchId && !isHidden(m.id)) : undefined
  const problem =
    tournament === null
      ? 'Dieses Turnier gibt es nicht mehr.'
      : tournament.info.status !== 'open'
        ? 'Dieses Turnier ist beendet. Öffne es wieder, um Ergebnisse zu ändern.'
        : null
  if (!problem && tournament && matchId && !match) {
    // Deleted (here or by someone else): back to the tournament.
    return <Navigate to={`${BASE}/turnier/${tournament.info.id}`} replace />
  }
  if (problem || tournament === null) {
    return (
      <Stack>
        <Slip callout>{problem}</Slip>
        <Button onClick={() => navigate(tournament ? `${BASE}/turnier/${tournament.info.id}` : BASE)}>Zurück</Button>
      </Stack>
    )
  }
  return <MatchForm key={match?.id ?? 'new'} tournament={tournament} all={players.filter((d) => !isHidden(d.player.id)).map((d) => d.player)} match={match} />
}

function MatchForm({ tournament, all, match }: { tournament: TournamentData; all: Player[]; match?: Match }) {
  const navigate = useNavigate()
  const addMatch = useMutation(api.beerpong.addMatch)
  const updateMatch = useMutation(api.beerpong.updateMatch)
  const removeMatch = useMutation(api.beerpong.removeMatch)
  const addPlayer = useMutation(api.beerpong.addPlayer)
  const playerForMember = useMutation(api.beerpong.playerForMember)
  // Players just created for a Mitreisenden, shown until the player list catches up.
  const [fresh, setFresh] = useState<Player[]>([])
  const pad = (team: Player[]): Array<PlayerId | null> => [team[0]?.id ?? null, team[1]?.id ?? null]

  const [size, setSize] = useState<1 | 2>(match ? (match.teamA.length === 1 ? 1 : 2) : 2)
  const [teamA, setTeamA] = useState<Array<PlayerId | null>>(match ? pad(match.teamA) : [null, null])
  const [teamB, setTeamB] = useState<Array<PlayerId | null>>(match ? pad(match.teamB) : [null, null])
  const [active, setActive] = useState<Slot | null>(match ? null : { side: 'A', index: 0 })
  const [winner, setWinner] = useState<Side | null>(match?.winner ?? null)
  const [cupsLeft, setCupsLeft] = useState<number | null>(match?.cupsLeft ?? null)
  const [newName, setNewName] = useState('')
  const { remove: undoable } = useUndoDelete()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const back = `${BASE}/turnier/${tournament.info.id}`

  const members = tournament.tripMembers
  const byId = new Map([...fresh, ...all].map((p) => [p.id as string, p]))
  const memberPlayerIds = new Set(members.flatMap((m) => (m.player ? [m.player.id as string] : [])))
  const others = members.length > 0 ? all.filter((p) => !memberPlayerIds.has(p.id)) : all
  const a = teamA.slice(0, size)
  const b = teamB.slice(0, size)
  const complete = a.every(Boolean) && b.every(Boolean)
  const ready = complete && winner !== null && cupsLeft !== null

  const slots = slotsFor(size)
  const get = (s: Slot) => (s.side === 'A' ? teamA : teamB)[s.index]
  const set = (s: Slot, id: PlayerId | null, ta = teamA, tb = teamB) => {
    const na = [...ta]
    const nb = [...tb]
    ;(s.side === 'A' ? na : nb)[s.index] = id
    return [na, nb] as const
  }
  const nextFree = (ta: Array<PlayerId | null>, tb: Array<PlayerId | null>, n = size) =>
    slotsFor(n).find((s) => (s.side === 'A' ? ta : tb)[s.index] === null) ?? null

  const changeSize = (n: 1 | 2) => {
    setSize(n)
    const ta = n === 1 ? [teamA[0], null] : teamA
    const tb = n === 1 ? [teamB[0], null] : teamB
    setTeamA(ta)
    setTeamB(tb)
    setActive(nextFree(ta, tb, n))
  }

  const tapSlot = (s: Slot) => {
    if (get(s) !== null) {
      const [na, nb] = set(s, null)
      setTeamA(na)
      setTeamB(nb)
    }
    setActive(s)
  }

  const place = (id: PlayerId, ta = teamA, tb = teamB) => {
    // Already in a slot → take it out again.
    for (const s of slots) {
      if ((s.side === 'A' ? ta : tb)[s.index] === id) {
        ;[ta, tb] = set(s, null, ta, tb)
        setTeamA(ta)
        setTeamB(tb)
        setActive(s)
        return
      }
    }
    const target = active && (active.side === 'A' ? ta : tb)[active.index] === null ? active : nextFree(ta, tb)
    if (!target) return
    ;[ta, tb] = set(target, id, ta, tb)
    setTeamA(ta)
    setTeamB(tb)
    setActive(nextFree(ta, tb))
  }

  const submitPlayer = async (e: FormEvent) => {
    e.preventDefault()
    const name = newName.trim()
    if (!name) return
    setError('')
    try {
      const id = await addPlayer({ name })
      setNewName('')
      if (!a.includes(id) && !b.includes(id)) place(id)
    } catch (err) {
      setError(errText(err))
    }
  }

  const pickMember = async (m: (typeof members)[number]) => {
    if (m.player) return place(m.player.id)
    setError('')
    try {
      const id = await playerForMember({ tournamentId: tournament.info.id, userId: m.userId })
      setFresh((f) => [...f, { id, name: m.name, initials: m.initials, color: m.color }])
      if (!a.includes(id) && !b.includes(id)) place(id)
    } catch (err) {
      setError(errText(err))
    }
  }

  const save = async () => {
    if (!ready || busy) return
    setBusy(true)
    setError('')
    try {
      const result = {
        teamA: a.filter((x): x is PlayerId => x !== null),
        teamB: b.filter((x): x is PlayerId => x !== null),
        winner: winner!,
        cupsLeft: cupsLeft!,
      }
      if (match) await updateMatch({ matchId: match.id, ...result })
      else await addMatch({ tournamentId: tournament.info.id, ...result })
      navigate(back, { replace: true, state: { saved: match ? 'Änderung gespeichert.' : 'Ergebnis gespeichert.' } })
    } catch (err) {
      setError(errText(err))
      setBusy(false)
    }
  }

  const remove = () => {
    if (!match || busy) return
    undoable({ message: 'Ergebnis gelöscht', hide: match.id, commit: () => removeMatch({ matchId: match.id }) })
    navigate(back, { replace: true })
  }

  const slotButton = (s: Slot) => {
    const id = get(s)
    const p = id ? byId.get(id) : undefined
    const isActive = active?.side === s.side && active.index === s.index
    return (
      <button key={s.side + s.index} type="button" className={'bp-slot' + (isActive ? ' bp-slot--active' : '') + (p ? ' bp-slot--filled' : '')} onClick={() => tapSlot(s)}>
        {p ? (
          <>
            <Avatar person={p} size="sm" />
            <span>{p.name}</span>
          </>
        ) : (
          <span style={{ color: 'var(--ink-3)' }}>Spieler wählen</span>
        )}
      </button>
    )
  }

  const teamPlayers = (ids: Array<PlayerId | null>) => ids.map((id) => (id ? byId.get(id) : undefined)).filter((p): p is Player => Boolean(p))

  return (
    <Stack>
      <div style={{ font: 'var(--type-meta)', color: 'var(--ink-2)', padding: '0 4px' }}>{tournament.info.name}</div>

      <Slip>
        <SlipHead title="Wer hat gespielt?" />
        <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
          <Chip tone={size === 2 ? 'accent' : 'default'} onClick={() => changeSize(2)} style={{ padding: '10px 14px' }}>2 gegen 2</Chip>
          <Chip tone={size === 1 ? 'accent' : 'default'} onClick={() => changeSize(1)} style={{ padding: '10px 14px' }}>1 gegen 1</Chip>
        </div>
        <div className="bp-teams">
          <div>
            <Eyebrow>Team A</Eyebrow>
            {slots.filter((s) => s.side === 'A').map(slotButton)}
          </div>
          <div className="bp-teams__vs">vs</div>
          <div>
            <Eyebrow>Team B</Eyebrow>
            {slots.filter((s) => s.side === 'B').map(slotButton)}
          </div>
        </div>
        {members.length > 0 && (
          <>
            <Eyebrow style={{ marginTop: 16 }}>Mitreisende · {tournament.info.trip?.name}</Eyebrow>
            <div className="bp-pool">
              {members.map((m) => {
                const id = m.player?.id
                const inA = id ? a.includes(id) : false
                const inB = id ? b.includes(id) : false
                return (
                  <button key={m.userId} type="button" className={'bp-pool__p' + (inA || inB ? ' bp-pool__p--on' : '')} onClick={() => pickMember(m)}>
                    <Avatar person={m.player ?? m} size="sm" />
                    <span>{m.player?.name ?? m.name}</span>
                    {(inA || inB) && <b className="bp-pool__tag">{inA ? 'A' : 'B'}</b>}
                  </button>
                )
              })}
            </div>
          </>
        )}
        <Eyebrow style={{ marginTop: 16 }}>{members.length > 0 ? 'Weitere Spieler' : 'Spieler antippen'}</Eyebrow>
        {others.length === 0 && members.length === 0 && (
          <div style={{ font: 'var(--type-meta)', color: 'var(--ink-3)', marginTop: 8 }}>Noch keine Spieler. Leg unten den ersten an.</div>
        )}
        <div className="bp-pool">
          {others.map((p) => {
            const inA = a.includes(p.id)
            const inB = b.includes(p.id)
            return (
              <button key={p.id} type="button" className={'bp-pool__p' + (inA || inB ? ' bp-pool__p--on' : '')} onClick={() => place(p.id)}>
                <Avatar person={p} size="sm" />
                <span>{p.name}</span>
                {(inA || inB) && <b className="bp-pool__tag">{inA ? 'A' : 'B'}</b>}
              </button>
            )
          })}
        </div>
        <form onSubmit={submitPlayer} style={{ display: 'flex', gap: 8, marginTop: 12 }}>
          <Input value={newName} onChange={setNewName} placeholder="Neuer Spieler…" style={{ flex: 1 }} />
          <Button type="submit" size="sm" disabled={!newName.trim()}>+ Anlegen</Button>
        </form>
      </Slip>

      <Slip>
        <SlipHead title="Wer hat gewonnen?" />
        <div className="bp-actions" style={{ marginTop: 10 }}>
          {(['A', 'B'] as const).map((side) => {
            const team = teamPlayers(side === 'A' ? a : b)
            return (
              <button
                key={side}
                type="button"
                className={'bp-winner-pick' + (winner === side ? ' bp-winner-pick--on' : '')}
                onClick={() => setWinner(side)}
              >
                <Eyebrow>Team {side}</Eyebrow>
                <span style={{ font: '600 14px var(--font-ui)' }}>{team.length > 0 ? teamName(team) : '–'}</span>
              </button>
            )
          })}
        </div>
        <Eyebrow style={{ marginTop: 16 }}>Becher übrig beim Sieger</Eyebrow>
        <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
          {Array.from({ length: CUPS }, (_, i) => i + 1).map((n) => (
            <Chip key={n} tone={cupsLeft === n ? 'accent' : 'default'} onClick={() => setCupsLeft(n)} style={{ padding: '10px 14px', minWidth: 44, justifyContent: 'center' }}>
              {n}
            </Chip>
          ))}
        </div>
        {winner && cupsLeft && (
          <div style={{ font: 'var(--type-meta)', color: 'var(--ink-2)', marginTop: 10 }}>
            Ergebnis: Team {winner} gewinnt {cupsLeft}:0 ({cupsLeft} von {CUPS} Bechern stehen noch).
          </div>
        )}
      </Slip>

      <ErrorText>{error}</ErrorText>
      <Button variant="primary" disabled={!ready || busy} onClick={save} style={{ justifyContent: 'center', padding: '16px 20px', fontSize: 16 }}>
        {!complete ? 'Erst Spieler wählen' : winner === null ? 'Sieger wählen' : cupsLeft === null ? 'Becher wählen' : match ? 'Änderung speichern' : 'Ergebnis speichern'}
      </Button>
      {match && (
        <Button variant="ghost" size="sm" disabled={busy} onClick={remove} style={{ alignSelf: 'flex-start' }}>
          Ergebnis löschen
        </Button>
      )}
    </Stack>
  )
}
