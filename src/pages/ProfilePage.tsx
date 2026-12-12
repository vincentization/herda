// PROFIL (hub): Abmelden, Kopf, Abzeichen, Persönliche Infos, then the spoke to Vergangene Reisen
// and the one Benachrichtigungen switch. Design: "Profilseite" canvas (hub/spoke).
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useQuery } from 'convex/react'
import { useAuthActions } from '@convex-dev/auth/react'
import { api } from '../../convex/_generated/api'
import { TopBar } from '../components/layouts'
import { PushToggle } from '../components/PushToggle'
import { BadgeMedal, type Badge } from '../components/Badges'
import { Avatar, Button, Eyebrow, Loading, Slip, Stack } from '../components/ui'
import { todayISO } from '../lib/dates'

export default function ProfilePage() {
  const profile = useQuery(api.profile.get)
  const [today] = useState(todayISO)
  const badges = useQuery(api.badges.mine, { today })
  const { signOut } = useAuthActions()
  const navigate = useNavigate()
  const [confirm, setConfirm] = useState(false)

  const logout = async () => {
    await signOut()
    navigate('/anmelden')
  }

  return (
    <>
      <TopBar
        right={
          <Button variant="ghost" size="sm" onClick={() => setConfirm(true)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <path d="m16 17 5-5-5-5" />
              <path d="M21 12H9" />
            </svg>
            Abmelden
          </Button>
        }
      />
      {profile === undefined ? (
        <Loading />
      ) : (
        <>
          {profile && (
            // Title top left like on Übersicht and Extras (picture on the right, like the stamp), so it doesn't jump.
            <div style={{ padding: '14px 20px 0', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 14 }}>
              <div style={{ minWidth: 0 }}>
                <h1 style={{ margin: 0, font: 'var(--type-display-l)', textWrap: 'pretty' }}>{profile.fullName ?? profile.name}</h1>
                <div style={{ font: 'var(--type-body-s)', color: 'var(--ink-2)', marginTop: 6 }}>
                  {profile.stats.trips} {profile.stats.trips === 1 ? 'Reise' : 'Reisen'} mit der Herde
                </div>
              </div>
              <Avatar person={profile} style={{ width: 64, height: 64, flex: 'none', fontSize: 18, border: '1.5px solid var(--ink)' }} />
            </div>
          )}
          <Stack style={{ paddingBottom: 24 }}>
            {confirm && (
              <Slip callout>
                <Eyebrow alert>Abmelden?</Eyebrow>
                <div style={{ font: 'var(--type-body-s)', color: 'var(--ink-2)', marginTop: 6 }}>Deine Reisen bleiben gespeichert.</div>
                <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                  <Button variant="primary" onClick={() => void logout()}>
                    Ja, abmelden
                  </Button>
                  <Button variant="ghost" onClick={() => setConfirm(false)}>
                    Doch nicht
                  </Button>
                </div>
              </Slip>
            )}

            <BadgesSlip badges={badges} />

            {profile && (
              <Slip>
                <div className="hd-slip__head" style={{ alignItems: 'center' }}>
                  <span className="hd-slip__title">Persönliche Infos</span>
                  <Button variant="ghost" size="sm" onClick={() => navigate('/profil/bearbeiten')}>
                    Ändern
                  </Button>
                </div>
                <dl style={{ margin: '6px 0 0' }}>
                  {(
                    [
                      ['E-Mail', profile.email],
                      ['Telefon', profile.phone],
                      ['Wohnort', profile.homeTown],
                      ['Notfallnummer', profile.emergencyContact],
                    ] as const
                  ).map(([label, value], i) => (
                    <div key={label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 16, padding: '10px 0', borderTop: i ? '1.5px solid var(--paper-sunk)' : undefined }}>
                      <dt style={{ font: 'var(--type-meta)', color: 'var(--ink-3)', flex: 'none' }}>{label}</dt>
                      <dd style={{ margin: 0, font: value ? '500 14px/1.4 var(--font-ui)' : 'var(--type-meta)', color: value ? 'var(--ink)' : 'var(--ink-3)', textAlign: 'right', minWidth: 0, overflowWrap: 'anywhere' }}>
                        {value || 'Noch leer'}
                      </dd>
                    </div>
                  ))}
                </dl>
              </Slip>
            )}

            <Slip onClick={() => navigate('/profil/reisen')} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <div>
                <div className="hd-slip__title">Vergangene Reisen</div>
                <div style={{ font: 'var(--type-meta)', color: 'var(--ink-2)', marginTop: 4 }}>Alle Reisen, die schon vorbei sind</div>
              </div>
              <span aria-hidden="true" style={{ color: 'var(--ink-3)' }}>→</span>
            </Slip>

            <PushToggle card />
          </Stack>
        </>
      )}
    </>
  )
}

/**
 * Abzeichen, kept a surprise: only what you have reached shows, in colour with its name. Underneath, the
 * other badges as plain circles with their icon, so you see there is more to find, but not what or how.
 */
function BadgesSlip({ badges }: { badges: Badge[] | undefined }) {
  if (badges === undefined) return null
  const earned = badges.filter((b) => b.name !== null)
  const hidden = badges.filter((b) => b.name === null)
  return (
    <Slip tape="mustard">
      <div className="hd-slip__title">Abzeichen</div>
      {earned.length === 0 ? (
        <div style={{ font: 'var(--type-meta)', color: 'var(--ink-2)', marginTop: 8, textWrap: 'pretty' }}>
          Noch keins. Mach mit bei der Herde, dann taucht hier das erste auf.
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '14px 6px', marginTop: 12 }}>
          {earned.map((b) => (
            <div key={b.key} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, textAlign: 'center' }}>
              <BadgeMedal badge={b} />
              <span style={{ font: '500 11px/1.25 var(--font-ui)', overflowWrap: 'anywhere' }}>{b.name}</span>
            </div>
          ))}
        </div>
      )}
      {hidden.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 14, paddingTop: 14, borderTop: '1.5px solid var(--paper-sunk)' }}>
          {hidden.map((b) => (
            <BadgeMedal key={b.key} badge={b} size={34} />
          ))}
        </div>
      )}
    </Slip>
  )
}
