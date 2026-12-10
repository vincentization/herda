// Web-Push on this device: subscribe / unsubscribe for all notifications (Brötchen, Gruscheln, …).
// iPhone/iPad: only works once herda is added to the home screen (iOS 16.4+).
import { useEffect, useState } from 'react'
import { useMutation, useQuery } from 'convex/react'
import { api } from '../../convex/_generated/api'

export const pushSupported = typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4)
  const raw = atob((base64url + pad).replace(/-/g, '+').replace(/_/g, '/'))
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

async function currentSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported) return null
  const reg = await navigator.serviceWorker.getRegistration()
  return (await reg?.pushManager.getSubscription()) ?? null
}

/** State of push on this device, plus enable/disable. */
export function usePush() {
  const publicKey = useQuery(api.push.publicKey)
  const subscribe = useMutation(api.push.subscribe)
  const unsubscribe = useMutation(api.push.unsubscribe)
  const [endpoint, setEndpoint] = useState<string | null | undefined>(undefined)
  const registered = useQuery(api.push.isSubscribed, endpoint ? { endpoint } : 'skip')

  useEffect(() => {
    void currentSubscription().then((s) => setEndpoint(s?.endpoint ?? null))
  }, [])

  const enable = async () => {
    if (!pushSupported || !publicKey) throw new Error('Benachrichtigungen gehen auf diesem Gerät nicht.')
    const permission = await Notification.requestPermission()
    if (permission !== 'granted') throw new Error('Benachrichtigungen sind im Browser blockiert.')
    const reg = await navigator.serviceWorker.ready
    const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) }))
    const json = sub.toJSON()
    if (!json.keys?.p256dh || !json.keys.auth) throw new Error('Benachrichtigungen konnten nicht eingerichtet werden.')
    await subscribe({ endpoint: sub.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth })
    setEndpoint(sub.endpoint)
  }

  const disable = async () => {
    const sub = await currentSubscription()
    if (!sub) return
    await unsubscribe({ endpoint: sub.endpoint })
    await sub.unsubscribe()
    setEndpoint(null)
  }

  return {
    /** false: browser can't, or the server has no VAPID key configured. */
    available: pushSupported && !!publicKey,
    loading: publicKey === undefined || endpoint === undefined || (!!endpoint && registered === undefined),
    enabled: !!endpoint && registered === true,
    enable,
    disable,
  }
}
