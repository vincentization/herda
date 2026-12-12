// LANDING (signed out, at "/"): what herda is, a clickable phone demo with placeholder data,
// the features with small illustrations, and clear ways to sign in or create an account.
import { useState, type ComponentType, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Button, Chip, Eyebrow, Slip, Stamp, Wordmark } from '../components/ui'
import { Demo, type DemoScreen } from './landing/Demo'
import { IllBring, IllCrew, IllExtras, IllGroceries, IllKitchen, IllNews, IllOverview, IllRides, IllStay } from './landing/illustrations'
import './landing/landing.css'

/** Router link that looks like an hd-btn. */
function LinkButton({ to, variant = 'secondary', children }: { to: string; variant?: 'secondary' | 'primary'; children: ReactNode }) {
  return (
    <Link
      to={to}
      className={'hd-btn' + (variant === 'primary' ? ' hd-btn--primary' : '')}
      style={{ textDecoration: 'none', color: variant === 'primary' ? 'var(--text-on-accent)' : 'var(--ink)' }}
    >
      {children}
    </Link>
  )
}

function scrollToId(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

type Feature = {
  Art: ComponentType
  /** Background of the illustration panel. */
  tint: string
  wide?: boolean
  tape?: 'mustard' | 'sage' | 'terracotta' | 'lake'
  eyebrow: string
  title: string
  text: string
  chips: string[]
  demo: DemoScreen
}

// Light tints of the accent colours for the illustration panels (the system only has a terracotta tint).
const TINT = { terracotta: 'var(--terracotta-tint)', sage: '#e4ebe0', mustard: '#f7e9c8', lake: '#dfe7ef', plum: '#f1e1e6' }

const FEATURES: Feature[] = [
  {
    Art: IllOverview, tint: TINT.terracotta, wide: true, tape: 'mustard', eyebrow: 'Vor · während · nach', title: 'Eine Startseite, die mitdenkt',
    text: 'Vor der Reise zählt ein Stempel die Tage runter. Am Anreisetag stehen Autos, Zimmer und Adresse oben, im Urlaub das Abendbrot und dein nächster Dienst.',
    chips: ['Countdown', 'Braucht dich', 'Splid-Link'], demo: 'home',
  },
  {
    Art: IllRides, tint: TINT.sage, eyebrow: 'Anreise', title: 'Wer fährt',
    text: 'Autos mit Abfahrtsort und Uhrzeit, freie Plätze auf einen Blick. Mitfahren mit einem Tipp.',
    chips: ['Freie Plätze', 'Abfahrt'], demo: 'rides',
  },
  {
    Art: IllKitchen, tint: TINT.mustard, tape: 'terracotta', eyebrow: 'Im Urlaub', title: 'Küchendienst & Essen',
    text: 'Essensplan pro Tag, fair verteilte Dienste und eine Hungerabfrage für die richtigen Portionen.',
    chips: ['Rezepte', 'Hunger-Abfrage'], demo: 'roster',
  },
  {
    Art: IllGroceries, tint: TINT.lake, eyebrow: 'Anreisetag', title: 'Einkauf',
    text: 'Eine Liste für den Großeinkauf. Wer was übernimmt, steht dran, Abgehaktes sehen alle sofort.',
    chips: ['Abhaken', 'Zuständig'], demo: 'groceries',
  },
  {
    Art: IllBring, tint: TINT.plum, eyebrow: 'Vor der Reise', title: 'Mitbringliste',
    text: 'Beamer, Raclette, Spiele: alle tragen ein, was sie mitbringen. Nichts fehlt, nichts liegt doppelt im Kofferraum.',
    chips: ['Wer bringt was'], demo: 'bring',
  },
  {
    Art: IllStay, tint: TINT.sage, tape: 'sage', eyebrow: 'Anreise', title: 'Unterkunft',
    text: 'Adresse, Türpin, WLAN, Check-in und -out, Bettwäsche und Notfallnummern an einem Ort.',
    chips: ['Türpin', 'WLAN', 'Karte'], demo: 'stay',
  },
  {
    Art: IllNews, tint: TINT.terracotta, eyebrow: 'Immer', title: 'Neuigkeiten',
    text: 'Glocke, Badge und Push aufs Handy, wenn sich etwas ändert oder du dran bist.',
    chips: ['Push', 'Ankündigungen'], demo: 'news',
  },
  {
    Art: IllExtras, tint: TINT.lake, eyebrow: 'Danach', title: 'Extras & Archiv',
    text: 'Rezepte, Beerpong-Tabelle, Fotogalerie, Achievements und alle früheren Reisen der Gruppe.',
    chips: ['Beerpong', 'Galerie', 'Achievements'], demo: 'extras',
  },
  {
    Art: IllCrew, tint: TINT.mustard, wide: true, tape: 'lake', eyebrow: 'Die Gruppe', title: 'Herde',
    text: 'Profile mit Ernährung, Unverträglichkeiten, Wohnort und Schnarchfaktor. Damit Kochplan und Fahrgemeinschaften wie von selbst passen.',
    chips: ['Ernährung', 'Allergien', 'Anreise von', 'Schnarchst du?'], demo: 'crew',
  },
]

const STEPS = [
  { title: 'Reise anlegen', text: 'Ziel, Zeitraum, Unterkunft und Zimmer eintragen. Dauert keine fünf Minuten.' },
  { title: 'Link teilen', text: 'Den Reiselink in die Gruppe schicken. Wer draufklickt, ist Teil der Herde.' },
  { title: 'Loslassen', text: 'Alle tragen sich selbst ein: Auto, Dienste, Einkäufe. Du musst niemandem mehr hinterherschreiben.' },
]

export default function LandingPage() {
  const [screen, setScreen] = useState<DemoScreen>('home')

  const showInDemo = (s: DemoScreen) => {
    setScreen(s)
    scrollToId('demo')
  }

  return (
    <div className="landing">
      <header className="landing-header">
        <div className="landing-wrap landing-header__row">
          <Link to="/" aria-label="herda Startseite" style={{ textDecoration: 'none' }}>
            <Wordmark size={30} />
          </Link>
          <nav aria-label="Seitennavigation" className="landing-header__nav">
            <span className="landing-header__links">
              <Button variant="ghost" onClick={() => scrollToId('funktionen')}>Funktionen</Button>
              <Button variant="ghost" onClick={() => scrollToId('so-gehts')}>So läuft's</Button>
            </span>
            <LinkButton to="/anmelden" variant="primary">Anmelden</LinkButton>
          </nav>
        </div>
      </header>

      <main>
        <section className="landing-wrap landing-hero">
          <div className="landing-hero__text">
            <Eyebrow>Die App für euren Gruppenurlaub</Eyebrow>
            <h1 className="landing-h1">Gruppenreisen ohne Chaos oder so.</h1>
            <p className="landing-lead">
              herda ist die App für Reisen mit 12 bis 25 Leuten. Wer fährt mit wem, wer kocht wann, was fehlt noch im Einkaufswagen und
              wie war nochmal der Türcode? Vor, während und nach dem Urlaub steht alles an einem Ort.
            </p>
          </div>
          <div id="demo" className="demo-wrap">
            <Demo screen={screen} onScreen={setScreen} />
            <p className="demo-caption">Klickbare Demo · erfundene Namen und Daten</p>
          </div>
        </section>

        <section id="funktionen" className="landing-wrap landing-section">
          <Eyebrow>Was drin ist</Eyebrow>
          <h2 className="landing-h2">Alles, was eine Gruppenreise braucht.</h2>
          <p className="landing-intro">Jeder Bereich lässt sich pro Reise an- und abschalten. Was ihr nicht braucht, sieht die Herde auch nicht.</p>
          <div className="landing-features">
            {FEATURES.map((f) => (
              <div key={f.title} className={'feature' + (f.wide ? ' feature--wide' : '')}>
                <Slip size="lg" tape={f.tape} style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                  <div className={'feature__art' + (f.Art === IllCrew ? ' feature__art--meadow' : '')} style={{ background: f.tint }}>
                    {f.Art === IllCrew && <div className="feature__grass" />}
                    <f.Art />
                  </div>
                  <Eyebrow>{f.eyebrow}</Eyebrow>
                  <h3 className="feature__title">{f.title}</h3>
                  <p className="feature__text">{f.text}</p>
                  <div className="feature__chips">
                    {f.chips.map((c) => <Chip key={c} tone="quiet">{c}</Chip>)}
                  </div>
                  <div style={{ marginTop: 'auto' }}>
                    <Button variant="ghost" size="sm" onClick={() => showInDemo(f.demo)}>Im Demo ansehen →</Button>
                  </div>
                </Slip>
              </div>
            ))}
          </div>
        </section>

        <section id="so-gehts" className="landing-wrap landing-section">
          <Eyebrow>So läuft's</Eyebrow>
          <h2 className="landing-h2">In drei Schritten startklar.</h2>
          <div className="landing-steps">
            {STEPS.map((s, i) => (
              <div key={s.title} className="landing-step">
                <Stamp value={i + 1} label="Schritt" />
                <div>
                  <h3 className="feature__title" style={{ marginTop: 0 }}>{s.title}</h3>
                  <p className="feature__text" style={{ margin: 0 }}>{s.text}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="landing-wrap" style={{ paddingBottom: 72 }}>
          <Slip size="lg" callout style={{ padding: '28px 28px', boxShadow: 'var(--shadow-m)' }}>
            <div className="landing-cta">
              <div style={{ flex: '1 1 360px', minWidth: 0 }}>
                <h2 className="landing-h2" style={{ fontSize: 32, margin: 0 }}>Bereit für die nächste Reise?</h2>
                <p className="feature__text" style={{ margin: '10px 0 0', font: 'var(--type-body)' }}>
                  herda läuft im Browser und lässt sich wie eine App auf den Homescreen legen. Kein App Store, kein Download.
                </p>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                <LinkButton to="/anmelden" variant="primary">Anmelden</LinkButton>
                <LinkButton to="/anmelden?neu">Konto erstellen</LinkButton>
              </div>
            </div>
          </Slip>
        </section>
      </main>

      <footer className="landing-wrap landing-footer">
        <Wordmark />
        <span>Gruppenreisen ohne Chaos oder so · Für private Reisegruppen</span>
      </footer>
    </div>
  )
}
