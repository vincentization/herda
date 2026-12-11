// "Add herda to your home screen" card, shown on the welcome screen.
// Each step comes with a small drawing of the phone screen, the spot to tap ringed in terracotta.
// Hidden when herda already runs as an installed app, and on desktops without an install prompt.
import { useId, type CSSProperties, type ReactNode } from 'react'
import { isInstalled, platform, useInstallPrompt } from '../lib/install'
import { Button, Slip } from './ui'

export function InstallHint() {
  const install = useInstallPrompt()
  if (isInstalled()) return null
  const device = platform()
  if (device === 'other' && !install) return null

  const steps = device === 'ios' ? IOS_STEPS : ANDROID_STEPS
  return (
    <Slip callout>
      <div className="hd-eyebrow" style={{ color: 'var(--terracotta-deep)' }}>herda als App</div>
      <div style={{ font: 'var(--type-body-s)', marginTop: 6, textWrap: 'pretty' }}>
        Leg herda auf deinen Home-Bildschirm. So öffnet es sich wie eine App{device === 'ios' ? ' und du bekommst Benachrichtigungen' : ''}.
      </div>
      {install ? (
        <Button size="sm" style={{ marginTop: 10 }} onClick={() => void install()}>
          App installieren
        </Button>
      ) : (
        <ol style={{ listStyle: 'none', margin: '12px 0 0', padding: 0, display: 'flex', flexDirection: 'column', gap: 14 }}>
          {steps.map((s, i) => (
            <li key={i} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'baseline', font: 'var(--type-body-s)', textWrap: 'pretty' }}>
                <span style={{ font: '600 12px var(--font-ui)', color: 'var(--terracotta-deep)', flexShrink: 0 }}>{i + 1}.</span>
                <span>{s.text}</span>
              </div>
              {s.art}
            </li>
          ))}
        </ol>
      )}
    </Slip>
  )
}

// ——— Drawings ———————————————————————————————————————————————————————————————
// All share one 280×96 "screen" so they line up; colours come from the design tokens.

const W = 280
const H = 96
const ink: CSSProperties = { fill: 'var(--ink)' }
const muted: CSSProperties = { fill: 'var(--ink-3)' }
const line: CSSProperties = { stroke: 'var(--ink)', strokeWidth: 1.6, fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' }
const label = (weight = 400): CSSProperties => ({ font: `${weight} 11px var(--font-ui)`, fill: 'var(--ink)' })
const accent = (weight = 600): CSSProperties => ({ font: `${weight} 11px var(--font-ui)`, fill: 'var(--terracotta-deep)' })

function Screen({ title, children }: { title: string; children: ReactNode }) {
  const clip = useId()
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title} style={{ width: '100%', height: 'auto', display: 'block' }}>
      <defs>
        <clipPath id={clip}>
          <rect x={1} y={1} width={W - 2} height={H - 2} rx={12} />
        </clipPath>
      </defs>
      <rect x={1} y={1} width={W - 2} height={H - 2} rx={12} style={{ fill: 'var(--paper-raised)' }} />
      <g clipPath={`url(#${clip})`}>{children}</g>
      <rect x={1} y={1} width={W - 2} height={H - 2} rx={12} style={{ fill: 'none', stroke: 'var(--ink)', strokeWidth: 1.5 }} />
    </svg>
  )
}

/** The ring around the thing to tap. */
function Tap({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  return <rect x={x} y={y} width={w} height={h} rx={h / 2} style={{ fill: 'var(--terracotta-tint)', fillOpacity: 0.55, stroke: 'var(--terracotta)', strokeWidth: 2.2 }} />
}

/** A few grey bars standing in for the herda page behind the browser chrome. */
function PageBehind({ y }: { y: number }) {
  return (
    <g>
      <text x={16} y={y + 18} style={{ font: '400 18px var(--font-display)', fill: 'var(--terracotta-ink)' }}>herda</text>
      <rect x={16} y={y + 28} width={150} height={6} rx={3} style={muted} opacity={0.35} />
      <rect x={16} y={y + 40} width={110} height={6} rx={3} style={muted} opacity={0.35} />
    </g>
  )
}

function HerdaIcon({ x, y, size }: { x: number; y: number; size: number }) {
  const clip = useId()
  return (
    <g>
      <clipPath id={clip}>
        <rect x={x} y={y} width={size} height={size} rx={size * 0.22} />
      </clipPath>
      <image href="/pwa-192x192.png" x={x} y={y} width={size} height={size} clipPath={`url(#${clip})`} />
      <rect x={x} y={y} width={size} height={size} rx={size * 0.22} style={{ fill: 'none', stroke: 'var(--ink-3)', strokeWidth: 0.8 }} />
    </g>
  )
}

const ShareIcon = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`} style={line}>
    <path d="M-4 -3 H-7 V8 H7 V-3 H4" />
    <path d="M0 3 V-9 M-3.5 -5.5 L0 -9 L3.5 -5.5" />
  </g>
)

const PlusSquare = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`} style={line}>
    <rect x={-7} y={-7} width={14} height={14} rx={3} />
    <path d="M0 -3.5 V3.5 M-3.5 0 H3.5" />
  </g>
)

const IOS_STEPS: Array<{ text: ReactNode; art: ReactNode }> = [
  {
    text: (
      <>Tippe in Safari unten auf <strong>Teilen</strong>. Siehst du es nicht, tippe zuerst auf <strong>•••</strong>.</>
    ),
    art: (
      <Screen title="Safari-Leiste mit Teilen-Knopf">
        <PageBehind y={4} />
        <rect x={0} y={60} width={W} height={36} style={{ fill: 'var(--paper-sunk)' }} />
        <g style={line}>
          <path d="M34 72 L28 78 L34 84" />
          <path d="M80 72 L86 78 L80 84" />
          <path d="M196 72 Q203 70 208 73 Q213 70 220 72 V85 Q213 83 208 86 Q203 83 196 85 Z" />
          <rect x={243} y={71} width={12} height={12} rx={2} />
          <path d="M247 71 V68 H259 V80 H255" />
        </g>
        <Tap x={124} y={63} w={32} h={30} />
        <ShareIcon x={140} y={79} />
      </Screen>
    ),
  },
  {
    text: (
      <>Scrolle etwas nach unten und wähle <strong>Zum Home-Bildschirm</strong>.</>
    ),
    art: (
      <Screen title="Teilen-Menü mit Zum Home-Bildschirm">
        <rect x={0} y={0} width={W} height={H} style={{ fill: 'var(--paper-sunk)' }} />
        <rect x={10} y={8} width={W - 20} height={H} rx={10} style={{ fill: 'var(--paper-raised)' }} />
        <text x={24} y={26} style={label()}>Kopieren</text>
        <g transform="translate(252 22)" style={line}>
          <rect x={-5} y={-6} width={9} height={11} rx={2} />
          <path d="M-2 -9 H6 V3" />
        </g>
        <path d={`M24 35 H${W - 24}`} style={{ stroke: 'var(--ink-3)', strokeWidth: 0.6, opacity: 0.5 }} />
        <Tap x={14} y={39} w={W - 28} h={26} />
        <text x={24} y={56} style={accent()}>Zum Home-Bildschirm</text>
        <PlusSquare x={252} y={52} />
        <text x={24} y={84} style={label()}>Lesezeichen hinzufügen</text>
      </Screen>
    ),
  },
  {
    text: (
      <>Tippe oben rechts auf <strong>Hinzufügen</strong>. Fertig!</>
    ),
    art: (
      <Screen title="Dialog Zum Home-Bildschirm mit Hinzufügen">
        <text x={16} y={22} style={{ ...label(), fill: 'var(--ink-2)' }}>Abbrechen</text>
        <Tap x={202} y={8} w={70} h={22} />
        <text x={237} y={23} textAnchor="middle" style={accent()}>Hinzufügen</text>
        <rect x={12} y={40} width={W - 24} height={46} rx={8} style={{ fill: 'var(--paper-sunk)' }} />
        <HerdaIcon x={22} y={47} size={32} />
        <text x={66} y={67} style={label(600)}>herda</text>
      </Screen>
    ),
  },
]

const ANDROID_STEPS: Array<{ text: ReactNode; art: ReactNode }> = [
  {
    text: (
      <>Tippe im Browser oben rechts auf <strong>⋮</strong>.</>
    ),
    art: (
      <Screen title="Browser-Leiste mit Menü-Knopf">
        <rect x={0} y={0} width={W} height={34} style={{ fill: 'var(--paper-sunk)' }} />
        <rect x={12} y={7} width={220} height={20} rx={10} style={{ fill: 'var(--paper-raised)', stroke: 'var(--ink-3)', strokeWidth: 0.8 }} />
        <text x={26} y={21} style={{ ...label(), fill: 'var(--ink-2)' }}>herda.vincents.space</text>
        <Tap x={243} y={3} w={28} h={28} />
        <g style={ink}>
          <circle cx={257} cy={11} r={1.8} />
          <circle cx={257} cy={17} r={1.8} />
          <circle cx={257} cy={23} r={1.8} />
        </g>
        <PageBehind y={38} />
      </Screen>
    ),
  },
  {
    text: (
      <>Wähle <strong>App installieren</strong> oder <strong>Zum Startbildschirm hinzufügen</strong>.</>
    ),
    art: (
      <Screen title="Browser-Menü mit App installieren">
        <PageBehind y={4} />
        <rect x={96} y={4} width={178} height={H} rx={8} style={{ fill: 'var(--paper-raised)', stroke: 'var(--ink-3)', strokeWidth: 0.8 }} />
        <text x={110} y={26} style={label()}>Neuer Tab</text>
        <text x={110} y={50} style={label()}>Verlauf</text>
        <Tap x={100} y={60} w={170} h={24} />
        <text x={110} y={76} style={accent()}>App installieren</text>
        <PlusSquare x={252} y={72} />
      </Screen>
    ),
  },
  {
    text: (
      <>Bestätige mit <strong>Installieren</strong>. Fertig!</>
    ),
    art: (
      <Screen title="Dialog App installieren">
        <rect x={0} y={0} width={W} height={H} style={{ fill: 'var(--paper-sunk)' }} />
        <rect x={20} y={8} width={W - 40} height={80} rx={12} style={{ fill: 'var(--paper-raised)' }} />
        <HerdaIcon x={34} y={20} size={28} />
        <text x={72} y={32} style={label(600)}>App installieren?</text>
        <text x={72} y={46} style={{ ...label(), fill: 'var(--ink-2)' }}>herda</text>
        <text x={150} y={76} textAnchor="middle" style={{ ...label(), fill: 'var(--ink-2)' }}>Abbrechen</text>
        <Tap x={186} y={62} w={74} h={22} />
        <text x={223} y={77} textAnchor="middle" style={accent()}>Installieren</text>
      </Screen>
    ),
  },
]
