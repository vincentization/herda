// PROFIL · ABZEICHEN (spoke): all seven badges with their three levels and progress to the next.
import { useState } from 'react'
import { useQuery } from 'convex/react'
import { api } from '../../convex/_generated/api'
import { SubpageLayout } from '../components/layouts'
import { BadgeMedal, type Badge } from '../components/Badges'
import { Eyebrow, Loading, ProgressBar, Slip, Stack } from '../components/ui'
import { todayISO } from '../lib/dates'

export default function BadgesPage() {
  const [today] = useState(todayISO)
  const badges = useQuery(api.badges.mine, { today })
  const levels = badges?.reduce((sum, b) => sum + b.level, 0) ?? 0
  // The one closest to its next level.
  const closest = badges
    ?.filter((b) => b.next && b.next.have > 0)
    .sort((a, b) => b.next!.have / b.next!.need - a.next!.have / a.next!.need)[0]

  return (
    <SubpageLayout
      back="/profil"
      backLabel="Profil"
      eyebrow="Profil"
      title="Abzeichen"
      sub={badges ? `${levels} von ${badges.length * 3} Stufen. Sieben Abzeichen, je drei Stufen.` : undefined}
    >
      {badges === undefined ? (
        <Loading />
      ) : (
        <Stack style={{ paddingBottom: 24 }}>
          {closest?.next && (
            <Slip callout>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
                <Eyebrow alert>Fast geschafft</Eyebrow>
                <span style={{ font: 'var(--type-meta)', color: 'var(--ink-3)' }}>
                  {closest.next.have}/{closest.next.need} {closest.next.unit}
                </span>
              </div>
              <div style={{ font: 'var(--type-display-xs)', marginTop: 6 }}>{closest.next.name}</div>
              <ProgressBar value={closest.next.have / closest.next.need} style={{ marginTop: 8 }} />
            </Slip>
          )}
          {badges.map((b) => (
            <BadgeRow key={b.key} badge={b} />
          ))}
        </Stack>
      )}
    </SubpageLayout>
  )
}

function BadgeRow({ badge }: { badge: Badge }) {
  return (
    <Slip style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
      <BadgeMedal badge={badge} size={52} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <Eyebrow>{badge.title}</Eyebrow>
        <div style={{ font: 'var(--type-display-xs)', marginTop: 3, color: badge.level ? 'var(--ink)' : 'var(--ink-3)' }}>
          {badge.level ? badge.name : 'Noch nicht freigeschaltet'}
        </div>
        {badge.next ? (
          <>
            <ProgressBar value={badge.next.have / badge.next.need} style={{ marginTop: 10 }} />
            <div style={{ font: 'var(--type-caption)', color: 'var(--ink-2)', marginTop: 6 }}>
              {Math.min(badge.next.have, badge.next.need)}/{badge.next.need} {badge.next.unit} → {badge.next.name}
            </div>
          </>
        ) : (
          <div style={{ font: 'var(--type-caption)', color: 'var(--ink-2)', marginTop: 6 }}>Alle drei Stufen geschafft.</div>
        )}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 10px', marginTop: 8 }}>
          {badge.levels.map((l, i) => (
            <span key={l.name} style={{ font: 'var(--type-caption)', color: i < badge.level ? 'var(--ink)' : 'var(--ink-3)', fontWeight: i < badge.level ? 600 : 400 }}>
              {l.name} · {l.need}
            </span>
          ))}
        </div>
      </div>
    </Slip>
  )
}
