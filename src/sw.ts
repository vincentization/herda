/// <reference lib="webworker" />
// Service worker: offline precache (vite-plugin-pwa injects the manifest) + Web-Push.
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching'
import { clientsClaim } from 'workbox-core'

declare let self: ServiceWorkerGlobalScope

cleanupOutdatedCaches()
precacheAndRoute(self.__WB_MANIFEST)
self.skipWaiting()
clientsClaim()

/** `badge`: open tasks + unread news (convex/inbox.ts), shown on the app icon. */
type PushPayload = { title: string; body: string; url?: string; tag?: string; badge?: number }

type BadgeNavigator = WorkerNavigator & { setAppBadge?: (n?: number) => Promise<void> }

self.addEventListener('push', (event) => {
  if (!event.data) return
  const data = event.data.json() as PushPayload
  const nav = self.navigator as BadgeNavigator
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(data.title, {
        body: data.body,
        tag: data.tag,
        icon: '/pwa-192x192.png',
        badge: '/pwa-64x64.png',
        data: { url: data.url ?? '/' },
      }),
      data.badge !== undefined && nav.setAppBadge ? nav.setAppBadge(data.badge).catch(() => {}) : undefined,
    ]),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL((event.notification.data as { url?: string } | undefined)?.url ?? '/', self.location.origin).href
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const open = windows.find((w) => new URL(w.url).origin === self.location.origin)
      if (open) {
        await open.focus()
        await open.navigate(url)
      } else {
        await self.clients.openWindow(url)
      }
    })(),
  )
})
