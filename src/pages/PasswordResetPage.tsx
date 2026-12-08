// Landing page of the emailed password-reset link (/anmelden/passwort?code=…).
import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router'
import { useCompletePasswordRecovery } from '@convex-dev/auth/methods/email-password/react'
import { api } from '../../convex/_generated/api'
import { Button, ErrorText } from '../components/ui'
import { passwordErrorText } from '../lib/authErrors'
import { Frame } from './MagicLinkPage'

function Failed({ message }: { message: string }) {
  const navigate = useNavigate()
  return (
    <Frame eyebrow="Passwort zurücksetzen" alert>
      <div style={{ font: 'var(--type-body)', textWrap: 'pretty' }}>{message}</div>
      <div>
        <Button variant="primary" onClick={() => navigate('/anmelden', { replace: true })}>Zur Anmeldung</Button>
      </div>
    </Frame>
  )
}

function Reset({ code }: { code: string }) {
  const state = useCompletePasswordRecovery(api.auth, { emailCode: code })
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)

  if (state.status === 'complete') return <Navigate to="/" replace />
  if (state.status === 'error') return <Failed message={passwordErrorText(state.userError)} />
  if (state.status === 'loading') {
    return (
      <Frame eyebrow="Passwort zurücksetzen">
        <div style={{ font: 'var(--type-body)', color: 'var(--ink-2)' }}>Link wird geprüft …</div>
      </Frame>
    )
  }

  const { completePasswordRecovery, pending } = state
  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const result = await completePasswordRecovery({ newPassword: password })
    if (result.status === 'error') setError(passwordErrorText(result.userError))
  }

  return (
    <Frame eyebrow="Neues Passwort">
      <form onSubmit={(e) => void submit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ font: '600 12px var(--font-ui)', color: 'var(--ink-2)' }}>Neues Passwort</span>
          <input
            className="hd-input"
            type="password"
            autoComplete="new-password"
            placeholder="Mindestens 10 Zeichen"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            style={{ width: '100%', boxSizing: 'border-box' }}
          />
        </label>
        <Button type="submit" variant="primary" disabled={pending} style={{ width: '100%', justifyContent: 'center' }}>
          {pending ? 'Einen Moment …' : 'Speichern und anmelden'}
        </Button>
        <ErrorText>{error}</ErrorText>
      </form>
    </Frame>
  )
}

export default function PasswordResetPage() {
  const [params] = useSearchParams()
  const code = params.get('code')
  if (!code) return <Failed message="Dieser Link ist unvollständig. Fordere einen neuen an." />
  return <Reset code={code} />
}
