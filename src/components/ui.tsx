// Herda design-system components (React ports of _ds/herda-design-system + patterns used in "Herda App v4 DE").
// Every component maps onto the hd-* classes in src/styles/components.css.
import type { CSSProperties, ReactNode } from 'react'

export type Color = 'terracotta' | 'sage' | 'mustard' | 'lake' | 'plum' | 'khaki'
export type Companion = 'kind' | 'hund'
export type DogLook = 'schlapp' | 'spitz' | 'knick' | 'wuschel' | 'mops'
export type Person = { id: string; name: string; initials: string; color: Color; companion?: Companion | null; dogLook?: DogLook | null }

const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(' ')

/* ---------- Text ---------- */

export function Eyebrow({ children, alert, style }: { children: ReactNode; alert?: boolean; style?: CSSProperties }) {
  return (
    <div className="hd-eyebrow" style={{ ...(alert ? { color: 'var(--terracotta-deep)' } : null), ...style }}>
      {children}
    </div>
  )
}

export function Wordmark({ size }: { size?: number }) {
  return (
    <span className="hd-wordmark" style={size ? { fontSize: size, lineHeight: 1 } : undefined}>
      herda
    </span>
  )
}

/* ---------- Buttons & chips ---------- */

type ButtonProps = {
  variant?: 'secondary' | 'primary' | 'ghost'
  size?: 'md' | 'sm'
  disabled?: boolean
  type?: 'button' | 'submit'
  onClick?: () => void
  style?: CSSProperties
  children?: ReactNode
}
export function Button({ variant = 'secondary', size = 'md', disabled, type = 'button', onClick, style, children }: ButtonProps) {
  return (
    <button
      type={type}
      className={cx('hd-btn', variant !== 'secondary' && 'hd-btn--' + variant, size === 'sm' && 'hd-btn--sm')}
      disabled={disabled}
      onClick={onClick}
      style={style}
    >
      {children}
    </button>
  )
}

/** Link styled as a button (e.g. external Splid / Maps links). */
export function ButtonLink({ href, variant = 'secondary', size = 'md', children, style }: { href: string; variant?: 'secondary' | 'primary' | 'ghost'; size?: 'md' | 'sm'; children: ReactNode; style?: CSSProperties }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className={cx('hd-btn', variant !== 'secondary' && 'hd-btn--' + variant, size === 'sm' && 'hd-btn--sm')}
      style={{ textDecoration: 'none', color: variant === 'primary' ? 'var(--text-on-accent)' : 'var(--ink)', ...style }}
    >
      {children}
    </a>
  )
}

export type ChipTone = 'default' | 'accent' | 'tint' | 'quiet'
export function Chip({ tone = 'default', onClick, style, children }: { tone?: ChipTone; onClick?: () => void; style?: CSSProperties; children: ReactNode }) {
  const className = cx('hd-chip', tone !== 'default' && 'hd-chip--' + tone)
  if (onClick) {
    return (
      <button type="button" className={className} onClick={onClick} style={{ cursor: 'pointer', ...style }}>
        {children}
      </button>
    )
  }
  return (
    <span className={className} style={style}>
      {children}
    </span>
  )
}

/** Horizontal, scrollable row of chips (sub-tabs, day picker, filters). */
export function ChipRow({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <div className="hide-scrollbar" style={{ display: 'flex', gap: 6, overflowX: 'auto', ...style }}>
      {children}
    </div>
  )
}

/** Segmented control: one choice out of a few, all visible. */
export function Segmented<T>({ options, value, onChange, label }: {
  options: Array<{ value: T; label: string }>
  value: T
  onChange: (value: T) => void
  label?: string
}) {
  return (
    <div className="hd-seg" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.label} type="button" role="radio" aria-checked={o.value === value} className="hd-seg__opt" onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

/* ---------- Slip (card) ---------- */

type SlipProps = {
  size?: 'md' | 'lg'
  callout?: boolean
  tape?: 'mustard' | 'sage' | 'terracotta' | 'lake'
  onClick?: () => void
  style?: CSSProperties
  children?: ReactNode
}
/** The paper slip — Herda's card. With onClick it renders as a tappable button. */
export function Slip({ size = 'md', callout, tape, onClick, style, children }: SlipProps) {
  const className = cx('hd-slip', size === 'lg' && 'hd-slip--l', callout && 'hd-slip--callout', onClick && 'slip-button')
  const tapeEl = tape ? <span className={cx('hd-tape', tape !== 'mustard' && 'hd-tape--' + tape)} /> : null
  // Callouts are flat in the design.
  const s: CSSProperties = { ...(callout ? { boxShadow: 'none', padding: '12px 14px' } : null), ...style }
  if (onClick) {
    return (
      <button type="button" className={className} onClick={onClick} style={s}>
        {tapeEl}
        {children}
      </button>
    )
  }
  return (
    <div className={className} style={s}>
      {tapeEl}
      {children}
    </div>
  )
}

export function SlipHead({ title, meta, alert }: { title: ReactNode; meta?: ReactNode; alert?: boolean }) {
  return (
    <div className="hd-slip__head">
      <span className="hd-slip__title">{title}</span>
      {meta !== undefined && meta !== null && <span className={cx('hd-slip__meta', alert && 'hd-slip__meta--alert')}>{meta}</span>}
    </div>
  )
}

/** "Label ......... value" row used in Unterkunft / Profil details. */
export function InfoRow({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
      <span style={{ color: 'var(--ink-3)' }}>{label}</span>
      <span style={{ fontWeight: 500, textAlign: 'right' }}>{children}</span>
    </div>
  )
}

/** Big number tile (Einkauf 37/52, Profil stats). */
export function StatTile({ value, label, center, style }: { value: ReactNode; label: ReactNode; center?: boolean; style?: CSSProperties }) {
  return (
    <div className="hd-slip" style={{ padding: 12, textAlign: center ? 'center' : undefined, ...style }}>
      <div style={{ font: '400 26px/1.1 var(--font-display)' }}>{value}</div>
      <div style={{ font: 'var(--type-caption)', color: 'var(--ink-2)', marginTop: 2 }}>{label}</div>
    </div>
  )
}

/* ---------- People ---------- */

type AvatarPerson = Pick<Person, 'initials' | 'color'> & { companion?: Companion | null; dogLook?: DogLook | null }

/** The five dog heads to pick from in die Herde (stroke icons, 24×24, same face on each). */
const DOG_HEADS: Record<DogLook, ReactNode> = {
  // Schlappohren
  schlapp: (
    <>
      <path d="M7 11.2c0-3.4 2.2-5.7 5-5.7s5 2.3 5 5.7v2.2c0 3.2-2.2 5.6-5 5.6s-5-2.4-5-5.6Z" />
      <path d="M8.6 6.1C6.3 5.4 4.1 7 3.9 9.8c-.2 2.6.6 5 2 5.6 1 .4 1.7-.6 1.7-1.6V9.6c0-1.4.4-2.6 1-3.5Z" fill="currentColor" stroke="none" />
      <path d="M15.4 6.1c2.3-.7 4.5.9 4.7 3.7.2 2.6-.6 5-2 5.6-1 .4-1.7-.6-1.7-1.6V9.6c0-1.4-.4-2.6-1-3.5Z" fill="currentColor" stroke="none" />
      <circle cx="10.1" cy="11.6" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="13.9" cy="11.6" r="1.2" fill="currentColor" stroke="none" />
      <ellipse cx="12" cy="14.5" rx="1.45" ry="1" fill="currentColor" stroke="none" />
      <path d="M12 15.4v.7M10.8 16.4c.45.45.9.45 1.2 0 .3.45.75.45 1.2 0" strokeWidth="1.2" />
    </>
  ),
  // Spitzohren (Husky, Schäferhund)
  spitz: (
    <>
      <path d="M6.6 12.4c0-3.3 2.4-5.6 5.4-5.6s5.4 2.3 5.4 5.6v.9c0 3.3-2.4 5.7-5.4 5.7s-5.4-2.4-5.4-5.7Z" />
      <path d="M7.2 8.9 6.3 3.6c-.1-.6.5-1 1-.7l3.4 2.6" fill="currentColor" stroke="currentColor" strokeWidth="1.2" />
      <path d="M16.8 8.9l.9-5.3c.1-.6-.5-1-1-.7l-3.4 2.6" fill="currentColor" stroke="currentColor" strokeWidth="1.2" />
      <circle cx="10" cy="12.4" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="14" cy="12.4" r="1.2" fill="currentColor" stroke="none" />
      <ellipse cx="12" cy="15.1" rx="1.45" ry="1" fill="currentColor" stroke="none" />
      <path d="M12 16v.7M10.8 17c.45.45.9.45 1.2 0 .3.45.75.45 1.2 0" strokeWidth="1.2" />
    </>
  ),
  // Knickohren (Terrier)
  knick: (
    <>
      <path d="M7.2 12c0-3.3 2.1-5.6 4.8-5.6s4.8 2.3 4.8 5.6v1.3c0 3.2-2.1 5.7-4.8 5.7s-4.8-2.5-4.8-5.7Z" />
      <path d="M4.6 7.4c1.4-2.2 4-3 6.3-2L6.9 10.9c-.4.6-1.3.5-1.6-.2Z" fill="currentColor" stroke="currentColor" strokeWidth="1.2" />
      <path d="M19.4 7.4c-1.4-2.2-4-3-6.3-2l4 5.5c.4.6 1.3.5 1.6-.2Z" fill="currentColor" stroke="currentColor" strokeWidth="1.2" />
      <circle cx="10.1" cy="12.3" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="13.9" cy="12.3" r="1.2" fill="currentColor" stroke="none" />
      <ellipse cx="12" cy="15" rx="1.45" ry="1" fill="currentColor" stroke="none" />
      <path d="M12 15.9v.7M10.8 16.9c.45.45.9.45 1.2 0 .3.45.75.45 1.2 0" strokeWidth="1.2" />
    </>
  ),
  // Wuschel (Pudel): topknot and curly ears
  wuschel: (
    <>
      <path d="M7.6 11.8c0-2.9 2-4.8 4.4-4.8s4.4 1.9 4.4 4.8v1.8c0 3-2 5.4-4.4 5.4s-4.4-2.4-4.4-5.4Z" />
      <path d="M8.6 7.2c-.8-1.6.3-3.2 1.8-3 .5-1.3 2.7-1.3 3.2 0 1.5-.2 2.6 1.4 1.8 3-1.1-.9-2.2-1.2-3.4-1.2s-2.3.3-3.4 1.2Z" fill="currentColor" stroke="none" />
      <circle cx="5.6" cy="9.6" r="1.7" fill="currentColor" stroke="none" />
      <circle cx="5" cy="12.4" r="1.7" fill="currentColor" stroke="none" />
      <circle cx="5.8" cy="15" r="1.6" fill="currentColor" stroke="none" />
      <circle cx="18.4" cy="9.6" r="1.7" fill="currentColor" stroke="none" />
      <circle cx="19" cy="12.4" r="1.7" fill="currentColor" stroke="none" />
      <circle cx="18.2" cy="15" r="1.6" fill="currentColor" stroke="none" />
      <circle cx="10.2" cy="11.9" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="13.8" cy="11.9" r="1.2" fill="currentColor" stroke="none" />
      <ellipse cx="12" cy="14.7" rx="1.45" ry="1" fill="currentColor" stroke="none" />
      <path d="M12 15.6v.7M10.8 16.599999999999998c.45.45.9.45 1.2 0 .3.45.75.45 1.2 0" strokeWidth="1.2" />
    </>
  ),
  // Mops: wide head, small folded ears, wrinkles
  mops: (
    <>
      <path d="M5.4 12.6c0-3.8 2.9-6.5 6.6-6.5s6.6 2.7 6.6 6.5c0 3.9-2.9 6.4-6.6 6.4s-6.6-2.5-6.6-6.4Z" />
      <path d="M7.2 7.4 4.6 7.2c-.6 0-.9.6-.6 1.1L5.6 10.4" fill="currentColor" stroke="currentColor" strokeWidth="1.2" />
      <path d="M16.8 7.4l2.6-.2c.6 0 .9.6.6 1.1l-1.6 2.1" fill="currentColor" stroke="currentColor" strokeWidth="1.2" />
      <path d="M10.2 8.7c1.1-.6 2.5-.6 3.6 0M10.8 10c.8-.3 1.6-.3 2.4 0" strokeWidth="1.1" />
      <circle cx="9.3" cy="12.2" r="1.35" fill="currentColor" stroke="none" />
      <circle cx="14.7" cy="12.2" r="1.35" fill="currentColor" stroke="none" />
      <ellipse cx="12" cy="14.3" rx="1.7" ry="1.1" fill="currentColor" stroke="none" />
      <path d="M12 15.3v.6M9.6 15.9c.8.9 1.7.9 2.4 0 .7.9 1.6.9 2.4 0" strokeWidth="1.2" />
    </>
  ),
}

/** Kinder and Hunde: a small face instead of initials (stroke icons, 24×24). */
export function CompanionIcon({ companion, dogLook, size = 16 }: { companion: Companion; dogLook?: DogLook | null; size?: number | string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {companion === 'hund' ? (
        DOG_HEADS[dogLook ?? 'schlapp']
      ) : (
        <>
          {/* child: round face with a fringe of hair, eyes and a smile */}
          <circle cx="12" cy="13" r="7" />
          <path d="M5.2 11.6C5.8 8 8.6 6 12 6s6.2 2 6.8 5.6c-2.5.2-4.9-.7-6.3-2.4-1.3 1.8-4.2 2.6-7.3 2.4Z" fill="currentColor" stroke="none" />
          <circle cx="9.5" cy="13.6" r="1" fill="currentColor" stroke="none" />
          <circle cx="14.5" cy="13.6" r="1" fill="currentColor" stroke="none" />
          <path d="M10.2 16.2c1 .8 2.6.8 3.6 0" strokeWidth="1.5" />
        </>
      )}
    </svg>
  )
}

const COMPANION_NAME: Record<Companion, string> = { kind: 'Kind', hund: 'Hund' }

export function Avatar({ person, size = 'md', style }: { person: AvatarPerson; size?: 'sm' | 'md' | 'lg'; style?: CSSProperties }) {
  const companion = person.companion
  return (
    <span
      className={cx('hd-avatar', 'hd-avatar--' + person.color, size === 'sm' && 'hd-avatar--s', size === 'lg' && 'hd-avatar--l', companion && 'hd-avatar--companion')}
      style={style}
      title={companion ? COMPANION_NAME[companion] : undefined}
    >
      {companion ? <CompanionIcon companion={companion} dogLook={person.dogLook} size="59%" /> : person.initials}
    </span>
  )
}

export function AvatarStack({ people, size = 'sm' }: { people: Array<AvatarPerson & { id?: string }>; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <span className="hd-avatar-stack">
      {people.map((p, i) => (
        <Avatar key={p.id ?? i} person={p} size={size} />
      ))}
    </span>
  )
}

const INK_TEXT: Record<string, boolean> = { sage: true, mustard: true }

/** Car seats / beds as circles — filled with the person's colour, empty = paper. */
export function SeatRow({ seats, size = 'md', onSeatClick }: { seats: Array<AvatarPerson | null>; size?: 'md' | 'lg'; onSeatClick?: (index: number) => void }) {
  return (
    <span className="hd-seats" style={{ gap: size === 'lg' ? 6 : 4 }}>
      {seats.map((s, i) => {
        // Kinder & Hunde: tinted like their avatar, with the little face on big seats.
        const style: CSSProperties = s?.companion
          ? { background: `color-mix(in srgb, var(--${s.color}) 20%, var(--paper-raised))`, borderColor: `var(--${s.color})`, color: 'var(--ink)' }
          : s
            ? { background: `var(--${s.color})`, color: INK_TEXT[s.color] ? 'var(--ink)' : 'var(--paper-raised)' }
            : { background: 'var(--paper-raised)', color: 'var(--ink)' }
        const className = cx('hd-seat', size === 'lg' && 'hd-seat--l')
        const label = size === 'lg' && s ? (s.companion ? <CompanionIcon companion={s.companion} dogLook={s.dogLook} size={15} /> : s.initials) : ''
        if (onSeatClick && !s) {
          return (
            <button key={i} type="button" className={className} style={{ ...style, cursor: 'pointer', padding: 0 }} onClick={() => onSeatClick(i)} aria-label="Platz nehmen" />
          )
        }
        return (
          <span key={i} className={className} style={style}>
            {label}
          </span>
        )
      })}
    </span>
  )
}

/* ---------- Stamp, progress ---------- */

export function Stamp({ value, label, size = 'md', style }: { value: ReactNode; label?: string; size?: 'md' | 'lg'; style?: CSSProperties }) {
  return (
    <div className={cx('hd-stamp', size === 'lg' && 'hd-stamp--l')} style={style}>
      <div className="hd-stamp__face">
        <span className="hd-stamp__num">{value}</span>
        {label && <span className="hd-stamp__label">{label}</span>}
      </div>
    </div>
  )
}

export function ProgressBar({ value, style }: { value: number; style?: CSSProperties }) {
  const pct = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0)) * 100
  return (
    <div className="hd-progress" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} style={style}>
      <span style={{ width: pct + '%' }} />
    </div>
  )
}

/* ---------- Form ---------- */

export function Checkbox({ label, who, whoColor, checked, onChange, disabled, plain }: {
  label: ReactNode
  who?: ReactNode
  whoColor?: string
  checked: boolean
  onChange?: (checked: boolean) => void
  disabled?: boolean
  /** No strike-through when checked (Admin → Module). */
  plain?: boolean
}) {
  return (
    <label className="hd-check">
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange?.(e.target.checked)} />
      <span style={plain ? { textDecoration: 'none', color: 'var(--ink)' } : undefined}>{label}</span>
      {who !== undefined && who !== null && (
        <span className="hd-check__who" style={whoColor ? { color: whoColor } : undefined}>
          {who}
        </span>
      )}
    </label>
  )
}

type InputProps = {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  type?: string
  readOnly?: boolean
  autoComplete?: string
  style?: CSSProperties
}
export function Input({ value, onChange, placeholder, type = 'text', readOnly, autoComplete, style }: InputProps) {
  return (
    <input
      className="hd-input"
      type={type}
      value={value}
      readOnly={readOnly}
      autoComplete={autoComplete}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      style={{ minWidth: 0, ...style }}
    />
  )
}

/** Number field: − [ 4 ] +. Typing still works; the buttons step and clamp to min/max.
 *  Value stays a string so callers keep their form state as before. */
export function NumberInput({ value, onChange, min = 0, max, step = 1, readOnly, label }: {
  value: string
  onChange: (value: string) => void
  min?: number
  max?: number
  step?: number
  readOnly?: boolean
  /** Accessible name for the buttons, e.g. "Sitze". */
  label?: string
}) {
  const n = Number(value)
  const current = value.trim() === '' || !Number.isFinite(n) ? min : n
  const clamp = (x: number) => Math.min(max ?? Infinity, Math.max(min, x))
  const set = (x: number) => onChange(String(clamp(x)))
  return (
    <span className="hd-stepper">
      <button type="button" aria-label={label ? `${label} verringern` : 'Weniger'} disabled={readOnly || current <= min} onClick={() => set(current - step)}>
        −
      </button>
      <input
        className="hd-stepper__input"
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        aria-label={label}
        value={value}
        readOnly={readOnly}
        onChange={(e) => onChange(e.target.value.replace(/[^0-9]/g, ''))}
        onBlur={() => set(current)}
      />
      <button type="button" aria-label={label ? `${label} erhöhen` : 'Mehr'} disabled={readOnly || (max !== undefined && current >= max)} onClick={() => set(current + step)}>
        +
      </button>
    </span>
  )
}

/** Labelled number stepper. A div, not a <label>: tapping the label must not press "−". */
export function NumberField({ label, ...props }: Parameters<typeof NumberInput>[0] & { label: string }) {
  return (
    <div role="group" aria-label={label} style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
      <span style={{ font: '600 12px var(--font-ui)', color: 'var(--ink-2)' }}>{label}</span>
      <NumberInput label={label} {...props} />
    </div>
  )
}

/** Labelled field as in the login screen ("E-Mail"). */
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
      <span style={{ font: '600 12px var(--font-ui)', color: 'var(--ink-2)' }}>{label}</span>
      {children}
    </label>
  )
}

export function TextField({ label, ...props }: InputProps & { label: string }) {
  return (
    <Field label={label}>
      <Input {...props} style={{ width: '100%', ...props.style }} />
    </Field>
  )
}

/* ---------- Layout helpers ---------- */

/** Vertical stack of slips with the design's 16px gutter and 14px gap. */
export function Stack({ children, gap = 14, style }: { children: ReactNode; gap?: number; style?: CSSProperties }) {
  return <div style={{ padding: '16px 16px 0', display: 'flex', flexDirection: 'column', gap, ...style }}>{children}</div>
}

export function Grid2({ children, gap = 14 }: { children: ReactNode; gap?: number }) {
  return <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap }}>{children}</div>
}

export function ButtonRow({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', ...style }}>{children}</div>
}

export function Placeholder({ children, style }: { children?: ReactNode; style?: CSSProperties }) {
  return (
    <div className="hd-placeholder" style={style}>
      {children}
    </div>
  )
}

/** Bottom sheet ("Reise wechseln"). */
export function Sheet({ title, onClose, children }: { title: ReactNode; onClose: () => void; children: ReactNode }) {
  return (
    <>
      <div className="sheet-backdrop" onClick={onClose} />
      <div className="sheet hide-scrollbar" role="dialog" aria-modal="true">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 4px' }}>
          <span style={{ font: 'var(--type-display-m)' }}>{title}</span>
          <Button size="sm" onClick={onClose}>
            Schliessen
          </Button>
        </div>
        {children}
      </div>
    </>
  )
}

export function Loading() {
  return <div style={{ padding: '36px 20px', font: 'var(--type-body-s)', color: 'var(--ink-3)' }}>Lädt …</div>
}

export function ErrorText({ children }: { children: ReactNode }) {
  return children ? <div className="error-text">{children}</div> : null
}

/** Pencil icon button ("Bearbeiten"), top right of a card: Küchendienst meals, Fahrzeuge. */
export function EditButton({ onClick, label = 'Bearbeiten', glass }: { onClick: () => void; label?: string; /** Round glass button for the spoke nav bar. */ glass?: boolean }) {
  return (
    <button type="button" className={glass ? 'glass-btn' : 'hd-btn hd-btn--ghost hd-btn--sm'} onClick={onClick} aria-label={label} title={label} style={glass ? undefined : { padding: 6, flex: 'none' }}>
      <svg width={glass ? 18 : 16} height={glass ? 18 : 16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M17 3a2.85 2.85 0 0 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
        <path d="m15 5 4 4" />
      </svg>
    </button>
  )
}
