// Short "add herda to your home screen" card, shown on the welcome screen.
// Hidden when herda already runs as an installed app, and on desktops without an install prompt.
import { isInstalled, platform, useInstallPrompt } from '../lib/install'
import { Button, Slip } from './ui'

export function InstallHint() {
  const install = useInstallPrompt()
  if (isInstalled()) return null
  const device = platform()
  if (device === 'other' && !install) return null

  return (
    <Slip callout>
      <div className="hd-eyebrow" style={{ color: 'var(--terracotta-deep)' }}>herda als App</div>
      <div style={{ font: 'var(--type-body-s)', marginTop: 6, textWrap: 'pretty' }}>
        Leg herda auf deinen Home-Bildschirm. So öffnet es sich wie eine App{device === 'ios' ? ' und du bekommst Benachrichtigungen' : ''}.
      </div>
      {install ? (
        <Button size="sm" style={{ marginTop: 10 }} onClick={() => void install()}>
          App installieren
        </Button>
      ) : (
        <ol style={{ font: 'var(--type-body-s)', color: 'var(--ink-2)', margin: '8px 0 0', paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 4 }}>
          {device === 'ios' ? (
            <>
              <li>Tippe in Safari auf „Teilen“ (Quadrat mit Pfeil nach oben, evtl. zuerst auf „•••“).</li>
              <li>Wähle „Zum Home-Bildschirm“ und tippe auf „Hinzufügen“.</li>
            </>
          ) : (
            <>
              <li>Tippe im Browser oben rechts auf „⋮“.</li>
              <li>Wähle „App installieren“ oder „Zum Startbildschirm hinzufügen“.</li>
            </>
          )}
        </ol>
      )}
    </Slip>
  )
}
