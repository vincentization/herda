// Shared helpers for the Beerpong screens.
import type { FunctionReturnType } from 'convex/server'
import { ConvexError } from 'convex/values'
import type { api } from '../../../convex/_generated/api'

export type TournamentData = NonNullable<FunctionReturnType<typeof api.beerpong.tournament>>
export type TournamentInfo = TournamentData['info']
export type Row = TournamentData['rows'][number]
export type Match = TournamentData['matches'][number]
export type Player = Row['player']
export type Stats = NonNullable<TournamentData['stats']>
export type Stat = Stats['mostGames']
export type PlayerId = Player['id']
export type Side = 'A' | 'B'

export const BASE = '/extras/beerpong'
export const CUPS = 6

export function errText(e: unknown) {
  return e instanceof ConvexError ? String(e.data) : 'Das hat nicht geklappt. Versuch es nochmal.'
}

export function teamName(team: Player[]) {
  return team.map((p) => p.name).join(' & ')
}

/** "Anna", "Anna & Ben", "Anna, Ben & Cleo" */
export function joinNames(people: Player[]) {
  const names = people.map((p) => p.name)
  return names.length <= 2 ? names.join(' & ') : `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`
}

export const tied = (x: Row, y: Row) => x.qualified === y.qualified && x.rating === y.rating && x.wins === y.wins && x.cupDiff === y.cupDiff

/** Everyone tied with the leader. Same rule as the server when crowning. */
export function leadersOf(rows: Row[]): Row[] {
  const top = rows[0]
  return top ? rows.filter((r) => tied(r, top)) : []
}

/** Places 1–3 for the podium; tied players share a place (rows come sorted). */
export function podiumOf(rows: Row[]): Row[][] {
  const places: Row[][] = []
  for (const r of rows) {
    const last = places[places.length - 1]
    if (last && tied(last[0], r)) last.push(r)
    else if (places.length < 3) places.push([r])
    else break
  }
  return places
}

const dateFmt = new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric', year: '2-digit' })
const timeFmt = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' })

export function dateShort(ms: number) {
  return dateFmt.format(ms)
}

export function timeShort(ms: number) {
  return timeFmt.format(ms)
}

export const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`)
