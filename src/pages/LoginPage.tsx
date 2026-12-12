// LOGIN (design: "Herda App v4 DE" → LOGIN). Email + password, or a sign-in link by email (same account).
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router'
import { useConvexAuth, useMutation } from 'convex/react'
import { useSendEmailMagicLink, type SendResult } from '@convex-dev/auth/methods/email-magic-link/react'
import { useSignInWithEmailPassword, useStartPasswordRecovery } from '@convex-dev/auth/methods/email-password/react'
import { api } from '../../convex/_generated/api'
import { Button, ErrorText, Loading, Segmented } from '../components/ui'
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

/**
 * "Link gesendet" confirmation, for the sign-in link as well as password recovery. With `codeFor`, the
 * sign-in mail also carries a 6-digit code: typing it here signs in without opening the link in this browser.
 */
function Sent({ children, onBack, back, codeFor }: { children: ReactNode; onBack: () => void; back: string; codeFor?: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 14 }}>
      <div style={{ font: 'var(--type-body)', textWrap: 'pretty' }}>{children}</div>
      <div style={{ font: 'var(--type-meta)', color: 'var(--ink-2)' }}>
        {codeFor ? 'Öffne den Link in diesem Browser oder gib den Code aus der Mail hier ein. Beides gilt 10 Minuten.' : 'Öffne ihn in diesem Browser. Er gilt 10 Minuten.'}
      </div>
      {codeFor && <CodeForm email={codeFor} />}
      <div>
        <Button variant="ghost" size="sm" onClick={onBack}>{back}</Button>
      </div>
    </div>
  )
}

/** The 6-digit code from the sign-in mail: traded for the link's code, then signed in like the link. */
function CodeForm({ email }: { email: string }) {
  const redeem = useMutation(api.loginCodes.redeem)
  const navigate = useNavigate()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const digits = code.replace(/\D/g, '')
    if (digits.length !== 6) {
      setError('Der Code hat 6 Ziffern.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const emailCode = await redeem({ email, code: digits })
      if (emailCode) {
        navigate(`/anmelden/link?code=${encodeURIComponent(emailCode)}`, { replace: true })
        return
      }
      setError('Der Code stimmt nicht oder ist abgelaufen. Nimm den aus der neusten Mail.')
    } catch {
      setError('Das hat nicht geklappt. Versuch es nochmal.')
    }
    setBusy(false)
  }

  return (
    <form onSubmit={(e) => void submit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <label htmlFor="login-code" style={labelText}>Code aus der Mail</label>
      <div style={{ display: 'flex', gap: 8 }}>
        <input
          id="login-code"
          name="code"
          className="hd-input"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9 ]*"
          maxLength={7}
          placeholder="123456"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          style={{ flex: 1, minWidth: 0, font: '600 18px/1 var(--font-ui)', letterSpacing: '.2em' }}
        />
        <Button type="submit" variant="primary" disabled={busy}>{busy ? 'Moment …' : 'Anmelden'}</Button>
      </div>
      <ErrorText>{error}</ErrorText>
    </form>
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
      <Sent onBack={() => setSent(null)} back="Zurück" codeFor={sent.to}>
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
      <Sent onBack={() => setSentTo(null)} back="Andere Adresse verwenden" codeFor={sentTo}>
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
  // New people are the ones who get lost, so the page opens on "Neu bei herda".
  const [intent, setIntent] = useState<Intent>('signup')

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
          <span className="hd-wordmark" style={{ fontSize: 52, lineHeight: 1 }}>herda</span>
          <div style={{ font: 'var(--type-body)', color: 'var(--ink-2)', marginTop: 12, maxWidth: 260, textWrap: 'pretty' }}>
            Gruppenreisen ohne Chaos oder so
          </div>
        </div>
        <div className="hd-slip hd-slip--l">
          <span className="hd-tape" />
          <Segmented
            label="Konto erstellen oder anmelden"
            options={[
              { value: 'signup', label: 'Neu bei herda' },
              { value: 'signin', label: 'Ich habe ein Konto' },
            ]}
            value={intent}
            onChange={setIntent}
          />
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
      </div>
    </div>
  )
}
