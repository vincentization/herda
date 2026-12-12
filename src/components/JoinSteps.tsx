// The three steps of joining via a trip link, so new people see where they are and what's left:
// E-Mail → Bestätigen (link or code from the mail) → Name (pick yourself on the Orga's list).
const STEPS = ['E-Mail', 'Bestätigen', 'Dein Name'] as const

export function JoinSteps({ current }: { current: 1 | 2 | 3 }) {
  return (
    <ol aria-label={`Schritt ${current} von ${STEPS.length}`} style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', gap: 6 }}>
      {STEPS.map((label, i) => {
        const n = i + 1
        const done = n < current
        const active = n === current
        return (
          <li key={label} aria-current={active ? 'step' : undefined} style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 5 }}>
            <span style={{ height: 4, borderRadius: 2, background: done || active ? 'var(--terracotta)' : 'var(--paper-sunk)', opacity: done ? 0.45 : 1 }} />
            <span style={{ font: '600 11px/1.2 var(--font-ui)', color: active ? 'var(--terracotta-deep)' : 'var(--ink-3)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {n}. {label}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
