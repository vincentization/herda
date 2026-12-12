// Navigation structure from "Herda App v4 DE" (menu variant "tabs": Reise · Extras · Profil).
import type { Doc } from '../../convex/_generated/dataModel'

export type ModuleKey = keyof Doc<'trips'>['modules']

/** Admin → Module labels (design: "Was die Herde bei dieser Reise sieht."). */
export const MODULE_LABELS: Record<ModuleKey, string> = {
  rides: 'Wer fährt',
  groceries: 'Einkauf',
  packing: 'Mitbringliste',
  roster: 'Küchendienst & Essen',
  stay: 'Unterkunft',
  crew: 'Herde',
  gallery: 'Galerie',
}

export const NAV_TABS = [
  { label: 'Reise', path: '/' },
  { label: 'Extras', path: '/extras' },
  { label: 'Profil', path: '/profil' },
] as const

export function tabOf(pathname: string): 'Reise' | 'Extras' | 'Profil' {
  if (pathname.startsWith('/profil')) return 'Profil'
  if (pathname.startsWith('/extras') || pathname.startsWith('/admin')) return 'Extras'
  return 'Reise'
}
