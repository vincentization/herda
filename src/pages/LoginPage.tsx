// LOGIN (design: "Herda App v4 DE" → LOGIN). Magic link or username + password.
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router'
import { useConvexAuth } from 'convex/react'
import { useSendEmailMagicLink, type SendResult } from '@convex-dev/auth/methods/email-magic-link/react'
import {
  useSignInWithUsernamePassword,
  useSignUpWithUsernamePassword,
  type SignInWithUsernamePasswordResult,
  type SignUpWithUsernamePasswordResult,
} from '@convex-dev/auth/methods/username-password/react'
import { api } from '../../convex/_generated/api'
import { Button, ErrorText, Loading } from '../components/ui'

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

type PasswordError =
  | Extract<SignInWithUsernamePasswordResult, { status: 'error' }>['userError']
  | Extract<SignUpWithUsernamePasswordResult, { status: 'error' }>['userError']

function passwordErrorText(userError: PasswordError): string {
  switch (userError.error) {
    case 'INVALID_CREDENTIALS':
    case 'USER_NOT_FOUND':
      return 'Benutzername oder Passwort stimmt nicht.'
    case 'RATE_LIMITED':
      return `Zu viele Versuche. Versuch es in ${Math.max(1, Math.ceil(userError.retryAfterMs / 60_000))} Min nochmal.`
    case 'PASSWORD_TOO_SHORT':
      return `Das Passwort braucht mindestens ${userError.minimumLength} Zeichen.`
    case 'PASSWORD_TOO_LONG':
      return `Das Passwort darf höchstens ${userError.maximumLength} Zeichen haben.`
    case 'PASSWORD_HAS_SURROUNDING_WHITESPACE':
      return 'Das Passwort darf nicht mit einem Leerzeichen beginnen oder enden.'
    case 'PASSWORD_TOO_COMMON':
      return 'Dieses Passwort ist zu verbreitet. Nimm ein anderes.'
    case 'USERNAME_TOO_SHORT':
      return 'Bitte gib einen Benutzernamen ein.'
    case 'USERNAME_TOO_LONG':
      return `Der Benutzername darf höchstens ${userError.maximumLength} Zeichen haben.`
    case 'USERNAME_HAS_SURROUNDING_WHITESPACE':
      return 'Der Benutzername darf nicht mit einem Leerzeichen beginnen oder enden.'
    case 'USERNAME_HAS_INVALID_CHARACTERS':
      return 'Der Benutzername enthält ungültige Zeichen.'
    case 'USERNAME_TAKEN':
      return 'Diesen Benutzernamen gibt es schon.'
    case 'OTHER_ERROR':
      return 'Das hat nicht geklappt. Versuch es nochmal.'
    default:
      return userError satisfies never
  }
}

type Mode = 'link' | 'password' | 'signup'

function ModeSwitch({ mode, onChange }: { mode: Mode; onChange: (m: Mode) => void }) {
  const options: Array<[Mode, string]> = [
    ['link', 'E-Mail-Link'],
    ['password', 'Passwort'],
  ]
  const active = mode === 'signup' ? 'password' : mode
  return (
    <div role="tablist" style={{ display: 'flex', gap: 6, marginTop: 12 }}>
      {options.map(([m, label]) => (
        <button
          key={m}
          type="button"
          role="tab"
          aria-selected={active === m}
          className="hd-chip"
          onClick={() => onChange(m)}
          style={{
            cursor: 'pointer',
            background: active === m ? 'var(--ink)' : 'transparent',
            color: active === m ? 'var(--paper-raised)' : 'var(--ink)',
          }}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

function PasswordForm({ signup, onToggle }: { signup: boolean; onToggle: () => void }) {
  const { signIn, pending: signingIn } = useSignInWithUsernamePassword(api.auth)
  const { signUp, pending: signingUp } = useSignUpWithUsernamePassword(api.auth)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const pending = signingIn || signingUp

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const credentials = { username: username.trim(), password }
    const result = signup ? await signUp(credentials) : await signIn(credentials)
    if (result.status === 'error') setError(passwordErrorText(result.userError))
    // On success the auth provider flips isAuthenticated and LoginPage redirects.
  }

  return (
    <form onSubmit={(e) => void submit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 14 }}>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span style={{ font: '600 12px var(--font-ui)', color: 'var(--ink-2)' }}>Benutzername</span>
        <input
          id="username"
          name="username"
          className="hd-input"
          autoComplete="username"
          autoCapitalize="none"
          placeholder="nina"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          required
          style={{ width: '100%', boxSizing: 'border-box' }}
        />
      </label>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span style={{ font: '600 12px var(--font-ui)', color: 'var(--ink-2)' }}>Passwort</span>
        <input
          id="password"
          name="password"
          type="password"
          className="hd-input"
          autoComplete={signup ? 'new-password' : 'current-password'}
          placeholder={signup ? 'Mindestens 10 Zeichen' : undefined}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          style={{ width: '100%', boxSizing: 'border-box' }}
        />
      </label>
      <Button type="submit" variant="primary" disabled={pending} style={{ width: '100%', justifyContent: 'center', marginTop: 4 }}>
        {pending ? 'Einen Moment …' : signup ? 'Konto erstellen' : 'Anmelden'}
      </Button>
      <ErrorText>{error}</ErrorText>
      <div style={{ font: 'var(--type-meta)', color: 'var(--ink-2)', textAlign: 'center' }}>
        {signup ? 'Schon ein Konto?' : 'Noch kein Passwort-Konto?'}{' '}
        <Button variant="ghost" size="sm" onClick={onToggle}>
          {signup ? 'Anmelden' : 'Konto erstellen'}
        </Button>
      </div>
    </form>
  )
}

export default function LoginPage() {
  const { isLoading, isAuthenticated } = useConvexAuth()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const navigate = useNavigate()
  const { sendMagicLink, pending } = useSendEmailMagicLink(api.auth)
  const emailRef = useRef<HTMLInputElement>(null)
  const [email, setEmail] = useState('')
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [mode, setMode] = useState<Mode>('link')

  useEffect(() => {
    if (next) sessionStorage.setItem(NEXT_KEY, next)
    else sessionStorage.removeItem(NEXT_KEY)
  }, [next])

  if (isLoading) return <div className="app"><Loading /></div>
  if (isAuthenticated) return <Navigate to={next ?? '/'} replace />

  async function send(e: FormEvent) {
    e.preventDefault()
    const address = email.trim()
    if (!address) {
      emailRef.current?.focus()
      return
    }
    setError(null)
    const result = await sendMagicLink({ email: address })
    if (result.success) setSentTo(address)
    else setError(sendErrorText(result.userError))
  }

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
            Gruppenreisen planen, ohne 80 Nachrichten im Chat.
          </div>
        </div>
        <div className="hd-slip hd-slip--l">
          <span className="hd-tape" />
          <div className="hd-eyebrow">{mode === 'signup' ? 'Konto erstellen' : 'Willkommen zurück'}</div>
          <ModeSwitch mode={mode} onChange={setMode} />
          {mode !== 'link' ? (
            <PasswordForm signup={mode === 'signup'} onToggle={() => setMode(mode === 'signup' ? 'password' : 'signup')} />
          ) : sentTo ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 14 }}>
              <div style={{ font: 'var(--type-body)', textWrap: 'pretty' }}>
                Wir haben dir einen Link an <strong>{sentTo}</strong> geschickt. Er gilt 10 Minuten.
              </div>
              <div style={{ font: 'var(--type-meta)', color: 'var(--ink-2)' }}>Öffne ihn in diesem Browser.</div>
              <div>
                <Button variant="ghost" size="sm" onClick={() => setSentTo(null)}>Andere Adresse verwenden</Button>
              </div>
            </div>
          ) : (
            <form onSubmit={send} style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 14 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span style={{ font: '600 12px var(--font-ui)', color: 'var(--ink-2)' }}>E-Mail</span>
                <input
                  ref={emailRef}
                  className="hd-input"
                  type="email"
                  autoComplete="email"
                  placeholder="nina@beispiel.ch"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  style={{ width: '100%', boxSizing: 'border-box' }}
                />
              </label>
              <Button type="submit" variant="primary" disabled={pending} style={{ width: '100%', justifyContent: 'center', marginTop: 4 }}>
                {pending ? 'Sende …' : 'Link per E-Mail'}
              </Button>
              <ErrorText>{error}</ErrorText>
            </form>
          )}
        </div>
        <form onSubmit={join} className="hd-slip hd-slip--callout" style={{ boxShadow: 'none', padding: 14 }}>
          <div className="hd-eyebrow" style={{ color: 'var(--terracotta-deep)' }}>Eingeladen worden?</div>
          <div style={{ font: 'var(--type-body-s)', marginTop: 6 }}>Gib den Code aus deiner Einladung ein.</div>
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <input className="hd-input" placeholder="z. B. lenzi-26" value={code} onChange={(e) => setCode(e.target.value)} style={{ flex: 1, minWidth: 0 }} />
            <Button type="submit">Beitreten</Button>
          </div>
        </form>
        {mode !== 'signup' && <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 4, font: 'var(--type-body-s)', color: 'var(--ink-2)' }}>
          Neu bei herda?
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setSentTo(null)
              setMode('signup')
            }}
          >
            Konto erstellen
          </Button>
        </div>}
      </div>
    </div>
  )
}
