// "Mail ist unterwegs": the confirmation after sending a sign-in link (with the 6-digit code form),
// shared by the login page and the trip link page.
import { useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { useMutation } from 'convex/react'
import { api } from '../../convex/_generated/api'
import { Button, ErrorText } from './ui'

const labelText = { font: '600 12px var(--font-ui)', color: 'var(--ink-2)' } as const

/**
 * "Link gesendet" confirmation, for the sign-in link as well as password recovery. With `codeFor`, the
 * sign-in mail also carries a 6-digit code: typing it here signs in without opening the link in this browser.
 */
export function Sent({ children, onBack, back, codeFor }: { children: ReactNode; onBack: () => void; back: string; codeFor?: string }) {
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
