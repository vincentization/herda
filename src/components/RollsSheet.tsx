// "Wie viele Brötchen morgen?" — asked the evening before; opened from "Braucht dich".
import { useState } from 'react'
import { useMutation } from 'convex/react'
import { ConvexError } from 'convex/values'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { dayShort } from '../lib/dates'
import { PushToggle } from './PushToggle'
import { Button, ButtonRow, ErrorText, Sheet } from './ui'

const MAX_ROLLS = 20

/** Faces cycle so a row of Brötchen doesn't look copy-pasted. */
const FACES = ['smile', 'wink', 'grin', 'oh'] as const

/** A small Brötchen with a face. */
export function Bun({ face = 'smile', size = 34 }: { face?: (typeof FACES)[number]; size?: number }) {
  return (
    <svg width={size} height={size * 0.8} viewBox="0 0 40 32" aria-hidden="true" style={{ flex: 'none' }}>
      {/* body */}
      <path d="M4 22c0-10 7-17 16-17s16 7 16 17c0 4-3 6-7 6H11c-4 0-7-2-7-6Z" fill="#d9a35b" stroke="var(--ink)" strokeWidth="1.6" />
      {/* crust highlight + score */}
      <path d="M9 14c2-4 6-6 11-6" fill="none" stroke="#f3d39a" strokeWidth="2" strokeLinecap="round" />
      <path d="M20 6.5c-1 3-1 5 0 7" fill="none" stroke="#a86f2c" strokeWidth="1.4" strokeLinecap="round" />
      {/* eyes */}
      {face === 'wink' ? (
        <>
          <circle cx="15" cy="19" r="1.6" fill="var(--ink)" />
          <path d="M23 19h3.4" stroke="var(--ink)" strokeWidth="1.5" strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx="15" cy="19" r="1.6" fill="var(--ink)" />
          <circle cx="25" cy="19" r="1.6" fill="var(--ink)" />
        </>
      )}
      {/* cheeks */}
      <circle cx="12" cy="22.5" r="1.6" fill="#e98c6b" opacity="0.6" />
      <circle cx="28" cy="22.5" r="1.6" fill="#e98c6b" opacity="0.6" />
      {/* mouth */}
      {face === 'oh' ? (
        <ellipse cx="20" cy="23.5" rx="1.5" ry="1.8" fill="var(--ink)" />
      ) : face === 'grin' ? (
        <path d="M16.5 22.5c1.5 2.5 5.5 2.5 7 0Z" fill="var(--ink)" stroke="var(--ink)" strokeWidth="1" strokeLinejoin="round" />
      ) : (
        <path d="M17 22.5c1.5 1.8 4.5 1.8 6 0" fill="none" stroke="var(--ink)" strokeWidth="1.5" strokeLinecap="round" />
      )}
    </svg>
  )
}

/** Big when there are few, smaller as they multiply, so they always fit the sheet. */
function bunSize(count: number): number {
  if (count <= 1) return 170
  if (count === 2) return 130
  if (count === 3) return 96
  if (count === 4) return 96
  if (count <= 6) return 84
  if (count <= 9) return 72
  if (count <= 12) return 62
  return 52
}

/** `count` Brötchen, big and alive; a wobbling sad one with "Keine" for zero. */
export function BunRow({ count }: { count: number }) {
  if (count === 0) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, opacity: 0.5 }}>
        <span className="bun-sad">
          <Bun face="oh" size={bunSize(1)} />
        </span>
        <span style={{ font: 'var(--type-body-s)' }}>Keine</span>
      </div>
    )
  }
  const size = bunSize(count)
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center', alignItems: 'flex-end' }} aria-label={`${count} Brötchen`}>
      {Array.from({ length: count }, (_, i) => (
        // Stable keys: only the newly added one runs the pop-in.
        <span key={i} className="bun-pop">
          <span className="bun-bob" style={{ animationDelay: `${(i * 0.37) % 2.4}s` }}>
            <Bun face={FACES[i % FACES.length]} size={size} />
          </span>
        </span>
      ))}
    </div>
  )
}

export function RollsSheet({ tripId, date, onClose }: { tripId: Id<'trips'>; date: string; onClose: () => void }) {
  const setRolls = useMutation(api.roster.setRolls)
  const [count, setCount] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const save = async () => {
    setBusy(true)
    setError('')
    try {
      await setRolls({ tripId, date, count })
      onClose()
    } catch (e) {
      setError(e instanceof ConvexError ? String(e.data) : 'Das hat nicht geklappt. Versuch es nochmal.')
      setBusy(false)
    }
  }

  return (
    <Sheet title="Brötchen" onClose={onClose}>
      <div style={{ padding: '14px 4px 0', display: 'flex', flexDirection: 'column', gap: 16, alignItems: 'center' }}>
        <div style={{ font: 'var(--type-body-s)', color: 'var(--ink-2)', alignSelf: 'flex-start' }}>Wie viele möchtest du zum Frühstück am {dayShort(date)}?</div>
        <div style={{ minHeight: 230, display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%' }}>
          <BunRow count={count} />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <Button disabled={busy || count === 0} onClick={() => setCount((c) => Math.max(0, c - 1))} style={{ width: 56, justifyContent: 'center', fontSize: 20 }}>
            −
          </Button>
          <Button disabled={busy || count >= MAX_ROLLS} onClick={() => setCount((c) => Math.min(MAX_ROLLS, c + 1))} style={{ width: 56, justifyContent: 'center', fontSize: 20 }}>
            +
          </Button>
        </div>
        <ErrorText>{error}</ErrorText>
        <ButtonRow style={{ alignSelf: 'stretch' }}>
          <Button variant="primary" disabled={busy} onClick={() => void save()}>
            Speichern
          </Button>
        </ButtonRow>
        <PushToggle />
      </div>
    </Sheet>
  )
}
