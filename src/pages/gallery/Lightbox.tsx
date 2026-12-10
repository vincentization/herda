// Fullscreen photo viewer: swipe / arrow keys, caption, like, share, delete, "Als Sharepic".
import { Component, useEffect, useRef, useState, type FormEvent, type ReactNode, type TouchEvent } from 'react'
import { useMutation, useQuery } from 'convex/react'
import type { FunctionReturnType } from 'convex/server'
import { useNavigate } from 'react-router'
import { api } from '../../../convex/_generated/api'
import type { Id } from '../../../convex/_generated/dataModel'
import { Avatar, Button, ErrorText, Input } from '../../components/ui'
import { useUndoDelete } from '../../lib/undo'
import { errText, shareOrDownload } from './upload'

export type GalleryPhoto = FunctionReturnType<typeof api.photos.list>['page'][number]

const SWIPE_PX = 60


const dateFmt = new Intl.DateTimeFormat('de-CH', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

function useLockedBody() {
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [])
}

type Props = {
  photos: GalleryPhoto[]
  photoId: Id<'photos'>
  canLoadMore: boolean
  loadMore: () => void
  onClose: () => void
  onGo: (id: Id<'photos'>) => void
  readOnly: boolean
}

export function Lightbox({ photos, photoId, canLoadMore, loadMore, onClose, onGo, readOnly }: Props) {
  useLockedBody()
  const index = photos.findIndex((p) => p.id === photoId)
  const photo = index >= 0 ? photos[index] : null
  const prev = index > 0 ? photos[index - 1] : null
  const next = index >= 0 && index < photos.length - 1 ? photos[index + 1] : null

  // Preload the next page when we get close to the end of what's loaded.
  useEffect(() => {
    if (index >= 0 && index >= photos.length - 3 && canLoadMore) loadMore()
  }, [index, photos.length, canLoadMore, loadMore])

  const goPrev = () => prev && onGo(prev.id)
  const goNext = () => next && onGo(next.id)

  const keyRef = useRef({ goPrev, goNext, onClose })
  useEffect(() => {
    keyRef.current = { goPrev, goNext, onClose }
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return
      if (e.key === 'ArrowLeft') keyRef.current.goPrev()
      else if (e.key === 'ArrowRight') keyRef.current.goNext()
      else if (e.key === 'Escape') keyRef.current.onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Touch swipe with a little drag feedback.
  const touch = useRef<{ x: number; y: number; horizontal: boolean | null } | null>(null)
  const [dx, setDx] = useState(0)
  const onTouchStart = (e: TouchEvent) => {
    if (e.touches.length !== 1) return
    touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, horizontal: null }
  }
  const onTouchMove = (e: TouchEvent) => {
    const t = touch.current
    if (!t) return
    const mx = e.touches[0].clientX - t.x
    const my = e.touches[0].clientY - t.y
    if (t.horizontal === null && (Math.abs(mx) > 8 || Math.abs(my) > 8)) t.horizontal = Math.abs(mx) > Math.abs(my)
    if (t.horizontal) setDx(mx)
  }
  const onTouchEnd = () => {
    const t = touch.current
    touch.current = null
    if (t?.horizontal) {
      if (dx <= -SWIPE_PX) goNext()
      else if (dx >= SWIPE_PX) goPrev()
    }
    setDx(0)
  }

  if (!photo) {
    return (
      <FallbackBoundary onClose={onClose}>
        <FallbackLightbox photoId={photoId} onClose={onClose} />
      </FallbackBoundary>
    )
  }

  const position = canLoadMore ? `${index + 1} / ${photos.length}+` : `${index + 1} / ${photos.length}`

  return (
    <div className="gal-lb" role="dialog" aria-modal="true" aria-label="Foto">
      <div className="gal-lb__top">
        <button type="button" className="gal-lb__iconbtn" onClick={onClose} aria-label="Schliessen">
          ×
        </button>
        <span>{position}</span>
        <span style={{ minWidth: 38 }} />
      </div>
      <div className="gal-lb__stage" onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} onTouchCancel={onTouchEnd}>
        <img
          key={photo.id}
          className="gal-lb__img"
          src={photo.url}
          alt={photo.caption ?? 'Foto'}
          draggable={false}
          style={{ transform: dx ? `translateX(${dx}px)` : undefined, transition: dx ? 'none' : 'transform 160ms ease' }}
        />
        {prev && (
          <button type="button" className="gal-lb__nav gal-lb__nav--prev" onClick={goPrev} aria-label="Vorheriges Foto">
            ‹
          </button>
        )}
        {next && (
          <button type="button" className="gal-lb__nav gal-lb__nav--next" onClick={goNext} aria-label="Nächstes Foto">
            ›
          </button>
        )}
        {/* Preload neighbours for snappy swiping. */}
        {next && <link rel="prefetch" as="image" href={next.url} />}
        {prev && <link rel="prefetch" as="image" href={prev.url} />}
      </div>
      <Panel key={photo.id} photo={photo} readOnly={readOnly} afterDelete={() => (next ? onGo(next.id) : prev ? onGo(prev.id) : onClose())} />
    </div>
  )
}

function Panel({ photo, readOnly, afterDelete }: { photo: GalleryPhoto; readOnly: boolean; afterDelete: () => void }) {
  const navigate = useNavigate()
  const toggleLike = useMutation(api.photos.toggleLike)
  const setCaption = useMutation(api.photos.setCaption)
  const remove = useMutation(api.photos.remove)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(photo.caption ?? '')
  const { remove: undoable } = useUndoDelete()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const run = async (fn: () => Promise<unknown>) => {
    setError('')
    setBusy(true)
    try {
      await fn()
      return true
    } catch (e) {
      setError(errText(e))
      return false
    } finally {
      setBusy(false)
    }
  }

  const saveCaption = async (e: FormEvent) => {
    e.preventDefault()
    if (await run(() => setCaption({ photoId: photo.id, caption: draft }))) setEditing(false)
  }

  const when = photo.takenAt ?? photo.createdAt
  const fileName = `herda-${new Date(when).toISOString().slice(0, 10)}-${photo.id.slice(-6)}`

  return (
    <div className="gal-lb__panel">
      <div className="gal-lb__who">
        {photo.uploader && <Avatar person={photo.uploader} size="sm" />}
        <span>
          <strong style={{ color: 'var(--ink)', fontWeight: 600 }}>{photo.uploader?.name ?? 'Unbekannt'}</strong> · {dateFmt.format(when)}
        </span>
      </div>

      {editing ? (
        <form onSubmit={saveCaption} style={{ display: 'flex', gap: 8 }}>
          <Input value={draft} onChange={setDraft} placeholder="Bildtext…" style={{ flex: 1 }} />
          <Button type="submit" variant="primary" size="sm" disabled={busy}>
            Speichern
          </Button>
          <Button size="sm" variant="ghost" onClick={() => { setEditing(false); setDraft(photo.caption ?? '') }}>
            Abbrechen
          </Button>
        </form>
      ) : photo.canEdit ? (
        <button type="button" className="text-button" onClick={() => setEditing(true)} style={{ display: 'block' }}>
          <span className={photo.caption ? 'gal-lb__caption' : 'gal-lb__caption gal-lb__caption--empty'}>
            {photo.caption ?? 'Bildtext hinzufügen …'}
          </span>
        </button>
      ) : (
        photo.caption && <div className="gal-lb__caption">{photo.caption}</div>
      )}

      <div className="gal-lb__actions">
          <button
            type="button"
            className="hd-btn hd-btn--sm gal-heart"
            aria-pressed={photo.likedByMe}
            aria-label={photo.likedByMe ? 'Gefällt mir nicht mehr' : 'Gefällt mir'}
            disabled={busy || readOnly}
            onClick={() => void run(() => toggleLike({ photoId: photo.id }))}
          >
            {photo.likedByMe ? '♥' : '♡'} {photo.likes}
          </button>
          <Button size="sm" onClick={() => void run(() => shareOrDownload(photo.url, photo.caption, fileName))}>
            Teilen
          </Button>
          <Button size="sm" onClick={() => navigate(`/extras/sharepic?photo=${photo.id}`)}>
            Als Sharepic
          </Button>
          {photo.canDelete && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                undoable({ message: 'Foto gelöscht', hide: photo.id, commit: () => remove({ photoId: photo.id }) })
                afterDelete()
              }}
              style={{ color: 'var(--terracotta-deep)' }}
            >
              Löschen
            </Button>
          )}
      </div>
      <ErrorText>{error}</ErrorText>
    </div>
  )
}

/** Deep link to a photo that isn't in the loaded list (or was just deleted). */
function FallbackLightbox({ photoId, onClose }: { photoId: Id<'photos'>; onClose: () => void }) {
  const navigate = useNavigate()
  const photo = useQuery(api.photos.get, { photoId })
  return (
    <div className="gal-lb" role="dialog" aria-modal="true" aria-label="Foto">
      <div className="gal-lb__top">
        <button type="button" className="gal-lb__iconbtn" onClick={onClose} aria-label="Schliessen">
          ×
        </button>
      </div>
      <div className="gal-lb__stage">
        {photo === undefined ? (
          <span style={{ font: 'var(--type-body-s)' }}>Lädt …</span>
        ) : photo === null ? (
          <span style={{ font: 'var(--type-body-s)' }}>Foto nicht gefunden.</span>
        ) : (
          <img className="gal-lb__img" src={photo.url} alt={photo.caption ?? 'Foto'} draggable={false} />
        )}
      </div>
      {photo && (
        <div className="gal-lb__panel">
          {photo.caption && <div className="gal-lb__caption">{photo.caption}</div>}
          <div className="gal-lb__actions">
            <Button size="sm" onClick={() => navigate(`/extras/sharepic?photo=${photo.id}`)}>
              Als Sharepic
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

/** `photos.get` throws for photos of other trips / malformed ids — show "not found" instead. */
class FallbackBoundary extends Component<{ onClose: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="gal-lb" role="dialog" aria-modal="true" aria-label="Foto">
        <div className="gal-lb__top">
          <button type="button" className="gal-lb__iconbtn" onClick={this.props.onClose} aria-label="Schliessen">
            ×
          </button>
        </div>
        <div className="gal-lb__stage">
          <span style={{ font: 'var(--type-body-s)' }}>Foto nicht gefunden.</span>
        </div>
      </div>
    )
  }
}
