// "Add to home screen" support: which device we're on, whether herda already runs
// as an installed app, and the browser's own install prompt where there is one
// (Chrome/Edge on Android and desktop; Safari has none, so iOS gets instructions).
import { useSyncExternalStore } from 'react'
import { useToastShown } from './notifications'

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferredPrompt: BeforeInstallPromptEvent | null = null
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

// The event fires once, early, so listen from startup (this module is imported by main.tsx).
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferredPrompt = e as BeforeInstallPromptEvent
    notify()
  })
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null
    notify()
  })
}

export type Platform = 'ios' | 'android' | 'other'

export function platform(): Platform {
  const ua = navigator.userAgent
  // iPadOS reports itself as a Mac; touch support gives it away.
  if (/iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios'
  if (/Android/.test(ua)) return 'android'
  return 'other'
}

/** True when herda runs from the home screen rather than in a browser tab. */
export function isInstalled(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
}

/** The browser's install prompt, or null where the browser offers none (yet). Resolves to whether it was installed. */
export function useInstallPrompt(): (() => Promise<boolean>) | null {
  const available = useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => deferredPrompt !== null,
  )
  if (!available) return null
  return async () => {
    const e = deferredPrompt
    if (!e) return false
    await e.prompt()
    const { outcome } = await e.userChoice
    // A prompt can only be used once.
    deferredPrompt = null
    notify()
    return outcome === 'accepted'
  }
}

/** Worth suggesting here: not installed yet, and a phone (steps) or a browser with its own install prompt. */
export function useOfferInstall(): boolean {
  const install = useInstallPrompt()
  return !isInstalled() && (platform() !== 'other' || install !== null)
}

/** NotificationToast key of the "herda als App" hint. */
export const INSTALL_TOAST_KEY = 'install'

/**
 * The "herda als App" hint is still waiting: it stays the first toast until it is closed (or herda
 * got installed), and only after that herda asks about notifications (PushPrompt).
 */
export function useInstallHintPending(): boolean {
  const offer = useOfferInstall()
  const dismissed = useToastShown(INSTALL_TOAST_KEY)
  return offer && !dismissed
}
