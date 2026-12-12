// Profil bearbeiten (functional addition; also the onboarding screen "Willkommen bei herda").
import { useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useMutation, useQuery } from 'convex/react'
import { ConvexError } from 'convex/values'
import type { FunctionReturnType } from 'convex/server'
import { api } from '../../convex/_generated/api'
import { Avatar, Button, ButtonRow, Checkbox, ErrorText, Field, Loading, Slip, Stack, TextField, type Color } from '../components/ui'
import { useSession } from '../lib/session'
import { InstallHint } from '../components/InstallHint'
import { passwordErrorText } from '../lib/authErrors'

type Profile = NonNullable<FunctionReturnType<typeof api.profile.get>>

const DIETS = ['Egal', 'Bevorzugt Vegetarisch', 'Vegetarisch', 'Vegan'] as const

/** Ernährung als 4-stufige Skala. "Egal" wird als leerer Wert gespeichert. */
function DietSlider({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const found = DIETS.findIndex((d) => d.toLowerCase() === value.trim().toLowerCase())
  const index = found === -1 ? 0 : found
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
      <label htmlFor="diet-slider" style={{ font: '600 12px var(--font-ui)', color: 'var(--ink-2)' }}>
        Ernährung
      </label>
      <input
        id="diet-slider"
        className="hd-range"
        type="range"
        min={0}
        max={DIETS.length - 1}
        step={1}
        value={index}
        aria-valuetext={DIETS[index]}
        onChange={(e) => {
          const i = Number(e.target.value)
          onChange(i === 0 ? '' : DIETS[i])
        }}
      />
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${DIETS.length}, 1fr)`, gap: 4 }}>
        {DIETS.map((d, i) => (
          <button
            key={d}
            type="button"
            onClick={() => onChange(i === 0 ? '' : d)}
            style={{
              all: 'unset',
              cursor: 'pointer',
              font: i === index ? '600 11px/1.25 var(--font-ui)' : '400 11px/1.25 var(--font-ui)',
              color: i === index ? 'var(--terracotta-ink)' : 'var(--ink-3)',
              textAlign: i === 0 ? 'left' : i === DIETS.length - 1 ? 'right' : 'center',
            }}
          >
            {d}
          </button>
        ))}
      </div>
    </div>
  )
}

const COLORS: Color[] = ['lake', 'terracotta', 'sage', 'mustard', 'plum', 'khaki']

export default function ProfileEditPage() {
  const { me } = useSession()
  const [params] = useSearchParams()
  const profile = useQuery(api.profile.get)
  const onboarding = me.needsOnboarding || params.get('willkommen') === '1'
  const navigate = useNavigate()

  return (
    <>
      {onboarding ? (
        <div style={{ padding: 'var(--top-gap) 20px 0', minHeight: 42, display: 'flex', alignItems: 'center' }}>
          <span className="hd-wordmark">herda</span>
        </div>
      ) : (
        <div style={{ padding: '6px 16px 0', display: 'flex', alignItems: 'center', gap: 10, minHeight: 38 }}>
          <Button variant="ghost" size="sm" onClick={() => navigate('/profil')}>
            Profil
          </Button>
        </div>
      )}
      <div style={{ padding: '10px 20px 0' }}>
        <div style={{ font: 'var(--type-display-l)' }}>{onboarding ? 'Willkommen bei herda' : 'Profil bearbeiten'}</div>
        {onboarding && <div style={{ font: 'var(--type-body-s)', color: 'var(--ink-2)', marginTop: 6, textWrap: 'pretty' }}>Erzähl der Herde kurz, wer du bist.</div>}
      </div>
      {profile === undefined || profile === null ? <Loading /> : <ProfileForm profile={profile} onboarding={onboarding} />}
      {!onboarding && <PasswordSlip hasPassword={me.hasPassword} />}
    </>
  )
}

function ProfileForm({ profile, onboarding }: { profile: Profile; onboarding: boolean }) {
  const update = useMutation(api.profile.update)
  const navigate = useNavigate()
  const [name, setName] = useState(profile.fullName ?? '')
  const [homeTown, setHomeTown] = useState(profile.homeTown ?? '')
  const [diet, setDiet] = useState(profile.diet ?? '')
  const [allergies, setAllergies] = useState(profile.allergies.join(', '))
  const [car, setCar] = useState(profile.car ?? '')
  const [skills, setSkills] = useState(profile.skills ?? '')
  const [emergencyContact, setEmergencyContact] = useState(profile.emergencyContact ?? '')
  const [phone, setPhone] = useState(profile.phone ?? '')
  const [snores, setSnores] = useState(profile.snores)
  const [color, setColor] = useState<Color>(profile.color)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const initials = profile.initials

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      setError('Bitte gib deinen Namen ein.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await update({
        name,
        homeTown,
        diet,
        allergies: allergies.split(',').map((a) => a.trim()).filter(Boolean),
        car,
        skills,
        emergencyContact,
        phone,
        snores,
        color,
      })
      navigate(onboarding ? '/' : '/profil', { replace: onboarding })
    } catch (err) {
      setError(err instanceof ConvexError ? String(err.data) : 'Speichern hat nicht geklappt.')
      setSaving(false)
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)}>
      <Stack>
        <Slip>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <TextField label="Name" value={name} onChange={setName} placeholder="Nina Weber" autoComplete="name" />
            <TextField label="Telefon" type="tel" value={phone} onChange={setPhone} placeholder="+41 79 412 88 03" autoComplete="tel" />
            <TextField label="Wohnort (Anreise von)" value={homeTown} onChange={setHomeTown} placeholder="Zürich" />
            <DietSlider value={diet} onChange={setDiet} />
            <TextField label="Unverträglichkeiten (mit Komma getrennt)" value={allergies} onChange={setAllergies} placeholder="Keine Haselnüsse" />
            {!onboarding && <TextField label="Auto" value={car} onChange={setCar} placeholder="Kein Auto · kann fahren" />}
            {!onboarding && <TextField label="Kann" value={skills} onChange={setSkills} placeholder="Ski, Erste Hilfe" />}
            <TextField label="Notfall Rufnummer" value={emergencyContact} onChange={setEmergencyContact} placeholder="Tim · +41 78 203 11 54" />
            <Checkbox plain label="Schnarchst du?" checked={snores} onChange={setSnores} />
          </div>
        </Slip>
        <Slip>
          <div className="hd-slip__title">Farbe</div>
          <div style={{ display: 'flex', gap: 10, marginTop: 12, flexWrap: 'wrap' }}>
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={c}
                aria-pressed={c === color}
                onClick={() => setColor(c)}
                style={{ all: 'unset', cursor: 'pointer', borderRadius: '50%', outline: c === color ? '2px solid var(--ink)' : 'none', outlineOffset: 2 }}
              >
                <Avatar person={{ initials, color: c }} size="lg" />
              </button>
            ))}
          </div>
        </Slip>
        {onboarding && <InstallHint />}
        <ErrorText>{error}</ErrorText>
        <ButtonRow>
          <Button variant="primary" type="submit" disabled={saving}>
            {onboarding ? 'Los geht’s' : 'Speichern'}
          </Button>
          {!onboarding && (
            <Button variant="ghost" onClick={() => navigate('/profil')}>
              Abbrechen
            </Button>
          )}
        </ButtonRow>
      </Stack>
    </form>
  )
}

/** Set a first password (after magic-link sign-in) or change the existing one. */
function PasswordSlip({ hasPassword }: { hasPassword: boolean }) {
  const setPassword = useMutation(api.users.setPassword)
  const changePassword = useMutation(api.auth.changePassword)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const [saving, setSaving] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    setDone(false)
    try {
      const result = hasPassword
        ? await changePassword({ currentPassword: current, newPassword: next })
        : await setPassword({ password: next })
      if (result.success) {
        setDone(true)
        setCurrent('')
        setNext('')
      } else {
        setError(passwordErrorText('userError' in result ? result.userError : { error: result.error }))
      }
    } catch {
      setError('Speichern hat nicht geklappt.')
    }
    setSaving(false)
  }

  return (
    <form onSubmit={(e) => void submit(e)}>
      <Stack style={{ paddingBottom: 24 }}>
        <Slip>
          <div className="hd-slip__title">Passwort</div>
          <div style={{ font: 'var(--type-body-s)', color: 'var(--ink-2)', marginTop: 6, textWrap: 'pretty' }}>
            {hasPassword
              ? 'Du kannst dich mit E-Mail und Passwort oder per E-Mail-Link anmelden.'
              : 'Leg ein Passwort fest, dann kannst du dich auch ohne E-Mail-Link anmelden.'}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 14 }}>
            {hasPassword && (
              <Field label="Aktuelles Passwort">
                <input className="hd-input" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required style={{ width: '100%', boxSizing: 'border-box' }} />
              </Field>
            )}
            <Field label={hasPassword ? 'Neues Passwort' : 'Passwort'}>
              <input className="hd-input" type="password" autoComplete="new-password" placeholder="Mindestens 10 Zeichen" value={next} onChange={(e) => setNext(e.target.value)} required style={{ width: '100%', boxSizing: 'border-box' }} />
            </Field>
          </div>
        </Slip>
        <ErrorText>{error}</ErrorText>
        {done && <div style={{ font: 'var(--type-body-s)', color: 'var(--sage-ink)' }}>Passwort gespeichert.</div>}
        <ButtonRow>
          <Button type="submit" disabled={saving}>{hasPassword ? 'Passwort ändern' : 'Passwort festlegen'}</Button>
        </ButtonRow>
      </Stack>
    </form>
  )
}
