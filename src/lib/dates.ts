// German date helpers. Trips store ISO dates ("2026-12-19").

const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa']
const MONTHS = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']

export function parseISO(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function todayISO(): string {
  const d = new Date()
  return toISO(d)
}

export function toISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** "Sa 19." */
export function dayShort(iso: string): string {
  const d = parseISO(iso)
  return `${WD[d.getDay()]} ${d.getDate()}.`
}

/** "Sa 19. Dez" */
export function dayMonth(iso: string): string {
  const d = parseISO(iso)
  return `${WD[d.getDay()]} ${d.getDate()}. ${MONTHS[d.getMonth()]}`
}

/** "Sa 19. – Sa 26. Dez" */
export function dateRange(start: string, end: string): string {
  const s = parseISO(start)
  const e = parseISO(end)
  const sameMonth = s.getMonth() === e.getMonth() && s.getFullYear() === e.getFullYear()
  return `${WD[s.getDay()]} ${s.getDate()}.${sameMonth ? '' : ' ' + MONTHS[s.getMonth()]} – ${WD[e.getDay()]} ${e.getDate()}. ${MONTHS[e.getMonth()]}`
}

/** "Dez 2026" */
export function monthYear(iso: string): string {
  const d = parseISO(iso)
  return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`
}

/** All ISO days from start to end, inclusive. */
export function daysBetween(start: string, end: string): string[] {
  const out: string[] = []
  const d = parseISO(start)
  const e = parseISO(end)
  while (d <= e && out.length < 60) {
    out.push(toISO(d))
    d.setDate(d.getDate() + 1)
  }
  return out
}

/** Whole days from today until iso (negative if past). */
export function daysUntil(iso: string): number {
  const ms = parseISO(iso).getTime() - parseISO(todayISO()).getTime()
  return Math.round(ms / 86_400_000)
}

export type Phase = 'before' | 'during' | 'past'
export function phaseOf(trip: { startDate: string; endDate: string; archived: boolean }): Phase {
  const t = todayISO()
  if (trip.archived || trip.endDate < t) return 'past'
  if (trip.startDate <= t) return 'during'
  return 'before'
}
