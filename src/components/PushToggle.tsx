// "Erinnerung um 20 Uhr" on/off for this device.
import { useState } from 'react'
import { usePush } from '../lib/push'
import { Checkbox, ErrorText, Slip } from './ui'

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
      <Checkbox plain label="Abends um 20 Uhr an die Brötchen erinnern" checked={push.enabled} disabled={busy} onChange={(on) => void toggle(on)} />
      <ErrorText>{error}</ErrorText>
    </div>
  )
  if (!card) return toggleRow
  return (
    <Slip>
      <div className="hd-slip__title">Benachrichtigungen</div>
      <div style={{ marginTop: 8 }}>{toggleRow}</div>
    </Slip>
  )
}
