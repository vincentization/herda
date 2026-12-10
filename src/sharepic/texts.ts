// Default texts for a Sharepic: trip name, period ("Mai 2026") and a random slogan.
import { parseISO } from '../lib/dates'
import type { Texts } from './types'

const MONTHS_LONG = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']

export const SLOGANS = ['Na das war ja was', 'Alle waren nett', 'Reicht dann erstmal wieder', 'Ein großer Spaß', 'Hilfe']

export const TITLE_PLACEHOLDER = 'Silvester in Dings'

/** "Mai 2026", "Dezember 2026 – Januar 2027" or "Mai – Juni 2026". */
export function period(startDate: string | null, endDate: string | null): string {
  if (!startDate) return ''
  const s = parseISO(startDate)
  const e = endDate ? parseISO(endDate) : s
  const sm = `${MONTHS_LONG[s.getMonth()]}`
  if (s.getFullYear() !== e.getFullYear()) return `${sm} ${s.getFullYear()} – ${MONTHS_LONG[e.getMonth()]} ${e.getFullYear()}`
  if (s.getMonth() !== e.getMonth()) return `${sm} – ${MONTHS_LONG[e.getMonth()]} ${e.getFullYear()}`
  return `${sm} ${s.getFullYear()}`
}

export function randomSlogan(current?: string): string {
  const pool = SLOGANS.filter((s) => s !== current)
  return pool[Math.floor(Math.random() * pool.length)]
}

export function defaultTexts(trip: { name: string; startDate: string; endDate: string } | null, slogan: string): Texts {
  return {
    title: trip?.name ?? TITLE_PLACEHOLDER,
    when: trip ? period(trip.startDate, trip.endDate) : '',
    slogan,
  }
}
