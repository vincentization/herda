// Clickable phone demo on the landing page: the main screens of herda with placeholder data.
// Everything lives in local state; nothing talks to the backend.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Avatar, AvatarStack, Button, Checkbox, Chip, Eyebrow, Placeholder, ProgressBar, SeatRow, Slip, SlipHead, Stamp, type Color } from '../../components/ui'

export type DemoScreen = 'home' | 'rides' | 'groceries' | 'roster' | 'stay' | 'crew' | 'bring' | 'news' | 'extras' | 'profil'

type Seat = { initials: string; color: Color } | null

const GROCERIES: Array<[string, string]> = [
  ['Brötchen für Samstag', 'Maya'], ['Hafermilch', 'du'], ['Chili-Zutaten', 'Kai'], ['Kaffeebohnen', 'Sam'], ['Raclettekäse', 'Jonas'],
  ['Äpfel', ''], ['Grillkohle', 'du'], ['Spülmittel', ''], ['Klopapier', 'Lou'],
]
const BRING: Array<[string, string]> = [
  ['Beamer', 'Jonas'], ['Raclette-Grill', 'Maya'], ['Gewürze', 'du'], ['Spiele', 'Lou'], ['Lautsprecher', 'Kai'], ['Volleyball', ''], ['Kaffeemaschine', ''], ['Lichterkette', 'Ida'],
]
const MEALS = [
  { day: 'Fr · Abendbrot', dish: 'Chili sin Carne', team: 'Maya & Kai', mine: false },
  { day: 'Sa · Frühstück', dish: 'Rührei & Brötchen', team: 'Du & Lou', mine: true },
  { day: 'Sa · Abendbrot', dish: 'Raclette', team: 'Jonas & Ida', mine: false },
  { day: 'So · Frühstück', dish: 'Pancakes', team: 'Sam & Fiete', mine: false },
]
const STAY: Array<[string, string]> = [
  ['Adresse', 'Seeweg 1, 12345 Musterdorf'], ['Türpin', '4711'], ['WLAN', 'Herde-Gast · Passwort am Kühlschrank'],
  ['Check-in / Check-out', 'Fr ab 16 Uhr · Mo bis 11 Uhr'], ['Bettwäsche', 'Bring Bettwäsche und Handtücher mit'], ['Notfall', 'Vermieterin: 0123 456 789'],
]
const CREW: Array<{ initials: string; color: Color; name: string; from: string; note: string }> = [
  { initials: 'MA', color: 'terracotta', name: 'Maya', from: 'Berlin', note: 'Vegan' },
  { initials: 'KA', color: 'sage', name: 'Kai', from: 'Berlin', note: 'Nüsse' },
  { initials: 'LO', color: 'mustard', name: 'Lou', from: 'Hamburg', note: 'Alles' },
  { initials: 'JN', color: 'plum', name: 'Jonas', from: 'Leipzig', note: 'Laktosefrei' },
  { initials: 'ID', color: 'khaki', name: 'Ida', from: 'Leipzig', note: 'Vegetarisch' },
  { initials: 'SA', color: 'lake', name: 'Sam', from: 'Köln', note: 'Alles' },
]
const NEWS = [
  { title: 'Kai hat Chili eingetragen', when: 'vor 5 Min', text: 'Freitag gibt es Chili sin Carne. Melde dich, ob du mitisst.' },
  { title: 'Neues Auto ab Leipzig', when: 'vor 2 Std', text: 'Jonas fährt Fr um 13:30 und hat noch Plätze frei.' },
  { title: 'Unterkunft steht', when: 'gestern', text: 'Türpin und WLAN sind jetzt bei Unterkunft hinterlegt.' },
]
const EXTRAS = [
  { title: 'Rezepte', meta: '24', text: 'Mit Mengen pro Person, damit der Einkauf passt.' },
  { title: 'Beerpong', meta: 'Tabelle', text: 'Spiele eintragen, Turnierbaum, ewige Bestenliste.' },
  { title: 'Galerie', meta: '312 Fotos', text: 'Alle Bilder der Reise an einem Ort.' },
  { title: 'Sharepic', meta: 'neu', text: 'Ein Bild mit Ziel und Countdown für die Gruppe.' },
  { title: 'Freunde', meta: '18', text: 'Wer mit wem schon wie oft unterwegs war.' },
]
const PAST_TRIPS: Array<[string, string]> = [['Harz 2026', 'Waldhaus · 14 dabei'], ['Rügen 2025', 'Reetdachhof · 18 dabei'], ['Spreewald 2024', 'Bootshaus · 12 dabei']]

const TAB_OF: Record<DemoScreen, 'Reise' | 'Extras' | 'Profil'> = {
  home: 'Reise', rides: 'Reise', groceries: 'Reise', roster: 'Reise', stay: 'Reise', crew: 'Reise', bring: 'Reise', news: 'Reise', extras: 'Extras', profil: 'Profil',
}
const TAB_SCREEN = { Reise: 'home', Extras: 'extras', Profil: 'profil' } as const

const meta = { font: 'var(--type-meta)', color: 'var(--ink-2)' } as const
const title = { font: 'var(--type-display-l)' } as const
const sub = { font: 'var(--type-meta)', color: 'var(--ink-3)', marginTop: 6 } as const

function Screen({ heading, subline, children }: { heading: string; subline?: ReactNode; children: ReactNode }) {
  return (
    <div className="demo-stack">
      <div>
        <div style={title}>{heading}</div>
        {subline && <div style={sub}>{subline}</div>}
      </div>
      {children}
    </div>
  )
}

/** Count of checked items in a set. */
const countIn = (set: Record<number, boolean>) => Object.values(set).filter(Boolean).length

function useToggleSet(initial: Record<number, boolean>) {
  const [set, setSet] = useState(initial)
  return [set, (i: number, v: boolean) => setSet((s) => ({ ...s, [i]: v }))] as const
}

export function Demo({ screen, onScreen }: { screen: DemoScreen; onScreen: (s: DemoScreen) => void }) {
  const [seated, setSeated] = useState(false)
  const [eating, setEating] = useState<boolean | null>(null)
  const [groceries, setGrocery] = useToggleSet({ 0: true, 3: true })
  const [bring, setBring] = useToggleSet({ 0: true, 1: true, 4: true })
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0
  }, [screen])

  const gDone = countIn(groceries)
  const bDone = countIn(bring)
  const free = seated ? 1 : 2
  const freeLabel = free === 1 ? '1 Platz frei' : `${free} Plätze frei`
  const cars: Array<{ driver: string; route: string; seats: Seat[]; joinable?: boolean }> = [
    { driver: 'Maya', route: 'ab Berlin · Fr 15:00', seats: [{ initials: 'MA', color: 'terracotta' }, { initials: 'KA', color: 'sage' }, { initials: 'JO', color: 'lake' }, { initials: 'SA', color: 'mustard' }] },
    { driver: 'Jonas', route: 'ab Leipzig · Fr 13:30', joinable: true, seats: [{ initials: 'JN', color: 'plum' }, { initials: 'ID', color: 'khaki' }, seated ? { initials: 'DU', color: 'terracotta' } : null, null] },
    { driver: 'Lou', route: 'ab Hamburg · Sa 9:00', seats: [{ initials: 'LO', color: 'sage' }, { initials: 'BE', color: 'lake' }, { initials: 'FI', color: 'mustard' }, { initials: 'NI', color: 'plum' }, { initials: 'TO', color: 'khaki' }] },
  ]
  const needs = [!seated && 'Platz im Auto wählen', eating === null && 'Hunger melden', !bring[2] && 'Gewürze einpacken'].filter((n): n is string => !!n)
  const isTop = screen === 'home' || screen === 'extras' || screen === 'profil'

  return (
    <div className="demo-phone">
      <div className="demo-scroll" ref={scrollRef}>
        <div className="demo-topbar">
          {isTop ? (
            <span className="hd-wordmark">herda</span>
          ) : (
            <Button variant="ghost" size="sm" onClick={() => onScreen('home')}>← Übersicht</Button>
          )}
          <button type="button" className="demo-bell" aria-label="Neuigkeiten, 2 ungelesen" onClick={() => onScreen('news')}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
              <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
            </svg>
            <span className="demo-bell__badge">2</span>
          </button>
        </div>

        {screen === 'home' && (
          <div className="demo-stack">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
                <Eyebrow>Nächstes Abenteuer</Eyebrow>
                <div style={title}>Ostsee 2027</div>
                <div style={{ font: 'var(--type-meta)', color: 'var(--ink-3)' }}>Fr 14. – Mo 17. Mai · 16 dabei</div>
              </div>
              <Stamp value={12} label="Tage" />
            </div>
            {needs.length > 0 && (
              <Slip callout>
                <SlipHead title={`Braucht dich · ${needs.length}`} />
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                  {needs.map((n) => <Chip key={n}>{n}</Chip>)}
                </div>
              </Slip>
            )}
            <div className="demo-grid">
              <Slip tape="mustard" onClick={() => onScreen('rides')}>
                <SlipHead title="Wer fährt" />
                <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <SeatRow seats={cars.flatMap((c) => c.seats)} />
                  <span style={{ font: '600 12px/1.3 var(--font-ui)', color: 'var(--terracotta-deep)' }}>{freeLabel}</span>
                </div>
              </Slip>
              <Slip onClick={() => onScreen('groceries')}>
                <SlipHead title="Einkauf" />
                <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <span style={{ font: 'var(--type-display-xs)' }}>{gDone}/{GROCERIES.length}</span>
                  <ProgressBar value={gDone / GROCERIES.length} />
                </div>
              </Slip>
              <Slip onClick={() => onScreen('roster')}>
                <SlipHead title="Küchendienst" />
                <div style={{ ...meta, marginTop: 10 }}>Dein Dienst:<br />Sa · Frühstück</div>
              </Slip>
              <Slip onClick={() => onScreen('stay')}>
                <SlipHead title="Unterkunft" />
                <div style={{ ...meta, marginTop: 10 }}>Gutshaus am See<br />Check-in ab 16 Uhr</div>
              </Slip>
              <Slip onClick={() => onScreen('crew')}>
                <SlipHead title="Herde" />
                <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <AvatarStack people={[{ initials: 'MA', color: 'terracotta' }, { initials: 'KA', color: 'sage' }, { initials: 'LO', color: 'mustard' }, { initials: '+13', color: 'lake' }]} />
                  <span style={{ font: 'var(--type-caption)', color: 'var(--ink-3)' }}>16 dabei</span>
                </div>
              </Slip>
              <Slip onClick={() => onScreen('bring')}>
                <SlipHead title="Mitbringen" />
                <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <span style={{ font: 'var(--type-display-xs)' }}>{bDone}/{BRING.length}</span>
                  <ProgressBar value={bDone / BRING.length} />
                </div>
              </Slip>
            </div>
            <Slip>
              <SlipHead title="Splid" meta="Kosten teilen" />
              <div style={{ ...meta, marginTop: 6 }}>Ausgaben laufen über eure Splid-Gruppe. Der Link liegt immer hier.</div>
            </Slip>
          </div>
        )}

        {screen === 'rides' && (
          <Screen heading="Wer fährt" subline={`3 Autos · ${freeLabel}`}>
            {cars.map((c) => {
              const open = c.seats.filter((s) => !s).length
              return (
                <Slip key={c.driver}>
                  <SlipHead title={c.driver} meta={open ? `${open} frei` : 'voll'} alert={open > 0} />
                  <div style={{ ...meta, margin: '6px 0 12px' }}>{c.route}</div>
                  <SeatRow size="lg" seats={c.seats} />
                  {c.joinable && (
                    <div style={{ marginTop: 14 }}>
                      <Button size="sm" variant={seated ? 'secondary' : 'primary'} onClick={() => setSeated(!seated)}>
                        {seated ? 'Platz freigeben' : 'Platz nehmen'}
                      </Button>
                    </div>
                  )}
                </Slip>
              )
            })}
          </Screen>
        )}

        {screen === 'groceries' && (
          <Screen heading="Einkauf" subline={`${gDone}/${GROCERIES.length} im Wagen · Großeinkauf Fr`}>
            <ProgressBar value={gDone / GROCERIES.length} />
            <Slip>
              <div className="demo-list">
                {GROCERIES.map(([label, who], i) => (
                  <Checkbox key={label} label={label} who={who || undefined} checked={!!groceries[i]} onChange={(v) => setGrocery(i, v)} />
                ))}
              </div>
            </Slip>
          </Screen>
        )}

        {screen === 'roster' && (
          <Screen heading="Küchendienst">
            <Slip callout>
              <SlipHead title="Isst du heute mit?" />
              <div style={{ ...meta, margin: '6px 0 12px' }}>
                {13 + (eating ? 1 : 0)} von 16 essen heute Abend mit{eating === true ? ' · du bist dabei' : eating === false ? ' · du bist raus' : ''}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <Button size="sm" variant={eating === true ? 'primary' : 'secondary'} onClick={() => setEating(true)}>Ich esse mit</Button>
                <Button size="sm" variant={eating === false ? 'primary' : 'secondary'} onClick={() => setEating(false)}>Heute nicht</Button>
              </div>
            </Slip>
            {MEALS.map((m) => (
              <Slip key={m.day}>
                <SlipHead title={m.dish} meta={m.day} alert={m.mine} />
                <div style={{ ...meta, marginTop: 8 }}>Team: {m.team}</div>
              </Slip>
            ))}
          </Screen>
        )}

        {screen === 'stay' && (
          <Screen heading="Unterkunft" subline="Gutshaus am See · 8 Zimmer">
            <Placeholder style={{ height: 140 }}>Foto der Unterkunft</Placeholder>
            <Slip>
              <div className="demo-list">
                {STAY.map(([k, v]) => (
                  <div key={k} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <Eyebrow>{k}</Eyebrow>
                    <span style={{ font: 'var(--type-body-s)' }}>{v}</span>
                  </div>
                ))}
              </div>
            </Slip>
            <div><Button variant="primary">In Karten öffnen →</Button></div>
          </Screen>
        )}

        {screen === 'crew' && (
          <Screen heading="Herde" subline="16 dabei · 2 überlegen noch">
            <Slip>
              <div className="demo-list">
                {CREW.map((p) => (
                  <div key={p.name} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <Avatar person={p} />
                    <div style={{ flex: '1 1 auto', minWidth: 0 }}>
                      <div style={{ font: '600 14px/1.3 var(--font-ui)' }}>{p.name}</div>
                      <div style={{ font: 'var(--type-caption)', color: 'var(--ink-3)' }}>aus {p.from}</div>
                    </div>
                    <Chip tone="quiet">{p.note}</Chip>
                  </div>
                ))}
              </div>
            </Slip>
          </Screen>
        )}

        {screen === 'bring' && (
          <Screen heading="Mitbringliste" subline={`${bDone}/${BRING.length} eingepackt`}>
            <Slip>
              <div className="demo-list">
                {BRING.map(([label, who], i) => (
                  <Checkbox key={label} label={label} who={who || undefined} checked={!!bring[i]} onChange={(v) => setBring(i, v)} />
                ))}
              </div>
            </Slip>
          </Screen>
        )}

        {screen === 'news' && (
          <Screen heading="Neuigkeiten">
            {NEWS.map((n) => (
              <Slip key={n.title}>
                <SlipHead title={n.title} meta={n.when} />
                <div style={{ ...meta, marginTop: 6 }}>{n.text}</div>
              </Slip>
            ))}
          </Screen>
        )}

        {screen === 'extras' && (
          <Screen heading="Extras">
            {EXTRAS.map((x) => (
              <Slip key={x.title}>
                <SlipHead title={x.title} meta={x.meta} />
                <div style={{ ...meta, marginTop: 6 }}>{x.text}</div>
              </Slip>
            ))}
          </Screen>
        )}

        {screen === 'profil' && (
          <div className="demo-stack">
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <Avatar person={{ initials: 'DU', color: 'terracotta' }} size="lg" />
              <div>
                <div style={title}>Du</div>
                <div style={{ font: 'var(--type-meta)', color: 'var(--ink-3)' }}>aus Berlin · 5 Reisen dabei</div>
              </div>
            </div>
            <Slip>
              <SlipHead title="Essen & Schlafen" />
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                <Chip>Vegetarisch</Chip><Chip>Laktosefrei</Chip><Chip>Schnarcht nicht</Chip>
              </div>
            </Slip>
            <Slip tape="lake">
              <SlipHead title="Achievements" meta="3 von 12" />
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                <Chip tone="accent">5 Reisen</Chip><Chip tone="accent">Küchenchef</Chip><Chip tone="accent">Beerpong-König</Chip>
              </div>
            </Slip>
            <Slip>
              <SlipHead title="Frühere Reisen" />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 10 }}>
                {PAST_TRIPS.map(([name, where]) => (
                  <div key={name} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, font: 'var(--type-meta)' }}>
                    <span>{name}</span>
                    <span style={{ color: 'var(--ink-3)' }}>{where}</span>
                  </div>
                ))}
              </div>
            </Slip>
          </div>
        )}
      </div>

      <nav aria-label="Demo-Menü" className="hd-nav hd-nav--floating">
        {(['Reise', 'Extras', 'Profil'] as const).map((t) => (
          <button key={t} type="button" className="hd-nav__item" aria-current={TAB_OF[screen] === t ? 'page' : undefined} onClick={() => onScreen(TAB_SCREEN[t])}>
            {t}
          </button>
        ))}
      </nav>
    </div>
  )
}
