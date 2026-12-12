// Neuigkeiten: the bell's number (open tasks + unread news), the app icon badge, and which
// toasts were already shown on this device (each toast shows once, then lives in Neuigkeiten).
import { useEffect, useSyncExternalStore } from 'react'
import { useQuery } from 'convex/react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { todayISO } from './dates'

/** Bell / badge number for the active trip; undefined while loading. */
export function useInboxCount(tripId: Id<'trips'> | undefined): number | undefined {
  return useQuery(api.inbox.count, { tripId, today: todayISO() })
}

/** "9+" from 10 on, like the design. */
export function badgeLabel(n: number): string {
  return n > 9 ? '9+' : String(n)
}

type BadgeNavigator = Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> }

/** Keeps the app icon badge (installed PWA) in step with the bell. Push messages set it while the app is closed. */
export function useAppBadge(count: number | undefined) {
  useEffect(() => {
    if (count === undefined) return
    const nav = navigator as BadgeNavigator
    if (!nav.setAppBadge) return
    void (count > 0 ? nav.setAppBadge(count) : (nav.clearAppBadge?.() ?? nav.setAppBadge(0))).catch(() => {})
  }, [count])
}

const SHOWN_KEY = 'herda.toasts.shown'

function shownSet(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(SHOWN_KEY) ?? '[]') as string[])
  } catch {
    return new Set()
  }
}

/** Whether the toast with this key was already shown here. */
export function toastShown(key: string): boolean {
  return shownSet().has(key)
}

const shownListeners = new Set<() => void>()

export function markToastShown(key: string) {
  const keys = [...shownSet(), key].slice(-100)
  localStorage.setItem(SHOWN_KEY, JSON.stringify(keys))
  shownListeners.forEach((l) => l())
}

/** toastShown as a hook: re-renders when the toast gets closed (e.g. the install hint, see PushPrompt). */
export function useToastShown(key: string): boolean {
  return useSyncExternalStore(
    (l) => {
      shownListeners.add(l)
      return () => shownListeners.delete(l)
    },
    () => toastShown(key),
  )
}

/** "5 Min", "1 Std", "Gestern", "Mo", "3. Aug" */
export function timeAgo(at: number, now = Date.now()): string {
  const min = Math.floor((now - at) / 60000)
  if (min < 1) return 'Jetzt'
  if (min < 60) return `${min} Min`
  const then = new Date(at)
  const today = new Date(now)
  const dayDiff = Math.round((new Date(today.toDateString()).getTime() - new Date(then.toDateString()).getTime()) / 86400000)
  if (dayDiff === 0) return `${Math.floor(min / 60)} Std`
  if (dayDiff === 1) return 'Gestern'
  if (dayDiff < 7) return then.toLocaleDateString('de-CH', { weekday: 'short' }).replace('.', '')
  return then.toLocaleDateString('de-CH', { day: 'numeric', month: 'short' })
}
