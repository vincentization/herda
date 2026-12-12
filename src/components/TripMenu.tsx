// "⋯" in the Übersicht's top bar (design: "Herda Hauptmenü 5a" → D · Mehr-Menü):
// Reise wechseln, Neue Reise starten and, for the Orga, Reise verwalten.
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { TripSwitcher } from './TripSwitcher'

const itemStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  width: '100%',
  minHeight: 48,
  padding: '0 16px',
  boxSizing: 'border-box',
  background: 'none',
  border: 'none',
  color: 'var(--ink)',
  font: '500 14px var(--font-ui)',
  textAlign: 'left',
  cursor: 'pointer',
} as const

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: 'none' }}>
      {children}
    </svg>
  )
}

export function TripMenu({ activeId, isOrga }: { activeId: string; isOrga: boolean }) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [switcher, setSwitcher] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  // Focus the first entry when the menu opens, as native menus do.
  useEffect(() => {
    if (open) menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus()
  }, [open])

  function close() {
    setOpen(false)
    buttonRef.current?.focus()
  }

  function pick(action: () => void) {
    setOpen(false)
    action()
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const items = [...(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])]
    const i = items.indexOf(document.activeElement as HTMLButtonElement)
    if (e.key === 'Escape') {
      e.preventDefault()
      close()
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      items[(i + 1) % items.length]?.focus()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      items[(i - 1 + items.length) % items.length]?.focus()
    } else if (e.key === 'Tab') {
      setOpen(false)
    }
  }

  const entries: Array<{ key: string; label: string; icon: ReactNode; run: () => void }> = [
    {
      key: 'switch',
      label: 'Reise wechseln',
      icon: (
        <>
          <path d="m7 15 5 5 5-5" />
          <path d="m7 9 5-5 5 5" />
        </>
      ),
      run: () => setSwitcher(true),
    },
    {
      key: 'new',
      label: 'Neue Reise starten',
      icon: (
        <>
          <path d="M5 12h14" />
          <path d="M12 5v14" />
        </>
      ),
      run: () => navigate('/admin/neu'),
    },
  ]
  if (isOrga) {
    entries.push({
      key: 'admin',
      label: 'Reise verwalten',
      icon: (
        <>
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </>
      ),
      run: () => navigate('/admin'),
    })
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="hd-btn hd-btn--ghost"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Weitere Aktionen"
        onClick={() => setOpen((o) => !o)}
        style={{ width: 44, height: 44, padding: 0, borderRadius: '50%', justifyContent: 'center', boxShadow: 'none', flex: 'none' }}
      >
        <Icon>
          <circle cx="5" cy="12" r="1.25" />
          <circle cx="12" cy="12" r="1.25" />
          <circle cx="19" cy="12" r="1.25" />
        </Icon>
      </button>
      {open && (
        <>
          <button type="button" aria-label="Menü schliessen" tabIndex={-1} onClick={close} style={{ position: 'fixed', inset: 0, zIndex: 30, background: 'transparent', border: 'none', padding: 0, cursor: 'default' }} />
          <div
            ref={menuRef}
            role="menu"
            aria-label="Weitere Aktionen"
            onKeyDown={onKeyDown}
            style={{
              position: 'absolute',
              top: 'calc(100% + 6px)',
              right: 16,
              width: 236,
              zIndex: 31,
              background: 'var(--paper-raised)',
              border: '1.5px solid var(--ink)',
              borderRadius: 14,
              boxShadow: 'var(--shadow-s)',
              overflow: 'hidden',
            }}
          >
            {entries.map((e, i) => (
              <button
                key={e.key}
                type="button"
                role="menuitem"
                onClick={() => pick(e.run)}
                style={{ ...itemStyle, borderBottom: i < entries.length - 1 ? '1.5px solid var(--paper-sunk)' : 'none' }}
              >
                <Icon>{e.icon}</Icon>
                {e.label}
              </button>
            ))}
          </div>
        </>
      )}
      {switcher && <TripSwitcher activeId={activeId} onClose={() => setSwitcher(false)} />}
    </>
  )
}
