// In-app toasts (design "Einstieg: Glocke & Toast"): each notification is shown once as a toast,
// then it waits in Neuigkeiten. For now: Gruscheln, from 20 Uhr the Brötchen question, and (not installed
// yet) the hint to put herda on the home screen. That hint comes first and stays until it is closed with ×
// (or herda got installed); only after it herda asks about notifications (PushPrompt).
import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useMutation, useQuery } from 'convex/react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { todayISO } from '../lib/dates'
import { INSTALL_TOAST_KEY, useInstallHintPending, useInstallPrompt } from '../lib/install'
import { markToastShown, toastShown } from '../lib/notifications'
import { InstallHint } from './InstallHint'
import { Avatar, Button, Sheet } from './ui'

/** Same hour as the push reminder (convex/pushNode.ts). */
const ROLLS_HOUR = 20
const GRUSCHEL_MS = 8000

/** Current hour, updated every minute (so the 20-Uhr toast appears while the app is open). */
function useHour(): number {
  const [hour, setHour] = useState(() => new Date().getHours())
  useEffect(() => {
    const t = window.setInterval(() => setHour(new Date().getHours()), 60_000)
    return () => window.clearInterval(t)
  }, [])
  return hour
}

export function NotificationToast({ tripId }: { tripId: Id<'trips'> | undefined }) {
  const inbox = useQuery(api.inbox.list, { tripId, today: todayISO() })
  const gruscheln = useMutation(api.friends.gruscheln)
  const dismiss = useMutation(api.friends.dismiss)
  const navigate = useNavigate()
  const { search } = useLocation()
  // Bumped on close so the next toast (if any) is picked.
  const [, setTick] = useState(0)
  const [busy, setBusy] = useState(false)
  const hour = useHour()
  const showInstall = useInstallHintPending()
  const install = useInstallPrompt()
  const [installSheet, setInstallSheet] = useState(false)

  const gruschel = inbox?.news.find((n) => n.unread && !toastShown(`gruschel:${n.id}`))
  const rollsFor = inbox?.needs.rollsFor
  const rollsKey = rollsFor ? `broetchen:${tripId}:${rollsFor}` : null
  const showRolls = rollsKey !== null && hour >= ROLLS_HOUR && !toastShown(rollsKey) && !new URLSearchParams(search).has('broetchen')

  const toast = showInstall ? { key: INSTALL_TOAST_KEY } : gruschel ? { key: `gruschel:${gruschel.id}` } : showRolls ? { key: rollsKey } : null
  const close = () => {
    if (toast) markToastShown(toast.key)
    setTick((t) => t + 1)
  }

  // Gruscheln is a quick hello: it goes away by itself (still unread in Neuigkeiten), counted from when it shows.
  const gruschelKey = !showInstall && gruschel ? `gruschel:${gruschel.id}` : null
  useEffect(() => {
    if (!gruschelKey) return
    const t = window.setTimeout(() => {
      markToastShown(gruschelKey)
      setTick((n) => n + 1)
    }, GRUSCHEL_MS)
    return () => window.clearTimeout(t)
  }, [gruschelKey])

  const sheet = installSheet && (
    <Sheet title="herda als App" onClose={() => setInstallSheet(false)}>
      <div style={{ padding: '14px 4px 0' }}>
        <InstallHint />
      </div>
    </Sheet>
  )

  if (!toast) return sheet || null

  if (toast.key === INSTALL_TOAST_KEY) {
    return (
      <>
      <div className="notify-toast-region">
        <div className="notify-toast notify-toast--task" role="status">
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="hd-eyebrow" style={{ color: 'var(--terracotta-deep)' }}>herda als App</div>
            <div style={{ font: '600 14px/1.3 var(--font-ui)', marginTop: 2 }}>Leg herda auf deinen Home-Bildschirm</div>
          </div>
          <Button
            size="sm"
            variant="primary"
            onClick={() => {
              // Stays until closed with ×; only a confirmed install takes it away by itself.
              if (install) void install().then((installed) => installed && close())
              else setInstallSheet(true)
            }}
          >
            {install ? 'Installieren' : 'So geht’s'}
          </Button>
          <button type="button" className="notify-toast__close" aria-label="Schließen" onClick={close}>
            ×
          </button>
        </div>
      </div>
      {sheet}
      </>
    )
  }

  if (gruschel) {
    const back = () => {
      setBusy(true)
      gruscheln({ userId: gruschel.from.id })
        .catch(() => dismiss({ id: gruschel.id }))
        .finally(() => {
          setBusy(false)
          close()
        })
    }
    return (
      <div className="notify-toast-region">
        <div className="notify-toast" role="status">
          <span className="notify-toast__tape" aria-hidden="true" />
          <button
            type="button"
            onClick={() => {
              close()
              navigate(`/extras/freunde/${gruschel.from.id}`)
            }}
            style={{ all: 'unset', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 }}
          >
            <Avatar person={gruschel.from} />
            <div style={{ font: '600 14px/1.3 var(--font-ui)', minWidth: 0 }}>{gruschel.from.name} hat dich gegruschelt</div>
          </button>
          <Button size="sm" disabled={busy} onClick={back}>
            Zurück
          </Button>
          <button type="button" className="notify-toast__close" aria-label="Schließen" onClick={close}>
            ×
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="notify-toast-region">
      <div className="notify-toast notify-toast--task" role="status">
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="hd-eyebrow" style={{ color: 'var(--terracotta-deep)' }}>Erinnerung · Frühstück morgen</div>
          <div style={{ font: '600 14px/1.3 var(--font-ui)', marginTop: 2 }}>Wie viele Brötchen willst du?</div>
        </div>
        <Button
          size="sm"
          variant="primary"
          onClick={() => {
            close()
            navigate('/?broetchen')
          }}
        >
          Eintragen
        </Button>
        <button type="button" className="notify-toast__close" aria-label="Schließen" onClick={close}>
          ×
        </button>
      </div>
    </div>
  )
}
