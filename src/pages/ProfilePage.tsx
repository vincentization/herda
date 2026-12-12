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

/** How many medals fit next to each other on the hub. */
const HUB_BADGES = 4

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

            <BadgesSlip badges={badges} onAll={() => navigate('/profil/abzeichen')} />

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

/** Abzeichen on the hub: the highest ones reached, "+N" for the rest, link to all. */
function BadgesSlip({ badges, onAll }: { badges: Badge[] | undefined; onAll: () => void }) {
  if (badges === undefined) return null
  const levels = badges.reduce((sum, b) => sum + b.level, 0)
  const earned = badges.filter((b) => b.level > 0).sort((a, b) => b.level - a.level)
  const shown = earned.slice(0, HUB_BADGES)
  const rest = badges.length - shown.length
  return (
    <Slip tape="mustard">
      <div className="hd-slip__head">
        <span className="hd-slip__title">Abzeichen</span>
        <button type="button" className="text-button" onClick={onAll} style={{ font: '600 12px/1.3 var(--font-ui)', color: 'var(--terracotta-deep)' }}>
          {levels} von {badges.length * 3} · Alle →
        </button>
      </div>
      {shown.length === 0 ? (
        <div style={{ font: 'var(--type-meta)', color: 'var(--ink-2)', marginTop: 8, textWrap: 'pretty' }}>
          Noch keins. Das erste gibt’s nach deiner ersten Reise, Fahrt oder zehn abgehakten Listenpunkten.
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${HUB_BADGES + 1}, minmax(0, 1fr))`, gap: 6, marginTop: 12 }}>
          {shown.map((b) => (
            <div key={b.key} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5, textAlign: 'center' }}>
              <BadgeMedal badge={b} />
              <span style={{ font: '500 11px/1.25 var(--font-ui)', overflowWrap: 'anywhere' }}>{b.name}</span>
            </div>
          ))}
          {rest > 0 && (
            <button type="button" className="text-button" onClick={onAll} aria-label="Alle Abzeichen ansehen" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5 }}>
              <span style={{ width: 46, height: 46, boxSizing: 'border-box', borderRadius: '50%', border: '1.5px dashed var(--ink-3)', background: 'var(--paper-sunk)', display: 'grid', placeItems: 'center', font: '600 13px/1 var(--font-ui)' }}>
                +{rest}
              </span>
              <span style={{ font: '500 11px/1.25 var(--font-ui)', color: 'var(--ink-3)' }}>Mehr</span>
            </button>
          )}
        </div>
      )}
    </Slip>
  )
}
