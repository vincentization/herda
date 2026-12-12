// "Benachrichtigungen einschalten": asks people who haven't turned push on yet on this device.
// Übersicht: with "Später" (comes back after two weeks). Neuigkeiten: always, while push is off.
// On an iPhone in Safari push only works from the home screen, so there it says how to get there.
// Waits while the "herda als App" toast is still open: first the app on the home screen, then notifications.
import { useState } from 'react'
import { isInstalled, platform, useInstallHintPending } from '../lib/install'
import { usePush } from '../lib/push'
import { BellIcon } from './NotificationBell'
import { Button, ErrorText, Slip } from './ui'

const LATER_KEY = 'herda.pushPrompt.later'
const LATER_MS = 14 * 24 * 60 * 60 * 1000

function snoozed(): boolean {
  const at = Number(localStorage.getItem(LATER_KEY) ?? 0)
  return Date.now() - at < LATER_MS
}

export function PushPrompt({ dismissible, style }: { dismissible?: boolean; style?: React.CSSProperties }) {
  const push = usePush()
  const [hidden, setHidden] = useState(() => dismissible === true && snoozed())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const installFirst = useInstallHintPending()
  if (hidden || installFirst) return null

  const iosBrowser = platform() === 'ios' && !isInstalled()
  const denied = typeof Notification !== 'undefined' && Notification.permission === 'denied'
  if (!iosBrowser && (!push.available || push.loading || push.enabled)) return null
  // Blocked in the browser: nothing to tap here, so only Neuigkeiten mentions it.
  if (denied && dismissible) return null

  const later = () => {
    localStorage.setItem(LATER_KEY, String(Date.now()))
    setHidden(true)
  }
  const enable = async () => {
    setBusy(true)
    setError('')
    try {
      await push.enable()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Das hat nicht geklappt.')
    } finally {
      setBusy(false)
    }
  }

  const text = iosBrowser
    ? 'Auf dem iPhone kommen Benachrichtigungen nur, wenn herda auf dem Home-Bildschirm liegt: Teilen-Symbol › „Zum Home-Bildschirm“, dann dort einschalten.'
    : denied
      ? 'Benachrichtigungen sind für herda im Browser blockiert. Erlaube sie in den Website-Einstellungen, dann kannst du sie hier einschalten.'
      : 'Damit du die Brötchen-Erinnerung um 20 Uhr und Gruscheln auch mitbekommst, wenn die App zu ist.'

  return (
    <Slip callout style={style}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        <div className="push-prompt__icon">
          <BellIcon />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="hd-slip__title">Benachrichtigungen einschalten</div>
          <div style={{ font: 'var(--type-body-s)', color: 'var(--ink-2)', marginTop: 4, textWrap: 'pretty' }}>{text}</div>
          {(!iosBrowser && !denied) || dismissible ? (
            <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
              {!iosBrowser && !denied && (
                <Button size="sm" variant="primary" disabled={busy} onClick={() => void enable()}>
                  Einschalten
                </Button>
              )}
              {dismissible && (
                <Button size="sm" variant="ghost" onClick={later}>
                  Später
                </Button>
              )}
            </div>
          ) : null}
          <ErrorText>{error}</ErrorText>
        </div>
      </div>
    </Slip>
  )
}
