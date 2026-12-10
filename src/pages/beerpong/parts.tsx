// Shared Beerpong components: team label, standings table, result card, confetti.
import type { CSSProperties } from 'react'
import { Avatar, AvatarStack, Slip } from '../../components/ui'
import { joinNames, signed, tied, teamName, timeShort, dateShort, type Match, type Player, type Row, type Stat, type Stats } from './utils'

export function TeamLabel({ team, winner, style }: { team: Player[]; winner?: boolean; style?: CSSProperties }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0, ...style }}>
      <AvatarStack people={team} size="sm" />
      <span style={{ font: winner ? '600 14px var(--font-ui)' : '400 14px var(--font-ui)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {teamName(team)}
      </span>
    </span>
  )
}

/** Shared place for tied players: 1, 1, 3 … */
function rankAt(rows: Row[], i: number) {
  let first = i
  while (first > 0 && tied(rows[first - 1], rows[i])) first--
  return first + 1
}

/** Ranking table. Rows below the minimum number of games are dimmed. */
export function Standings({ rows, highlightTop }: { rows: Row[]; highlightTop?: boolean }) {
  return (
    <div className="bp-board">
      {rows.map((r, i) => (
        <div key={r.player.id} className={'bp-board__row' + (highlightTop && rankAt(rows, i) === 1 ? ' bp-board__row--top' : '') + (r.qualified ? '' : ' bp-board__row--dim')}>
          <span className="bp-board__rank">{rankAt(rows, i)}</span>
          <Avatar person={r.player} size="sm" />
          <div className="bp-board__main">
            <div className="bp-board__name">{r.player.name}</div>
            <div className="bp-board__meta">
              {r.games} Sp · {r.wins} S · {r.losses} N · {signed(r.cupDiff)} Becher
            </div>
          </div>
          <div className="bp-board__rating">
            {r.rating}
            <small>Elo</small>
          </div>
        </div>
      ))}
    </div>
  )
}

/** One logged result: both teams, winners bold, cups left. */
export function MatchCard({ match, onClick }: { match: Match; onClick?: () => void }) {
  const winA = match.winner === 'A'
  return (
    <Slip onClick={onClick}>
      <div className="bp-result">
        <div className="bp-result__teams">
          <TeamLabel team={match.teamA} winner={winA} style={{ opacity: winA ? 1 : 0.7 }} />
          <TeamLabel team={match.teamB} winner={!winA} style={{ opacity: !winA ? 1 : 0.7 }} />
        </div>
        <div className="bp-result__score">
          <span style={{ fontWeight: winA ? 700 : 400 }}>{winA ? match.cupsLeft : 0}</span>
          <span style={{ fontWeight: !winA ? 700 : 400 }}>{winA ? 0 : match.cupsLeft}</span>
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, font: 'var(--type-caption)', color: 'var(--ink-3)' }}>
        <span style={{ flex: 1 }}>
          {dateShort(match.createdAt)}, {timeShort(match.createdAt)}
        </span>
        {onClick && <span>Bearbeiten ›</span>}
      </div>
    </Slip>
  )
}

/** Podium for places 1–3, laid out 2 · 1 · 3. Tied players share a step. */
export function Podium({ places }: { places: Row[][] }) {
  const order = [1, 0, 2].filter((i) => places[i])
  return (
    <div className="bp-podium">
      {order.map((i) => {
        const group = places[i]
        const top = group[0]
        return (
          <div key={i} className="bp-podium__col" style={{ gridColumn: i === 1 ? 1 : i === 0 ? 2 : 3 }}>
            <AvatarStack people={group.map((r) => r.player)} size={i === 0 ? 'lg' : 'md'} />
            <div className="bp-podium__names">{joinNames(group.map((r) => r.player))}</div>
            <div className="bp-podium__meta">
              {top.wins} S · {top.losses} N · {top.rating} Elo
            </div>
            <div className={`bp-podium__step bp-podium__step--${i + 1}`}>{i + 1}</div>
          </div>
        )
      })}
    </div>
  )
}

function StatTile({ label, value, who }: { label: string; value: string | number; who?: string }) {
  return (
    <div className="bp-stat">
      <div className="bp-stat__label">{label}</div>
      <div className="bp-stat__value">{value}</div>
      {who && <div className="bp-stat__who">{who}</div>}
    </div>
  )
}

/** A few highlights of a finished round. */
export function RoundStats({ stats }: { stats: Stats }) {
  const names = (s: Stat) => (s ? joinNames(s.players as Player[]) : undefined)
  return (
    <div className="bp-stats">
      <StatTile label="Spiele" value={stats.matches} />
      <StatTile label="Spieler" value={stats.players} />
      {stats.mostGames && <StatTile label="Dauerbrenner" value={`${stats.mostGames.value} ${stats.mostGames.value === 1 ? 'Spiel' : 'Spiele'}`} who={names(stats.mostGames)} />}
      {stats.longestStreak && <StatTile label="Längste Siegesserie" value={`${stats.longestStreak.value} in Folge`} who={names(stats.longestStreak)} />}
      {stats.bestDuo && <StatTile label="Bestes Duo" value={`${stats.bestDuo.value} ${stats.bestDuo.value === 1 ? 'Sieg' : 'Siege'}`} who={names(stats.bestDuo)} />}
      {stats.clearestWin && <StatTile label="Höchster Sieg" value={`${stats.clearestWin.value}:0`} who={names(stats.clearestWin)} />}
      <StatTile label="Zu-null-Siege" value={stats.shutouts} who="mit allen 6 Bechern" />
    </div>
  )
}

/** Small celebration: confetti in the Herda palette. */
export function Confetti() {
  const colors = ['terracotta', 'mustard', 'sage', 'lake', 'plum']
  return (
    <div className="bp-confetti" aria-hidden="true">
      {Array.from({ length: 36 }, (_, i) => (
        <span
          key={i}
          style={{
            left: `${(i * 37) % 100}%`,
            background: `var(--${colors[i % colors.length]})`,
            animationDelay: `${(i % 9) * 0.08}s`,
            animationDuration: `${1.6 + (i % 5) * 0.25}s`,
            transform: `rotate(${i * 23}deg)`,
          }}
        />
      ))}
    </div>
  )
}
