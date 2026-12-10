// Navigation structure from "Herda App v4 DE" (menu variant "tabs": Reise · Extras · Profil).
import type { Doc } from '../../convex/_generated/dataModel'

export type ModuleKey = keyof Doc<'trips'>['modules']

/** Trip modules in design order. `module` = Admin toggle key (Übersicht is always on). */
export const TRIP_MODULES: Array<{ label: string; path: string; module: ModuleKey | null }> = [
  { label: 'Übersicht', path: '/', module: null },
  { label: 'Wer fährt', path: '/fahrten', module: 'rides' },
  { label: 'Einkauf', path: '/einkauf', module: 'groceries' },
  { label: 'Wer bringt was', path: '/mitbringen', module: 'packing' },
  { label: 'Küchendienst', path: '/kuechendienst', module: 'roster' },
  { label: 'Unterkunft', path: '/unterkunft', module: 'stay' },
  { label: 'Herde', path: '/herde', module: 'crew' },
  { label: 'Galerie', path: '/galerie', module: 'gallery' },
]

/** Admin → Module labels (design: "Was die Herde bei dieser Reise sieht."). */
export const MODULE_LABELS: Record<ModuleKey, string> = {
  rides: 'Wer fährt',
  groceries: 'Einkauf',
  packing: 'Wer bringt was mit',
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
