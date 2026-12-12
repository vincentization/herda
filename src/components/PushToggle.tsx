// Push notifications on/off for this device. One switch for every kind of notification
// (Brötchen-Erinnerung, Gruscheln, and whatever comes later). In the app you always see everything.
import { useState } from 'react'
import { usePush } from '../lib/push'
import { ErrorText, Slip } from './ui'

/** `card`: wrapped in its own "Benachrichtigungen" card (Profil). Renders nothing where push can't work. */
export function PushToggle({ card }: { card?: boolean }) {
  const push = usePush()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (!push.available || push.loading) return null

  const toggle = async (on: boolean) => {
    setBusy(true)
    setError('')
    try {
      await (on ? push.enable() : push.disable())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Das hat nicht geklappt.')
    } finally {
      setBusy(false)
    }
  }

  const toggleRow = (
    <div style={{ alignSelf: 'stretch' }}>
      <label className="switch-row">
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ font: '600 14px/1.3 var(--font-ui)' }}>{card ? 'Aufs Handy schicken' : 'Benachrichtigungen erlauben'}</div>
          <div style={{ font: 'var(--type-caption)', color: 'var(--ink-3)', marginTop: 2 }}>
            {card ? 'Brötchen-Erinnerung, Gruscheln und alles, was dazukommt' : 'z. B. abends um 20 Uhr für die Brötchen'}
          </div>
        </div>
        <input type="checkbox" role="switch" className="hd-switch" checked={push.enabled} disabled={busy} onChange={(e) => void toggle(e.target.checked)} />
      </label>
      <ErrorText>{error}</ErrorText>
    </div>
  )
  if (!card) return toggleRow
  return (
    <Slip>
      <div className="hd-slip__title">Benachrichtigungen</div>
      <div style={{ font: 'var(--type-caption)', color: 'var(--ink-3)', marginTop: 4, textWrap: 'pretty' }}>
        In der App siehst du immer alles. Hier wählst du, ob es auch aufs Handy kommt.
      </div>
      <div style={{ marginTop: 10 }}>{toggleRow}</div>
    </Slip>
  )
}
