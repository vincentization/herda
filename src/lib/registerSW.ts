// Registers the service worker and keeps the installed app up to date.
//
// Browsers only look for a new sw.js on a full page load, and an app added to
// the home screen (iOS especially) is usually resumed from memory instead of
// loaded again, so it could keep running an old build for weeks. Here we also
// check whenever the app comes back to the foreground. With registerType
// 'autoUpdate' and skipWaiting() in sw.ts, a new version activates right away
// and the page reloads itself onto it.
import { registerSW } from 'virtual:pwa-register'

const MIN_CHECK_INTERVAL_MS = 60_000

export function setupServiceWorker() {
  if (!('serviceWorker' in navigator)) return

  registerSW({
    immediate: true,
    onRegisteredSW(swUrl, registration) {
      if (!registration) return
      let lastCheck = 0

      const checkForUpdate = async () => {
        if (registration.installing || !navigator.onLine) return
        if (Date.now() - lastCheck < MIN_CHECK_INTERVAL_MS) return
        lastCheck = Date.now()
        try {
          // Skip the update check when the server is unreachable, so an
          // offline launch doesn't log an error.
          const res = await fetch(swUrl, { cache: 'no-store', headers: { 'cache-control': 'no-cache' } })
          if (res.status === 200) await registration.update()
        } catch {
          // Offline or flaky network: try again next time.
        }
      }

      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') void checkForUpdate()
      })
      window.addEventListener('focus', () => void checkForUpdate())
    },
  })
}
