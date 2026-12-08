// Landing page of the emailed sign-in link (/anmelden/link?code=…).
import { useEffect, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useSignInWithEmailMagicLink, type SignInState } from '@convex-dev/auth/methods/email-magic-link/react'
import { api } from '../../convex/_generated/api'
import { Button } from '../components/ui'

const NEXT_KEY = 'herda.next' // written by LoginPage

function signInErrorText(userError: Extract<SignInState, { status: 'error' }>['userError']): string {
  switch (userError.error) {
    case 'INVALID_CHALLENGE':
      return 'Der Link ist abgelaufen oder wurde schon benutzt. Fordere einen neuen an.'
    case 'INCORRECT_CODE':
      return 'Das ist nicht dein neuster Link. Öffne die letzte E-Mail von herda oder fordere einen neuen an.'
    case 'MISSING_SECRET':
      return 'Öffne den Link im selben Browser, in dem du ihn angefordert hast.'
    case 'OTHER_ERROR':
      return 'Anmelden hat nicht geklappt. Versuch es nochmal.'
    default:
      return userError satisfies never
  }
}

export function Frame({ eyebrow, alert, children }: { eyebrow: string; alert?: boolean; children: ReactNode }) {
  return (
    <div className="app">
      <div style={{ padding: '36px 20px 0', display: 'flex', flexDirection: 'column', gap: 22 }}>
        <div style={{ padding: '0 4px' }}>
          <span className="hd-wordmark">herda</span>
        </div>
        <div className="hd-slip hd-slip--l">
          <span className="hd-tape" />
          <div className="hd-eyebrow" style={alert ? { color: 'var(--terracotta-deep)' } : undefined}>{eyebrow}</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 14 }}>{children}</div>
        </div>
      </div>
    </div>
  )
}

function Failed({ message }: { message: string }) {
  const navigate = useNavigate()
  return (
    <Frame eyebrow="Anmelden" alert>
      <div style={{ font: 'var(--type-body)', textWrap: 'pretty' }}>{message}</div>
      <div>
        <Button variant="primary" onClick={() => navigate('/anmelden', { replace: true })}>Neuen Link anfordern</Button>
      </div>
    </Frame>
  )
}

function SignIn({ code }: { code: string }) {
  const state = useSignInWithEmailMagicLink(api.auth, { emailCode: code })
  const navigate = useNavigate()

  useEffect(() => {
    if (state.status !== 'complete') return
    const next = sessionStorage.getItem(NEXT_KEY)
    sessionStorage.removeItem(NEXT_KEY)
    navigate(next && next.startsWith('/') && !next.startsWith('//') ? next : '/', { replace: true })
  }, [state.status, navigate])

  if (state.status === 'error') return <Failed message={signInErrorText(state.userError)} />
  return (
    <Frame eyebrow="Anmelden">
      <div style={{ font: 'var(--type-body)', color: 'var(--ink-2)' }}>{state.status === 'complete' ? 'Angemeldet. Einen Moment …' : 'Du wirst angemeldet …'}</div>
    </Frame>
  )
}

export default function MagicLinkPage() {
  const [params] = useSearchParams()
  const code = params.get('code')
  if (!code) return <Failed message="Dieser Link ist unvollständig. Fordere einen neuen an." />
  return <SignIn code={code} />
}
