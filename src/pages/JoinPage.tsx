// Join a trip via its invite link /j/<code> (outside the AppShell, works signed out).
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useConvexAuth, useMutation, useQuery } from 'convex/react'
import { ConvexError } from 'convex/values'
import { api } from '../../convex/_generated/api'
import { Button, ErrorText, Loading } from '../components/ui'
import { dateRange } from '../lib/dates'

function errorText(e: unknown): string {
  return e instanceof ConvexError && typeof e.data === 'string' ? e.data : 'Das hat nicht geklappt. Versuch es nochmal.'
}

export default function JoinPage() {
  const { code = '' } = useParams()
  const navigate = useNavigate()
  const { isLoading, isAuthenticated } = useConvexAuth()
  const preview = useQuery(api.invitations.previewCode, { code })
  const joinByCode = useMutation(api.invitations.joinByCode)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (isLoading || preview === undefined) return <div className="app"><Loading /></div>

  async function join() {
    setBusy(true)
    setError(null)
    try {
      await joinByCode({ code })
      navigate('/', { replace: true })
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
    }
  }

  return (
    <div className="app">
      <div style={{ padding: '36px 20px 0', display: 'flex', flexDirection: 'column', gap: 22 }}>
        <div style={{ padding: '0 4px' }}>
          <span className="hd-wordmark" style={{ fontSize: 52, lineHeight: 1 }}>herda</span>
          <div style={{ font: 'var(--type-body)', color: 'var(--ink-2)', marginTop: 12, maxWidth: 260, textWrap: 'pretty' }}>
            Gruppenreisen planen, ohne 80 Nachrichten im Chat.
          </div>
        </div>
        <div className="hd-slip hd-slip--l">
          <span className="hd-tape" />
          {preview === null ? (
            <>
              <div className="hd-eyebrow" style={{ color: 'var(--terracotta-deep)' }}>Reise-Link</div>
              <div style={{ font: 'var(--type-body)', marginTop: 14, textWrap: 'pretty' }}>
                Diesen Reise-Link („{code}“) gibt es nicht. Frag die Orga nach dem aktuellen Link.
              </div>
              <Button style={{ marginTop: 14 }} onClick={() => navigate('/', { replace: true })}>Zur Startseite</Button>
            </>
          ) : (
            <>
              <div className="hd-eyebrow">Reise beitreten</div>
              <div style={{ font: 'var(--type-display-m)', marginTop: 10 }}>{preview.name}</div>
              <div style={{ font: 'var(--type-meta)', color: 'var(--ink-2)', marginTop: 4 }}>{dateRange(preview.startDate, preview.endDate)}</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 16 }}>
                {isAuthenticated ? (
                  <Button variant="primary" disabled={busy} onClick={() => void join()} style={{ width: '100%', justifyContent: 'center' }}>
                    Beitreten
                  </Button>
                ) : (
                  <>
                    <div style={{ font: 'var(--type-body-s)', color: 'var(--ink-2)' }}>Melde dich an oder erstell ein Konto. Danach wählst du aus, wer du auf der Liste bist.</div>
                    <Button
                      variant="primary"
                      onClick={() => navigate(`/anmelden?next=${encodeURIComponent(`/j/${code}`)}`)}
                      style={{ width: '100%', justifyContent: 'center' }}
                    >
                      Anmelden &amp; beitreten
                    </Button>
                  </>
                )}
                <ErrorText>{error}</ErrorText>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
