// Neuigkeiten (design "Notification system › Neuigkeiten"): "Braucht dich" tasks of the active trip on top
// (they stay until done), then news (Gruscheln). Opened from the bell on the Übersicht.
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useMutation, useQuery } from 'convex/react'
import { api } from '../../convex/_generated/api'
import { SubpageLayout } from '../components/layouts'
import { PushPrompt } from '../components/PushPrompt'
import { RollsSheet } from '../components/RollsSheet'
import { Avatar, Button, Loading, Slip } from '../components/ui'
import { dayShort, todayISO } from '../lib/dates'
import { timeAgo } from '../lib/notifications'
import { useSession } from '../lib/session'

type Filter = 'alle' | 'reise' | 'profil'

const ICONS = {
  bread: 'M5 11a4 4 0 0 1 4-6h6a4 4 0 0 1 4 6v8H5z M9 11v4 M15 11v4',
  bag: 'M5 8h14l-1 12H6z M9 8V6a3 3 0 0 1 6 0v2',
  bed: 'M3 19V7 M3 15h18v4 M21 15v-3a3 3 0 0 0-3-3h-8v6 M6.5 12.5a1.5 1.5 0 1 0 0-.1',
}

function Icon({ d }: { d: string }) {
  return (
    <span className="inbox-icon">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={d} />
      </svg>
    </span>
  )
}

export default function NewsPage() {
  const { trip } = useSession()
  const navigate = useNavigate()
  const inbox = useQuery(api.inbox.list, { tripId: trip?.id, today: todayISO() })
  const markAllRead = useMutation(api.inbox.markAllRead)
  const gruscheln = useMutation(api.friends.gruscheln)
  const dismiss = useMutation(api.friends.dismiss)
  const [filter, setFilter] = useState<Filter>('alle')
  const [rollsOpen, setRollsOpen] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)

  const mods = trip?.modules
  const tasks: Array<{ key: string; icon: string; title: string; meta: string; due?: string; action: string; primary?: boolean; open: () => void }> = []
  if (inbox && trip && mods) {
    const n = inbox.needs
    if (mods.roster && n.rollsFor)
      tasks.push({ key: 'rolls', icon: ICONS.bread, title: 'Brötchen für morgen', meta: `Frühstück ${dayShort(n.rollsFor)} · wie viele willst du?`, due: 'Bis heute Abend', action: 'Eintragen', primary: true, open: () => setRollsOpen(true) })
    if (mods.stay && n.bed) tasks.push({ key: 'bed', icon: ICONS.bed, title: 'Such dir ein Bett aus', meta: `Unterkunft · ${trip.name}`, action: 'Ansehen', open: () => navigate('/unterkunft') })
    if (mods.packing && n.openGroupItem)
      tasks.push({ key: 'bring', icon: ICONS.bag, title: `${n.openGroupItem} ist noch offen`, meta: 'Mitbringliste · noch ohne Namen', action: 'Übernehmen', open: () => navigate('/mitbringen') })
  }
  const news = inbox?.news ?? []
  const unreadNews = news.filter((g) => g.unread).length
  const counts: Record<Filter, number> = { alle: tasks.length + unreadNews, reise: tasks.length, profil: unreadNews }
  const shownTasks = filter === 'profil' ? [] : tasks
  const shownNews = filter === 'reise' ? [] : news

  const run = (key: string, action: () => Promise<unknown>) => {
    setBusy(key)
    void action().finally(() => setBusy(null))
  }

  const sub = inbox === undefined ? undefined : counts.alle ? `${counts.alle} neu${tasks.length ? ` · ${tasks.length} davon ${tasks.length === 1 ? 'braucht' : 'brauchen'} dich` : ''}` : 'Du bist auf dem Laufenden'

  return (
    <SubpageLayout
      back="/"
      backLabel="Reise"
      eyebrow={trip?.name}
      title="Neuigkeiten"
      sub={sub}
      action={
        unreadNews > 0 ? (
          <Button size="sm" variant="ghost" onClick={() => void markAllRead({})}>
            Alle gelesen
          </Button>
        ) : undefined
      }
    >
      {inbox === undefined ? (
        <Loading />
      ) : (
        <div style={{ padding: '14px 16px 120px', display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div role="group" aria-label="Filter" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {(
              [
                ['alle', 'Alle'],
                ['reise', 'Reise'],
                ['profil', 'Profil'],
              ] as const
            ).map(([id, label]) => (
              <button key={id} type="button" className="inbox-filter" aria-pressed={filter === id} onClick={() => setFilter(id)}>
                {label}
                <span className="inbox-filter__count">{counts[id]}</span>
              </button>
            ))}
          </div>

          <PushPrompt />

          {shownTasks.length > 0 && (
            <Slip callout style={{ boxShadow: 'var(--shadow-s)', padding: '14px 14px 4px', borderRadius: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                <div className="hd-eyebrow" style={{ color: 'var(--terracotta-deep)' }}>
                  Braucht dich · {shownTasks.length}
                </div>
                <div style={{ font: 'var(--type-caption)', color: 'var(--ink-3)' }}>bleibt bis erledigt</div>
              </div>
              {shownTasks.map((t, i) => (
                <div key={t.key} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '12px 0', borderTop: i ? '1.5px dashed rgba(31,27,22,.25)' : 'none' }}>
                  <Icon d={t.icon} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ font: '600 14px/1.3 var(--font-ui)' }}>{t.title}</div>
                    <div style={{ font: 'var(--type-body-s)', color: 'var(--ink-3)' }}>{t.meta}</div>
                    {t.due && <div style={{ font: '600 12px/1.4 var(--font-ui)', color: 'var(--terracotta-deep)', marginTop: 2 }}>{t.due}</div>}
                  </div>
                  <Button size="sm" variant={t.primary ? 'primary' : 'secondary'} onClick={t.open}>
                    {t.action}
                  </Button>
                </div>
              ))}
            </Slip>
          )}

          {shownNews.length > 0 && (
            <div>
              <div className="hd-eyebrow" style={{ padding: '0 2px 8px' }}>
                Neu
              </div>
              <Slip style={{ padding: '0 14px' }}>
                {shownNews.map((g, i) => (
                  <div key={g.id} style={{ display: 'flex', gap: 12, alignItems: 'flex-start', padding: '13px 0', borderTop: i ? '1.5px solid #e8dfcd' : 'none', opacity: g.unread ? 1 : 0.62 }}>
                    <Avatar person={g.from} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <button
                        type="button"
                        onClick={() => {
                          if (g.unread) void dismiss({ id: g.id })
                          navigate(`/extras/freunde/${g.from.id}`)
                        }}
                        style={{ all: 'unset', cursor: 'pointer', display: 'block' }}
                      >
                        <div className="hd-eyebrow">Freunde</div>
                        <div style={{ font: '600 14px/1.3 var(--font-ui)', marginTop: 2 }}>{g.from.name} hat dich gegruschelt</div>
                      </button>
                      {g.unread && (
                        <div style={{ marginTop: 8 }}>
                          <Button
                            size="sm"
                            disabled={busy === g.id}
                            // Can fail (no longer friends): then just mark it read.
                            onClick={() => run(g.id, () => gruscheln({ userId: g.from.id }).catch(() => dismiss({ id: g.id })))}
                          >
                            Zurückgruscheln
                          </Button>
                        </div>
                      )}
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8, flex: 'none' }}>
                      <div style={{ font: 'var(--type-caption)', color: 'var(--ink-3)' }}>{timeAgo(g.at)}</div>
                      {g.unread && <div className="inbox-unread" aria-label="ungelesen" />}
                    </div>
                  </div>
                ))}
              </Slip>
            </div>
          )}

          {shownTasks.length === 0 && shownNews.length === 0 && (
            <div style={{ textAlign: 'center', padding: '48px 12px', color: 'var(--ink-2)' }}>
              <div style={{ font: 'var(--type-display-s)', color: 'var(--ink)' }}>Alles erledigt</div>
              <div style={{ font: 'var(--type-body-s)', marginTop: 6 }}>Hier ist gerade nichts für dich.</div>
            </div>
          )}
        </div>
      )}
      {rollsOpen && trip && inbox?.needs.rollsFor && <RollsSheet tripId={trip.id} date={inbox.needs.rollsFor} onClose={() => setRollsOpen(false)} />}
    </SubpageLayout>
  )
}
