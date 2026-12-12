// PROFIL-KOPF + PROFIL · DETAILS (design: Herda App v4 DE).
import type { ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useQuery } from 'convex/react'
import { useAuthActions } from '@convex-dev/auth/react'
import { api } from '../../convex/_generated/api'
import { TopBar } from '../components/layouts'
import { PushToggle } from '../components/PushToggle'
import { Avatar, Button, Chip, InfoRow, Loading, Slip, Stack, StatTile } from '../components/ui'

const TABS = [
  { label: 'Details', path: '/profil' },
  { label: 'Frühere Reisen', path: '/profil/reisen' },
]

/** Shared header of the Profil tab: wordmark + Bearbeiten, avatar, name, tab chips. */
export function ProfileHeader() {
  const profile = useQuery(api.profile.get)
  const navigate = useNavigate()
  const { pathname } = useLocation()
  return (
    <>
      <TopBar
        right={
          <Button variant="ghost" size="sm" onClick={() => navigate('/profil/bearbeiten')}>
            Bearbeiten
          </Button>
        }
      />
      {profile && (
        // Title top left like on Übersicht and Extras (picture on the right, like the stamp), so it doesn't jump.
        <div style={{ padding: '14px 20px 0', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 14 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ font: 'var(--type-display-l)', textWrap: 'pretty' }}>{profile.fullName ?? profile.name}</div>
            <div style={{ font: 'var(--type-body-s)', color: 'var(--ink-2)', marginTop: 6 }}>
              {profile.homeTown ? `${profile.homeTown} · ` : ''}
              {profile.stats.trips} {profile.stats.trips === 1 ? 'Reise' : 'Reisen'} mit der Herde
            </div>
          </div>
          <Avatar person={profile} style={{ width: 64, height: 64, flex: 'none', fontSize: 18, border: '1.5px solid var(--ink)' }} />
        </div>
      )}
      <div style={{ padding: '16px 16px 0', display: 'flex', gap: 6 }}>
        {TABS.map((t) => (
          <Chip key={t.path} tone={t.path === pathname ? 'accent' : 'default'} onClick={() => navigate(t.path)} style={{ padding: '8px 12px' }}>
            {t.label}
          </Chip>
        ))}
      </div>
    </>
  )
}

export default function ProfilePage() {
  const profile = useQuery(api.profile.get)
  const { signOut } = useAuthActions()
  const navigate = useNavigate()

  const logout = async () => {
    await signOut()
    navigate('/anmelden')
  }

  const rows: Array<[string, ReactNode]> = profile
    ? (
        [
          ['Wohnort', profile.homeTown],
          ['Auto', profile.car],
          ['Kann', profile.skills],
          ['Notfall Rufnummer', profile.emergencyContact],
        ] as Array<[string, string | null]>
      ).filter((r): r is [string, string] => !!r[1])
    : []

  return (
    <>
      <ProfileHeader />
      {profile === undefined ? (
        <Loading />
      ) : (
        <Stack>
          {profile && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 10 }}>
                <StatTile center value={profile.stats.trips} label="Reisen" />
                <StatTile center value={profile.stats.cooked} label="Mal gekocht" />
                <StatTile center value={profile.stats.drove} label="Mal gefahren" />
              </div>
              {(profile.diet || profile.allergies.length > 0) && (
                <Slip>
                  <div className="hd-slip__title">Essen</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                    {profile.diet && <Chip>{profile.diet}</Chip>}
                    {profile.allergies.map((a) => (
                      <Chip key={a} tone="tint">
                        {a}
                      </Chip>
                    ))}
                  </div>
                </Slip>
              )}
              {rows.length > 0 && (
                <Slip>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10, font: 'var(--type-body-s)' }}>
                    {rows.map(([label, value]) => (
                      <InfoRow key={label} label={label}>
                        {value}
                      </InfoRow>
                    ))}
                  </div>
                </Slip>
              )}
            </>
          )}
          <PushToggle card />
          <Button variant="ghost" style={{ alignSelf: 'flex-start' }} onClick={() => void logout()}>
            Abmelden
          </Button>
        </Stack>
      )}
    </>
  )
}
