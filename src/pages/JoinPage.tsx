// Join a trip via its invite link /j/<code> (outside the AppShell, works signed out).
// Signed out, everything happens right here: enter your email (new or existing account, no need to
// choose), confirm with the link or the 6-digit code from the mail, then pick your name ("Wer bist du?").
// Once signed in, the join happens by itself.
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useConvexAuth, useMutation, useQuery } from 'convex/react'
import { ConvexError } from 'convex/values'
import { useSendEmailMagicLink } from '@convex-dev/auth/methods/email-magic-link/react'
import { api } from '../../convex/_generated/api'
import { Sent } from '../components/EmailSent'
import { JoinSteps } from '../components/JoinSteps'
import { Button, ErrorText, Loading } from '../components/ui'
import { sendErrorText } from '../lib/authErrors'
import { dateRange } from '../lib/dates'
import { forgetJoin, pendingJoin, rememberJoin } from '../lib/pendingJoin'

function errorText(e: unknown): string {
  return e instanceof ConvexError && typeof e.data === 'string' ? e.data : 'Das hat nicht geklappt. Versuch es nochmal.'
}

const fullWidth = { width: '100%', justifyContent: 'center' } as const

export default function JoinPage() {
  const { code = '' } = useParams()
  const navigate = useNavigate()
  const { isLoading, isAuthenticated } = useConvexAuth()
  const preview = useQuery(api.invitations.previewCode, { code })
  const joinByCode = useMutation(api.invitations.joinByCode)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Came back here after signing in (same tab or the mail's link in a new one): join without another tap.
  const [auto] = useState(() => pendingJoin() === code)
  const started = useRef(false)

  async function join() {
    setBusy(true)
    setError(null)
    try {
      await joinByCode({ code })
      forgetJoin()
      navigate('/', { replace: true })
    } catch (e) {
      forgetJoin()
      setError(errorText(e))
      setBusy(false)
    }
  }

  useEffect(() => {
    if (!isAuthenticated || !auto || !preview || started.current) return
    started.current = true
    void join()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once, when signed in and the trip is known
  }, [isAuthenticated, auto, preview])

  // Signed out on a valid link: remember it, so any way of signing in ends up back here.
  // A link that doesn't (or no longer) exist is forgotten, or the app would keep coming back to it.
  useEffect(() => {
    if (preview === null) forgetJoin()
    else if (!isLoading && !isAuthenticated && preview) rememberJoin(code)
  }, [isLoading, isAuthenticated, preview, code])

  if (isLoading || preview === undefined) return <div className="app"><Loading /></div>

  if (preview === null) {
    return (
      <Shell>
        <div className="hd-eyebrow" style={{ color: 'var(--terracotta-deep)' }}>Reise-Link</div>
        <div style={{ font: 'var(--type-body)', marginTop: 14, textWrap: 'pretty' }}>
          Diesen Reise-Link („{code}“) gibt es nicht. Frag die Orga nach dem aktuellen Link.
        </div>
        <Button style={{ marginTop: 14 }} onClick={() => navigate('/', { replace: true })}>Zur Startseite</Button>
      </Shell>
    )
  }

  const trip = (
    <>
      <div className="hd-eyebrow">Du bist eingeladen</div>
      <div style={{ font: 'var(--type-display-m)', marginTop: 10 }}>{preview.name}</div>
      <div style={{ font: 'var(--type-meta)', color: 'var(--ink-2)', marginTop: 4 }}>{dateRange(preview.startDate, preview.endDate)}</div>
    </>
  )

  if (isAuthenticated) {
    return (
      <Shell>
        {trip}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 16 }}>
          {auto && !error ? (
            <div style={{ font: 'var(--type-body-s)', color: 'var(--ink-2)' }}>Du trittst der Reise bei …</div>
          ) : (
            <Button variant="primary" disabled={busy} onClick={() => void join()} style={fullWidth}>
              Beitreten
            </Button>
          )}
          <ErrorText>{error}</ErrorText>
        </div>
      </Shell>
    )
  }

  return <SignedOutJoin code={code}>{trip}</SignedOutJoin>
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="app">
      <div style={{ padding: '36px 20px 40px', display: 'flex', flexDirection: 'column', gap: 22 }}>
        <div style={{ padding: '0 4px' }}>
          <span className="hd-wordmark" style={{ fontSize: 40, lineHeight: 1 }}>herda</span>
          <div style={{ font: 'var(--type-body-s)', color: 'var(--ink-2)', marginTop: 8, maxWidth: 260, textWrap: 'pretty' }}>
            Gruppenreisen ohne Chaos oder so
          </div>
        </div>
        <div className="hd-slip hd-slip--l">
          <span className="hd-tape" />
          {children}
        </div>
      </div>
    </div>
  )
}

/** One email field for everyone: the mail signs in an existing account or creates a new one. */
function SignedOutJoin({ code, children }: { code: string; children: ReactNode }) {
  const navigate = useNavigate()
  const { sendMagicLink, pending } = useSendEmailMagicLink(api.auth)
  const [email, setEmail] = useState('')
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const to = email.trim()
    if (!to) return
    setError(null)
    rememberJoin(code)
    const result = await sendMagicLink({ email: to })
    if (result.success) setSentTo(to)
    else setError(sendErrorText(result.userError))
  }

  return (
    <Shell>
      {children}
      <div style={{ marginTop: 18 }}>
        <JoinSteps current={sentTo ? 2 : 1} />
      </div>
      {sentTo ? (
        <Sent onBack={() => setSentTo(null)} back="Andere Adresse verwenden" codeFor={sentTo}>
          Schau in dein Postfach: Wir haben dir eine Mail an <strong>{sentTo}</strong> geschickt.
        </Sent>
      ) : (
        <form onSubmit={(e) => void submit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 16 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ font: '600 12px var(--font-ui)', color: 'var(--ink-2)' }}>Deine E-Mail</span>
            <input
              name="email"
              type="email"
              className="hd-input"
              autoComplete="email"
              placeholder="nina@beispiel.ch"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              style={{ width: '100%', boxSizing: 'border-box' }}
            />
          </label>
          <div style={{ font: 'var(--type-meta)', color: 'var(--ink-3)', textWrap: 'pretty' }}>
            Egal ob neu oder schon dabei: Du bekommst eine Mail mit einem Link und einem Code. Kein Passwort nötig.
          </div>
          <Button type="submit" variant="primary" disabled={pending} style={{ ...fullWidth, marginTop: 2 }}>
            {pending ? 'Sende …' : 'Weiter'}
          </Button>
          <ErrorText>{error}</ErrorText>
          <button
            type="button"
            onClick={() => navigate(`/anmelden?next=${encodeURIComponent(`/j/${code}`)}`)}
            style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', font: 'var(--type-meta)', color: 'var(--ink-2)', textDecoration: 'underline', alignSelf: 'center' }}
          >
            Ich melde mich lieber mit Passwort an
          </button>
        </form>
      )}
    </Shell>
  )
}
