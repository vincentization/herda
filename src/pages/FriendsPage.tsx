// Extras → Freunde: everyone you travelled with. Tap a person for their profile; gruschel them.
import { useState } from 'react'
import { Route, Routes, useNavigate, useParams } from 'react-router'
import { useMutation, useQuery } from 'convex/react'
import { ConvexError } from 'convex/values'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { SubpageLayout } from '../components/layouts'
import { Avatar, Button, Chip, ErrorText, InfoRow, Loading, Slip, Stack, StatTile } from '../components/ui'
import { monthYear } from '../lib/dates'

function errorText(e: unknown): string {
  return e instanceof ConvexError && typeof e.data === 'string' ? e.data : 'Das hat nicht geklappt. Versuch es nochmal.'
}

export default function FriendsPage() {
  return (
    <Routes>
      <Route index element={<FriendList />} />
      <Route path=":userId" element={<FriendProfile />} />
    </Routes>
  )
}

/** Gruscheln button; shows "Gegruschelt" while the other person hasn't reacted yet. */
function GruschelButton({ userId, gruscheled, size = 'sm', onError }: { userId: Id<'users'>; gruscheled: boolean; size?: 'sm' | 'md'; onError: (msg: string | null) => void }) {
  const gruscheln = useMutation(api.friends.gruscheln)
  const [busy, setBusy] = useState(false)
  if (gruscheled) return <Chip tone="quiet">Gegruschelt</Chip>
  return (
    <Button
      size={size}
      variant="primary"
      disabled={busy}
      onClick={() => {
        setBusy(true)
        onError(null)
        gruscheln({ userId })
          .catch((e: unknown) => onError(errorText(e)))
          .finally(() => setBusy(false))
      }}
    >
      Gruscheln
    </Button>
  )
}

function FriendList() {
  const friends = useQuery(api.friends.list)
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  return (
    <SubpageLayout back="/extras" backLabel="Extras" title="Freunde" sub="Alle, mit denen du schon mal einen Ausflug gemacht hast">
      {friends === undefined ? (
        <Loading />
      ) : friends.length === 0 ? (
        <Stack>
          <Slip>
            <div style={{ font: 'var(--type-body-s)', color: 'var(--ink-2)' }}>Noch keine Freunde hier. Sobald du mit anderen auf einer Reise bist, tauchen sie auf.</div>
          </Slip>
        </Stack>
      ) : (
        <Stack>
          <ErrorText>{error}</ErrorText>
          <div className="hd-slip" style={{ padding: '6px 14px' }}>
            {friends.map((f, i) => (
              <div key={f.person.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderTop: i ? '1.5px solid var(--paper-sunk)' : undefined }}>
                <button
                  type="button"
                  onClick={() => navigate(`/extras/freunde/${f.person.id}`)}
                  style={{ all: 'unset', cursor: 'pointer', flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 12 }}
                >
                  <Avatar person={f.person} size="lg" />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ font: '500 14px var(--font-ui)' }}>{f.fullName}</div>
                    <div style={{ font: 'var(--type-caption)', color: 'var(--ink-3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {f.sharedTrips === 1 ? `1 gemeinsame Reise · ${f.lastTrip}` : `${f.sharedTrips} gemeinsame Reisen`}
                    </div>
                  </div>
                </button>
                <GruschelButton userId={f.person.id} gruscheled={f.gruscheled} onError={setError} />
              </div>
            ))}
          </div>
        </Stack>
      )}
    </SubpageLayout>
  )
}

function FriendProfile() {
  const { userId } = useParams()
  const profile = useQuery(api.friends.profile, { userId: userId as Id<'users'> })
  const [error, setError] = useState<string | null>(null)

  if (profile === undefined) {
    return (
      <SubpageLayout back="/extras/freunde" backLabel="Freunde" title="">
        <Loading />
      </SubpageLayout>
    )
  }
  if (profile === null) {
    return (
      <SubpageLayout back="/extras/freunde" backLabel="Freunde" title="Nicht gefunden">
        <Stack>
          <Slip>
            <div style={{ font: 'var(--type-body-s)', color: 'var(--ink-2)' }}>Profile sieht man nur von Leuten, mit denen man verreist ist.</div>
          </Slip>
        </Stack>
      </SubpageLayout>
    )
  }

  const rows = (
    [
      ['Wohnort', profile.homeTown],
      ['Auto', profile.car],
      ['Kann', profile.skills],
      ['Schnarcht', profile.snores ? 'Ja' : null],
    ] as Array<[string, string | null]>
  ).filter((r): r is [string, string] => !!r[1])

  return (
    <SubpageLayout back="/extras/freunde" backLabel="Freunde" eyebrow="Freund:in" title="">
      <div style={{ padding: '0 20px', display: 'flex', alignItems: 'center', gap: 14, marginTop: -6 }}>
        <Avatar person={profile.person} style={{ width: 64, height: 64, fontSize: 18, border: '1.5px solid var(--ink)' }} />
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ font: 'var(--type-display-l)' }}>{profile.fullName}</div>
          <div style={{ font: 'var(--type-body-s)', color: 'var(--ink-2)', marginTop: 4 }}>
            {profile.homeTown ? `${profile.homeTown} · ` : ''}
            {profile.stats.trips} {profile.stats.trips === 1 ? 'Reise' : 'Reisen'} mit der Herde
          </div>
        </div>
      </div>
      <Stack>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <GruschelButton userId={profile.person.id} gruscheled={profile.gruscheled} size="md" onError={setError} />
          {profile.gruscheled && <span style={{ font: 'var(--type-caption)', color: 'var(--ink-3)' }}>{profile.person.name} hat es noch nicht gesehen.</span>}
        </div>
        <ErrorText>{error}</ErrorText>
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
        <Slip>
          <div className="hd-slip__title">Gemeinsame Reisen</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10, font: 'var(--type-body-s)' }}>
            {profile.sharedTrips.map((t) => (
              <InfoRow key={t.id} label={monthYear(t.startDate)}>
                {t.name}
              </InfoRow>
            ))}
          </div>
        </Slip>
      </Stack>
    </SubpageLayout>
  )
}
