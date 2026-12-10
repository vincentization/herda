// "Maya hat dich gegruschelt!" — shown on top of every screen until dismissed or answered.
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useMutation, useQuery } from 'convex/react'
import { api } from '../../convex/_generated/api'
import { Avatar, Button, Slip } from './ui'

export function GruschelBanner() {
  const incoming = useQuery(api.friends.incoming)
  const dismiss = useMutation(api.friends.dismiss)
  const gruscheln = useMutation(api.friends.gruscheln)
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)

  const g = incoming?.[0]
  if (!g) return null
  const more = incoming.length - 1

  const run = (action: () => Promise<unknown>) => {
    setBusy(true)
    // Gruscheln back can fail (e.g. they're no longer a friend): then just mark it seen.
    action()
      .catch(() => dismiss({ id: g.id }))
      .finally(() => setBusy(false))
  }

  return (
    <div style={{ padding: '10px 16px 0' }}>
      <Slip tape="terracotta" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <button
          type="button"
          onClick={() => navigate(`/extras/freunde/${g.from.id}`)}
          style={{ all: 'unset', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 }}
        >
          <Avatar person={g.from} />
          <div style={{ minWidth: 0 }}>
            <div className="hd-slip__title">{g.from.name} hat dich gegruschelt!</div>
            {more > 0 && (
              <div style={{ font: 'var(--type-caption)', color: 'var(--ink-3)', marginTop: 2 }}>
                und {more} {more === 1 ? 'weitere Person' : 'weitere'}
              </div>
            )}
          </div>
        </button>
        <div style={{ display: 'flex', gap: 6, flex: 'none' }}>
          <Button size="sm" variant="primary" disabled={busy} onClick={() => run(() => gruscheln({ userId: g.from.id }))}>
            Zurück&shy;gruscheln
          </Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => run(() => dismiss({ id: g.id }))}>
            OK
          </Button>
        </div>
      </Slip>
    </div>
  )
}
