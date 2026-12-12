// REISE · ÜBERSICHT (design: Herda App v4 DE); "⋯" top right opens Reise wechseln / Neue Reise / Reise verwalten.
import { useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useMutation, useQuery } from 'convex/react'
import { api } from '../../convex/_generated/api'
import { TopBar } from '../components/layouts'
import { NotificationBell } from '../components/NotificationBell'
import { PushPrompt } from '../components/PushPrompt'
import { TripMenu } from '../components/TripMenu'
import { RollsSheet } from '../components/RollsSheet'
import { AvatarStack, Button, ButtonLink, Chip, Eyebrow, Grid2, Loading, ProgressBar, SeatRow, Slip, SlipHead, Stack, Stamp } from '../components/ui'
import { dateRange, dayShort, daysBetween, daysUntil, monthYear, phaseOf, todayISO } from '../lib/dates'
import { useInboxCount } from '../lib/notifications'
import { useSession, type ActiveTrip, type Me } from '../lib/session'

/** "Kai", "Kai & Lou", "Kai, Lou & Ida" */
function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? ''
  return names.slice(0, -1).join(', ') + ' & ' + names[names.length - 1]
}

const weekday = (iso: string) => dayShort(iso).split(' ')[0]

/** Bell top right (replaces the avatar; Profil is in the tab bar). */
function Bell({ tripId }: { tripId?: ActiveTripId }) {
  return <NotificationBell count={useInboxCount(tripId)} />
}
type ActiveTripId = NonNullable<ActiveTrip>['id']

export default function HomePage() {
  const { me, trip } = useSession()
  if (!trip) return <NoTrip />
  return <TripHome key={trip.id} me={me} trip={trip} />
}

function NoTrip() {
  const navigate = useNavigate()
  return (
    <>
      <TopBar right={<Bell />} />
      <div style={{ padding: '14px 20px 0' }}>
        <div style={{ font: 'var(--type-display-l)', marginTop: 6 }}>Noch keine Reise</div>
        <div style={{ font: 'var(--type-body-s)', color: 'var(--ink-2)', marginTop: 8, textWrap: 'pretty' }}>
          Leg eine neue Reise an oder öffne den Reise-Link, den du von der Orga bekommen hast.
        </div>
        <Button variant="primary" style={{ marginTop: 18 }} onClick={() => navigate('/admin/neu')}>
          Neue Reise starten
        </Button>
      </div>
    </>
  )
}

function TripHome({ me, trip }: { me: Me; trip: NonNullable<ActiveTrip> }) {
  const navigate = useNavigate()
  const today = todayISO()
  const data = useQuery(api.overview.get, { tripId: trip.id, today })
  const trips = useQuery(api.trips.mine)
  const setActive = useMutation(api.trips.setActive)
  // The 20-Uhr notification links to /?broetchen and opens the question right away.
  // The in-app toast links there too, possibly while the Übersicht is already open.
  const [params, setParams] = useSearchParams()
  const [rollsAsked, setRollsOpen] = useState(false)
  const rollsOpen = rollsAsked || params.has('broetchen')
  const closeRolls = () => {
    setRollsOpen(false)
    if (params.has('broetchen'))
      setParams(
        (p) => {
          p.delete('broetchen')
          return p
        },
        { replace: true },
      )
  }

  const phase = phaseOf(trip)
  const isPast = phase === 'past'
  const during = phase === 'during'
  const mods = trip.modules

  const eyebrow = isPast ? 'Frühere Reise · ' + monthYear(trip.startDate) : during ? 'Unterwegs' : 'Nächstes Abenteuer'
  const totalDays = daysBetween(trip.startDate, trip.endDate).length
  let stampNum: number
  let stampLabel: string
  if (isPast) {
    stampNum = Math.max(0, totalDays - 1)
    stampLabel = stampNum === 1 ? 'Nacht' : 'Nächte'
  } else if (during) {
    stampNum = daysBetween(trip.startDate, today).length
    stampLabel = `von ${totalDays} Tagen`
  } else {
    stampNum = daysUntil(trip.startDate)
    stampLabel = stampNum === 1 ? 'Tag' : 'Tage'
  }

  const next = (trips ?? [])
    .filter((t) => t.id !== trip.id && phaseOf(t) !== 'past')
    .sort((a, b) => a.startDate.localeCompare(b.startDate))[0]

  const nameOf = (p: { id: string; name: string }) => (p.id === me.id ? 'Du' : p.name)

  // ---- Braucht dich ----
  const needs: Array<{ key: string; label: string; open: () => void }> = []
  if (data && !isPast) {
    if (data.needs.bed) needs.push({ key: 'bed', label: 'Bett wählen', open: () => navigate('/unterkunft') })
    if (mods.packing && data.needs.openGroupItem) needs.push({ key: 'bring', label: `${data.needs.openGroupItem}?`, open: () => navigate('/mitbringen') })
    // Brötchen for tomorrow's Frühstück (also asked by notification at 20 Uhr).
    if (mods.roster && data.needs.rollsFor) needs.unshift({ key: 'rolls', label: 'Brötchen für morgen?', open: () => setRollsOpen(true) })
  }

  // Design: "Du kochst Mo · Küchendienst Do" — first shift as a sentence, the next as a noun; two at most so it fits one line.
  const FIRST_SHIFT = { koch: (d: string) => `Du kochst ${d}`, dienst: (d: string) => `Küchendienst ${d}` }
  const SHIFT_NOUN = { koch: 'Kochen', dienst: 'Küchendienst' }
  const shiftsMeta = data?.roster.myShifts
    .slice(0, 2)
    .map((s, i) => (i === 0 ? FIRST_SHIFT[s.role](weekday(s.date)) : `${SHIFT_NOUN[s.role]} ${weekday(s.date)}`))
    .join(' · ')

  const stayLine = data ? [data.stay.rooms > 0 ? `${data.stay.rooms} Zimmer` : null, data.stay.checkIn ? `ab ${data.stay.checkIn}` : null].filter(Boolean).join(' · ') : ''

  return (
    <>
      <TopBar
        right={
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <TripMenu activeId={trip.id} isOrga={trip.role === 'orga'} />
            <Bell tripId={trip.id} />
          </div>
        }
      />
      <div style={{ padding: '14px 20px 0', display: 'flex', gap: 14, alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <div style={{ minWidth: 0 }}>
          <Eyebrow>{eyebrow}</Eyebrow>
          <div style={{ font: 'var(--type-display-l)', marginTop: 6, textWrap: 'pretty' }}>{trip.name}</div>
          <div style={{ font: 'var(--type-body-s)', color: 'var(--ink-2)', marginTop: 8 }}>
            {dateRange(trip.startDate, trip.endDate)}
            {data && ` · ${data.members.dabei}${isPast ? ' waren dabei' : ' dabei'}`}
          </div>
        </div>
        <Stamp value={stampNum} label={stampLabel} />
      </div>

      {isPast && (
        <Slip callout style={{ margin: '18px 16px 0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ font: 'var(--type-body-s)' }}>Frühere Reise. Listen sind nur lesbar.</div>
          {next && (
            <Button size="sm" style={{ whiteSpace: 'nowrap', flex: 'none' }} onClick={() => void setActive({ tripId: next.id })}>
              Zur {next.short}
            </Button>
          )}
        </Slip>
      )}

      {data === undefined ? (
        <Loading />
      ) : (
        <>
          {during && data.today && (
            <TodaySlip today={data.today} names={(data.today.cookingWith ?? []).map(nameOf)} cooking={data.today.cookingWith !== null} />
          )}

          {!isPast && <PushPrompt dismissible style={{ margin: '18px 16px 0' }} />}

          {needs.length > 0 && (
            <Slip callout style={{ margin: '18px 16px 0' }}>
              <Eyebrow alert>Braucht dich · {needs.length}</Eyebrow>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                {needs.map((n, i) => (
                  <Chip key={n.key} tone={i === 0 ? 'accent' : 'default'} onClick={n.open}>
                    {n.label}
                  </Chip>
                ))}
              </div>
            </Slip>
          )}

          {(() => {
            // Before the trip: Herde, Unterkunft, Wer fährt, Mitbringliste on top; the rest waits faded under "Später".
            // From the start date on, the trip modules move up and the planning ones follow (not faded).
            const planning = (
              <>
            {(mods.crew || mods.stay) && (
              <Grid2>
                {mods.crew && (
                  <Tile title="Herde" onClick={() => navigate('/herde')}>
                    <div style={{ font: 'var(--type-caption)', color: 'var(--ink-2)', marginTop: 8 }}>
                      {data.members.dabei} dabei{data.members.vielleicht > 0 && ` · ${data.members.vielleicht} vielleicht`}
                    </div>
                    {data.members.preview.length > 0 && (
                      <div style={{ marginTop: 8, display: 'flex' }}>
                        <AvatarStack people={data.members.preview} />
                      </div>
                    )}
                  </Tile>
                )}
                {mods.stay && (
                  <Tile title="Unterkunft" onClick={() => navigate('/unterkunft')}>
                    {data.stay.name && <div style={{ font: 'var(--type-caption)', color: 'var(--ink-2)', marginTop: 8 }}>{data.stay.name}</div>}
                    {stayLine && <div style={{ font: '600 13px/1.4 var(--font-ui)', marginTop: 2 }}>{stayLine}</div>}
                    {!data.stay.name && !stayLine && <div style={{ font: 'var(--type-caption)', color: 'var(--ink-3)', marginTop: 8 }}>Noch keine Infos zur Unterkunft</div>}
                  </Tile>
                )}
              </Grid2>
            )}
            {mods.rides && (
              <Slip tape="mustard" onClick={() => navigate('/fahrten')}>
                <SlipHead
                  title="Wer fährt"
                  meta={
                    data.rides.needSeat.length > 0
                      ? `${joinNames(data.rides.needSeat.map(nameOf))} ${data.rides.needSeat.length === 1 ? 'braucht' : 'brauchen'} einen Platz`
                      : 'Alle haben einen Platz'
                  }
                  alert={data.rides.needSeat.length > 0}
                />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12, font: '500 13px var(--font-ui)' }}>
                  {data.rides.cars.map((car) => (
                    <div key={car.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                      <span>{car.name}</span>
                      <SeatRow seats={car.seats} />
                    </div>
                  ))}
                  {data.rides.cars.length === 0 && <span style={{ font: 'var(--type-caption)', color: 'var(--ink-3)' }}>Noch keine Fahrten.</span>}
                </div>
              </Slip>
            )}
            {mods.packing && <CountTile title="Mitbringliste" done={data.packing.done} total={data.packing.total} onClick={() => navigate('/mitbringen')} />}
          </>
            )
            const hasLater = mods.groceries || (mods.roster && data.roster.days.length > 0) || mods.gallery || !!trip.splidUrl
            const later = (
              <>
            {mods.groceries && <CountTile title="Einkauf" done={data.groceries.done} total={data.groceries.total} onClick={() => navigate('/einkauf')} />}
            {mods.roster && data.roster.days.length > 0 && (
              <Slip onClick={() => navigate('/kuechendienst')}>
                <SlipHead title="Küchendienst" meta={shiftsMeta || undefined} />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
                  {data.roster.days.map((d) => (
                    <div key={d.date} style={{ display: 'flex', alignItems: 'center', gap: 10, font: 'var(--type-body-s)' }}>
                      <span style={{ width: 52, flex: 'none', font: '600 12px var(--font-ui)', color: 'var(--ink-3)' }}>{dayShort(d.date)}</span>
                      <span style={{ flex: 1, minWidth: 0 }}>{d.dinner ?? '–'}</span>
                      <AvatarStack people={d.cooks} />
                    </div>
                  ))}
                </div>
              </Slip>
            )}
            {mods.gallery && (
              <Slip onClick={() => navigate('/galerie')}>
                <SlipHead
                  title="Galerie"
                  meta={
                    data.gallery.total === 0
                      ? isPast
                        ? 'Keine Fotos geteilt'
                        : 'Noch keine Fotos. Lade die ersten hoch.'
                      : `${data.gallery.total}${data.gallery.capped ? '+' : ''} ${data.gallery.total === 1 ? 'Foto' : 'Fotos'}`
                  }
                />
                {data.gallery.preview.length > 0 && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, marginTop: 12 }}>
                    {data.gallery.preview.map((url) => (
                      <img key={url} src={url} alt="" loading="lazy" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 6, display: 'block' }} />
                    ))}
                  </div>
                )}
              </Slip>
            )}
            {trip.splidUrl &&
              (during ? (
                <Slip style={{ padding: '8px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, boxShadow: 'var(--shadow-xs)' }}>
                  <span style={{ font: 'var(--type-label)' }}>Splid · Gemeinsame Ausgaben</span>
                  <ButtonLink href={trip.splidUrl} variant="ghost" size="sm">
                    Öffnen →
                  </ButtonLink>
                </Slip>
              ) : (
                <Slip style={{ padding: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <div style={{ minWidth: 0 }}>
                    <div className="hd-slip__title">Splid</div>
                    <div style={{ font: 'var(--type-caption)', color: 'var(--ink-2)', marginTop: 4 }}>Gemeinsame Ausgaben</div>
                  </div>
                  <ButtonLink href={trip.splidUrl} size="sm" style={{ flex: 'none' }}>
                    Splid öffnen →
                  </ButtonLink>
                </Slip>
              ))}
          </>
            )
            if (phase !== 'before') {
              return (
                <Stack>
                  {later}
                  {planning}
                </Stack>
              )
            }
            return (
              <>
                <Stack>{planning}</Stack>
                {hasLater && (
                  <div style={{ marginTop: 26 }}>
                    <Eyebrow style={{ padding: '0 20px' }}>Später</Eyebrow>
                    <div className="home-later">
                      <Stack style={{ paddingTop: 10 }}>{later}</Stack>
                    </div>
                  </div>
                )}
              </>
            )
          })()}
        </>
      )}

      {rollsOpen && data?.needs.rollsFor && <RollsSheet tripId={trip.id} date={data.needs.rollsFor} onClose={closeRolls} />}
    </>
  )
}

function TodaySlip({
  today,
  names,
  cooking,
}: {
  today: { date: string; breakfast: string | null; lunch: string | null; dinner: string | null }
  names: string[]
  cooking: boolean
}) {
  const rows = (
    [
      ['Frühstück', today.breakfast],
      ['Mittag', today.lunch],
      ['Abendessen', today.dinner],
    ] as const
  ).filter(([, v]) => v)
  if (rows.length === 0 && !cooking) return null
  return (
    <Slip tape="lake" style={{ margin: '18px 16px 0' }}>
      <SlipHead title={`Heute · ${dayShort(today.date)}`} />
      {rows.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12, font: 'var(--type-body-s)' }}>
          {rows.map(([label, value]) => (
            <div key={label} style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
              <span style={{ color: 'var(--ink-3)' }}>{label}</span>
              <span>{value}</span>
            </div>
          ))}
        </div>
      )}
      {cooking && (
        <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1.5px dashed var(--paper-sunk)', font: '600 13px var(--font-ui)', color: 'var(--terracotta-ink)' }}>
          {names.length > 0 ? `Du kochst heute mit ${joinNames(names)}.` : 'Du kochst heute.'}
        </div>
      )}
    </Slip>
  )
}

function Tile({ title, onClick, children }: { title: string; onClick: () => void; children?: ReactNode }) {
  return (
    // Flex column from the top: a button centres its content vertically when the grid row stretches it.
    <Slip onClick={onClick} style={{ padding: 14, display: 'flex', flexDirection: 'column', justifyContent: 'flex-start' }}>
      <div className="hd-slip__title">{title}</div>
      {children}
    </Slip>
  )
}

function CountTile({ title, done, total, onClick }: { title: string; done: number; total: number; onClick: () => void }) {
  return (
    <Tile title={title} onClick={onClick}>
      <div style={{ font: '400 30px/1.1 var(--font-display)', marginTop: 8 }}>
        {done}
        <span style={{ fontSize: 16, color: 'var(--ink-3)' }}>/{total}</span>
      </div>
      <ProgressBar value={total ? done / total : 0} style={{ marginTop: 8 }} />
    </Tile>
  )
}
