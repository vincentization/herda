// Session context: signed-in user + active trip, provided by AppShell.
import { createContext, useContext } from 'react'
import type { FunctionReturnType } from 'convex/server'
import type { api } from '../../convex/_generated/api'

export type Me = NonNullable<FunctionReturnType<typeof api.users.me>>
export type ActiveTrip = FunctionReturnType<typeof api.trips.active>

export const SessionContext = createContext<{ me: Me; trip: ActiveTrip } | null>(null)

export function useSession() {
  const s = useContext(SessionContext)
  if (!s) throw new Error('useSession must be used inside <AppShell>')
  return s
}

/** The active trip; pages under TripModuleLayout can rely on it being non-null. */
export function useTrip() {
  const { trip } = useSession()
  if (!trip) throw new Error('No active trip')
  return trip
}

/** True when the signed-in user is in the active trip's Orga-Team. */
export function useIsOrga() {
  const { trip } = useSession()
  return trip?.role === 'orga'
}
