// LOGIN (design: "Herda App v4 DE" → LOGIN). Email + password, or a sign-in link by email (same account).
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { useConvexAuth } from 'convex/react'
import { useSendEmailMagicLink, type SendResult } from '@convex-dev/auth/methods/email-magic-link/react'
import { useSignInWithEmailPassword, useStartPasswordRecovery } from '@convex-dev/auth/methods/email-password/react'
import { api } from '../../convex/_generated/api'
import { Button, ErrorText, Loading } from '../components/ui'
import { passwordErrorText } from '../lib/authErrors'

/** sessionStorage key for the page to open after sign-in (read by MagicLinkPage). */
const NEXT_KEY = 'herda.next'

function safeNext(next: string | null): string | null {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : null
}

function sendErrorText(userError: Extract<SendResult, { success: false }>['userError']): string {
  switch (userError.error) {
    case 'INVALID_EMAIL':
      return 'Das ist keine gültige E-Mail-Adresse.'
    case 'RATE_LIMITED':
      return `Zu viele Versuche. Versuch es in ${Math.max(1, Math.ceil(userError.retryAfterMs / 60_000))} Min nochmal.`
    case 'OTHER_ERROR':
      return 'Der Link konnte nicht gesendet werden. Versuch es nochmal.'
    default:
      return userError satisfies never
  }
}

/** Sign in to an existing account, or create a new one (magic link only). */
type Intent = 'signin' | 'signup'

const labelStyle = { display: 'flex', flexDirection: 'column', gap: 6 } as const
const labelText = { font: '600 12px var(--font-ui)', color: 'var(--ink-2)' } as const
const fullWidth = { width: '100%', justifyContent: 'center' } as const

/** "Link gesendet" confirmation, for the sign-in link as well as password recovery. */
function Sent({ children, onBack, back }: { children: ReactNode; onBack: () => void; back: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 14 }}>
      <div style={{ font: 'var(--type-body)', textWrap: 'pretty' }}>{children}</div>
      <div style={{ font: 'var(--type-meta)', color: 'var(--ink-2)' }}>Öffne ihn in diesem Browser. Er gilt 10 Minuten.</div>
      <div>
        <Button variant="ghost" size="sm" onClick={onBack}>{back}</Button>
      </div>
    </div>
  )
}

function Or() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, font: 'var(--type-meta)', color: 'var(--ink-3)' }}>
      <span style={{ flex: 1, height: 1.5, background: 'var(--paper-sunk)' }} />
      oder
      <span style={{ flex: 1, height: 1.5, background: 'var(--paper-sunk)' }} />
    </div>
  )
}

/**
 * The usual sign-in: email + password, "Passwort vergessen?" next to the password and,
 * below, a passwordless alternative that mails a sign-in link to the same address.
 */
function SignInForm({ email, setEmail }: { email: string; setEmail: (v: string) => void }) {
  const { signIn, pending: signingIn } = useSignInWithEmailPassword(api.auth)
  const { startPasswordRecovery, pending: recovering } = useStartPasswordRecovery(api.auth)
  const { sendMagicLink, pending: sendingLink } = useSendEmailMagicLink(api.auth)
  const emailRef = useRef<HTMLInputElement>(null)
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState<{ to: string; kind: 'link' | 'recovery' } | null>(null)

  /** The address for the link buttons, or null (and focus the field) when it is missing. */
  function address(): string | null {
    const a = email.trim()
    if (a) return a
    setError('Gib zuerst deine E-Mail-Adresse ein.')
    emailRef.current?.focus()
    return null
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const result = await signIn({ email: email.trim(), password })
    if (result.status === 'error') setError(passwordErrorText(result.userError))
    // On success the auth provider flips isAuthenticated and LoginPage redirects.
  }

  async function sendLink() {
    setError(null)
    const to = address()
    if (!to) return
    const result = await sendMagicLink({ email: to })
    if (result.success) setSent({ to, kind: 'link' })
    else setError(sendErrorText(result.userError))
  }

  async function forgot() {
    setError(null)
    const to = address()
    if (!to) return
    const result = await startPasswordRecovery({ email: to })
    if (result.success) setSent({ to: result.sentTo, kind: 'recovery' })
    else setError(passwordErrorText(result.userError))
  }

  if (sent) {
    return sent.kind === 'link' ? (
      <Sent onBack={() => setSent(null)} back="Zurück">
        Wir haben dir einen Anmeldelink an <strong>{sent.to}</strong> geschickt.
      </Sent>
    ) : (
      <Sent onBack={() => setSent(null)} back="Zurück">
        Falls es zu <strong>{sent.to}</strong> ein Konto gibt, haben wir dir einen Link zum Zurücksetzen des Passworts geschickt.
      </Sent>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 14 }}>
      <form onSubmit={(e) => void submit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <label style={labelStyle}>
          <span style={labelText}>E-Mail</span>
          <input
            ref={emailRef}
            name="email"
            type="email"
            className="hd-input"
            autoComplete="username"
            placeholder="nina@beispiel.ch"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            style={{ width: '100%', boxSizing: 'border-box' }}
          />
        </label>
        <div style={labelStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <label htmlFor="password" style={labelText}>Passwort</label>
            <button
              type="button"
              onClick={() => void forgot()}
              disabled={recovering}
              style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', font: 'var(--type-meta)', color: 'var(--ink-2)', textDecoration: 'underline' }}
            >
              Passwort vergessen?
            </button>
          </div>
          <input
            id="password"
            name="password"
            type="password"
            className="hd-input"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            style={{ width: '100%', boxSizing: 'border-box' }}
          />
        </div>
        <Button type="submit" variant="primary" disabled={signingIn} style={{ ...fullWidth, marginTop: 4 }}>
          {signingIn ? 'Einen Moment …' : 'Anmelden'}
        </Button>
      </form>
      <Or />
      <Button disabled={sendingLink} onClick={() => void sendLink()} style={fullWidth}>
        {sendingLink ? 'Sende …' : 'Anmeldelink per E-Mail senden'}
      </Button>
      <div style={{ font: 'var(--type-meta)', color: 'var(--ink-3)', textAlign: 'center', textWrap: 'pretty' }}>
        Ohne Passwort: Du bekommst einen Link, mit dem du direkt angemeldet bist.
      </div>
      <ErrorText>{error}</ErrorText>
    </div>
  )
}

/** New account: confirm the email address with a link, then set up the profile. */
function SignUpForm({ email, setEmail }: { email: string; setEmail: (v: string) => void }) {
  const { sendMagicLink, pending } = useSendEmailMagicLink(api.auth)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const to = email.trim()
    if (!to) return
    setError(null)
    const result = await sendMagicLink({ email: to })
    if (result.success) setSentTo(to)
    else setError(sendErrorText(result.userError))
  }

  if (sentTo) {
    return (
      <Sent onBack={() => setSentTo(null)} back="Andere Adresse verwenden">
        Fast geschafft! Wir haben dir einen Bestätigungslink an <strong>{sentTo}</strong> geschickt.
      </Sent>
    )
  }

  return (
    <form onSubmit={(e) => void submit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 14 }}>
      <div style={{ font: 'var(--type-body-s)', color: 'var(--ink-2)', textWrap: 'pretty' }}>
        Wir schicken dir einen Link, um deine E-Mail-Adresse zu bestätigen. Danach legst du dein Profil und, wenn du magst, ein Passwort an.
      </div>
      <label style={labelStyle}>
        <span style={labelText}>E-Mail</span>
        <input
          name="email"
          type="email"
          className="hd-input"
          autoComplete="email"
          placeholder="nina@beispiel.ch"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoFocus
          style={{ width: '100%', boxSizing: 'border-box' }}
        />
      </label>
      <Button type="submit" variant="primary" disabled={pending} style={{ ...fullWidth, marginTop: 4 }}>
        {pending ? 'Sende …' : 'Bestätigungslink senden'}
      </Button>
      <ErrorText>{error}</ErrorText>
    </form>
  )
}

export default function LoginPage() {
  const { isLoading, isAuthenticated } = useConvexAuth()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [intent, setIntent] = useState<Intent>(params.get('neu') !== null ? 'signup' : 'signin')

  useEffect(() => {
    if (next) sessionStorage.setItem(NEXT_KEY, next)
    else sessionStorage.removeItem(NEXT_KEY)
  }, [next])

  if (isLoading) return <div className="app"><Loading /></div>
  if (isAuthenticated) return <Navigate to={next ?? '/'} replace />

  function join(e: FormEvent) {
    e.preventDefault()
    const c = code.trim().toLowerCase()
    if (c) navigate(`/j/${encodeURIComponent(c)}`)
  }

  return (
    <div className="app">
      <div style={{ padding: '36px 20px 0', display: 'flex', flexDirection: 'column', gap: 22 }}>
        <div style={{ padding: '0 4px' }}>
          <Link to="/" aria-label="Zur Startseite" style={{ textDecoration: 'none' }}>
            <span className="hd-wordmark" style={{ fontSize: 52, lineHeight: 1 }}>herda</span>
          </Link>
          <div style={{ font: 'var(--type-body)', color: 'var(--ink-2)', marginTop: 12, maxWidth: 260, textWrap: 'pretty' }}>
            Gruppenreisen ohne Chaos oder so
          </div>
        </div>
        <div className="hd-slip hd-slip--l">
          <span className="hd-tape" />
          <div className="hd-eyebrow">{intent === 'signup' ? 'Konto erstellen' : 'Anmelden'}</div>
          {intent === 'signup' ? <SignUpForm email={email} setEmail={setEmail} /> : <SignInForm email={email} setEmail={setEmail} />}
        </div>
        <form onSubmit={join} className="hd-slip hd-slip--callout" style={{ boxShadow: 'none', padding: 14 }}>
          <div className="hd-eyebrow" style={{ color: 'var(--terracotta-deep)' }}>Reise-Link bekommen?</div>
          <div style={{ font: 'var(--type-body-s)', marginTop: 6 }}>Öffne einfach den Link. Oder gib hier den Code am Ende des Links ein.</div>
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <input className="hd-input" placeholder="z. B. lenzi-26" value={code} onChange={(e) => setCode(e.target.value)} style={{ flex: 1, minWidth: 0 }} />
            <Button type="submit">Beitreten</Button>
          </div>
        </form>
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 4, font: 'var(--type-body-s)', color: 'var(--ink-2)' }}>
          {intent === 'signup' ? 'Schon ein Konto?' : 'Neu bei herda?'}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIntent(intent === 'signup' ? 'signin' : 'signup')}
          >
            {intent === 'signup' ? 'Anmelden' : 'Konto erstellen'}
          </Button>
        </div>
      </div>
    </div>
  )
}
