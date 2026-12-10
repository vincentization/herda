// Foto-Galerie — trip module "gallery": the photos of the active trip. Every upload
// belongs to this trip (photos.tripId), so switching trips switches the gallery.
// Routes: /galerie (grid) and /galerie/<photoId> (lightbox). Filter: ?von=<userId>.
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import { useMutation, usePaginatedQuery, useQuery } from 'convex/react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { TripModuleLayout } from '../components/layouts'
import { Avatar, Button, Chip, ChipRow, ErrorText, Loading, ProgressBar, Slip, Stack } from '../components/ui'
import { useSession, type ActiveTrip } from '../lib/session'
import { useUndoDelete } from '../lib/undo'
import { Lightbox } from './gallery/Lightbox'
import { errText, prepareImage, uploadBlob } from './gallery/upload'
import './gallery/gallery.css'

const PAGE_SIZE = 30
const BASE = '/galerie'

export default function GalleryPage() {
  const { trip } = useSession()
  return (
    <TripModuleLayout module="gallery" title="Galerie" sub={trip ? `Fotos und Bilder von ${trip.name}. Was du hier hochlädst, gehört zu dieser Reise.` : undefined}>
      {trip && <Gallery key={trip.id} trip={trip} />}
    </TripModuleLayout>
  )
}

type UploadItem = {
  key: string
  name: string
  preview: string | null
  status: 'wait' | 'prep' | 'upload' | 'save' | 'error'
  progress: number
  error?: string
}

function Gallery({ trip }: { trip: NonNullable<ActiveTrip> }) {
  const navigate = useNavigate()
  const params = useParams()
  const [search] = useSearchParams()
  const filter = (search.get('von') as Id<'users'> | null) ?? undefined
  const openId = (params['*'] || '').split('/')[0] || null
  const readOnly = trip.archived
  const qs = filter ? `?von=${filter}` : ''

  const stats = useQuery(api.photos.stats, { tripId: trip.id })
  const { isHidden } = useUndoDelete()
  const { results: loaded, status, loadMore } = usePaginatedQuery(
    api.photos.list,
    { tripId: trip.id, uploadedBy: filter },
    { initialNumItems: PAGE_SIZE },
  )
  const results = loaded.filter((p) => !isHidden(p.id))
  const loadMorePage = useCallback(() => loadMore(PAGE_SIZE), [loadMore])

  const uploads = useUploader(trip.id)

  // Infinite scroll: load the next page when the sentinel comes into view.
  const sentinel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = sentinel.current
    if (!el || status !== 'CanLoadMore') return
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) loadMorePage()
    }, { rootMargin: '400px' })
    io.observe(el)
    return () => io.disconnect()
  }, [status, loadMorePage])

  const setFilter = (id: Id<'users'> | null) => navigate(id ? `${BASE}?von=${id}` : BASE, { replace: true })
  const open = (id: Id<'photos'>) => navigate(`${BASE}/${id}${qs}`)
  const go = (id: Id<'photos'>) => navigate(`${BASE}/${id}${qs}`, { replace: true })
  const close = () => {
    // Back if we pushed the lightbox from the grid, otherwise replace (deep link).
    if (window.history.state?.idx > 0) navigate(-1)
    else navigate(`${BASE}${qs}`, { replace: true })
  }

  const empty = status === 'Exhausted' && results.length === 0 && uploads.items.length === 0

  return (
    <>
      {!readOnly && (
        <div style={{ padding: '14px 16px 0' }}>
          <Button variant="primary" onClick={uploads.pick}>
            + Fotos zu «{trip.short}» hinzufügen
          </Button>
          <input ref={uploads.inputRef} type="file" accept="image/*" multiple hidden onChange={uploads.onFiles} />
        </div>
      )}
      {readOnly && (
        <Stack style={{ paddingTop: 14 }}>
          <Slip callout>Frühere Reise. Die Galerie ist nur noch lesbar.</Slip>
        </Stack>
      )}

      {stats && (stats.uploaders.length > 1 || filter) && (
        <ChipRow style={{ padding: '14px 16px 0' }}>
          <Chip tone={!filter ? 'accent' : 'default'} onClick={() => setFilter(null)} style={{ flex: 'none' }}>
            Alle · {stats.total}
            {stats.capped ? '+' : ''}
          </Chip>
          {stats.uploaders.map(({ person, count }) => (
            <Chip
              key={person.id}
              tone={filter === person.id ? 'accent' : 'default'}
              onClick={() => setFilter(filter === person.id ? null : person.id)}
              style={{ flex: 'none', display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <Avatar person={person} size="sm" style={{ width: 18, height: 18, fontSize: 8 }} />
              {person.name} · {count}
            </Chip>
          ))}
        </ChipRow>
      )}

      {uploads.error && (
        <div style={{ padding: '10px 20px 0' }}>
          <ErrorText>{uploads.error}</ErrorText>
        </div>
      )}

      {status === 'LoadingFirstPage' ? (
        <Loading />
      ) : empty ? (
        <Stack>
          <Slip tape="mustard" style={{ textAlign: 'center', padding: '26px 18px' }}>
            <div style={{ font: 'var(--type-display-s)' }}>{filter ? 'Keine Fotos' : 'Noch keine Fotos'}</div>
            <div style={{ font: 'var(--type-body-s)', color: 'var(--ink-2)', marginTop: 6 }}>
              {filter
                ? 'Von dieser Person gibt es hier noch nichts.'
                : readOnly
                  ? 'Auf dieser Reise wurden keine Fotos geteilt.'
                  : 'Lade die ersten Bilder hoch, damit alle sie sehen.'}
            </div>
            {!readOnly && !filter && (
              <Button variant="primary" onClick={uploads.pick} style={{ marginTop: 14 }}>
                Fotos auswählen
              </Button>
            )}
          </Slip>
        </Stack>
      ) : (
        <>
          <div className="gal-grid">
            {!filter && uploads.items.map((u) => <PendingTile key={u.key} item={u} onDismiss={() => uploads.dismiss(u.key)} />)}
            {results.map((p) => (
              <button key={p.id} type="button" className="gal-tile" onClick={() => open(p.id)} aria-label={p.caption ?? 'Foto öffnen'}>
                <img src={p.url} alt="" loading="lazy" decoding="async" />
                {p.likes > 0 && <span className="gal-tile__likes">♥ {p.likes}</span>}
              </button>
            ))}
          </div>
          <div ref={sentinel} className="gal-sentinel" />
          {(status === 'CanLoadMore' || status === 'LoadingMore') && (
            <div style={{ padding: '14px 16px 0', display: 'flex', justifyContent: 'center' }}>
              <Button size="sm" disabled={status === 'LoadingMore'} onClick={loadMorePage}>
                {status === 'LoadingMore' ? 'Lädt …' : 'Mehr laden'}
              </Button>
            </div>
          )}
        </>
      )}

      {filter && uploads.items.length > 0 && (
        <Stack>
          <Slip callout>{uploads.items.length} Upload(s) laufen. Wechsle zu «Alle», um sie zu sehen.</Slip>
        </Stack>
      )}

      {openId && status !== 'LoadingFirstPage' && (
        <Lightbox
          photos={results}
          photoId={openId as Id<'photos'>}
          canLoadMore={status === 'CanLoadMore'}
          loadMore={loadMorePage}
          onClose={close}
          onGo={go}
          readOnly={readOnly}
        />
      )}
    </>
  )
}

function PendingTile({ item, onDismiss }: { item: UploadItem; onDismiss: () => void }) {
  const label =
    item.status === 'wait' ? 'Wartet …' : item.status === 'prep' ? 'Verkleinert …' : item.status === 'save' ? 'Speichert …' : `${Math.round(item.progress * 100)} %`
  return (
    <div className="gal-tile gal-tile--pending">
      {item.preview && <img src={item.preview} alt="" />}
      {item.status === 'error' ? (
        <div className="gal-tile__overlay gal-tile__overlay--error">
          <button type="button" className="gal-tile__dismiss" onClick={onDismiss} aria-label="Ausblenden">
            ×
          </button>
          <span>{item.error ?? 'Fehlgeschlagen'}</span>
        </div>
      ) : (
        <div className="gal-tile__overlay">
          <span>{label}</span>
          <ProgressBar value={item.status === 'save' ? 1 : item.progress} style={{ height: 6 }} />
        </div>
      )}
    </div>
  )
}

/** Queue of files: downscale → upload (with progress) → register, one after another. */
function useUploader(tripId: Id<'trips'>) {
  const generateUploadUrl = useMutation(api.photos.generateUploadUrl)
  const addPhoto = useMutation(api.photos.add)
  const inputRef = useRef<HTMLInputElement>(null)
  const [items, setItems] = useState<UploadItem[]>([])
  const [error, setError] = useState('')
  const queue = useRef<Array<{ key: string; file: File }>>([])
  const running = useRef(false)
  const previews = useRef(new Map<string, string>())

  const patch = useCallback((key: string, p: Partial<UploadItem>) => {
    setItems((list) => list.map((i) => (i.key === key ? { ...i, ...p } : i)))
  }, [])

  const drop = useCallback((key: string) => {
    const url = previews.current.get(key)
    if (url) URL.revokeObjectURL(url)
    previews.current.delete(key)
    setItems((list) => list.filter((i) => i.key !== key))
  }, [])

  useEffect(() => {
    const map = previews.current
    return () => {
      for (const url of map.values()) URL.revokeObjectURL(url)
    }
  }, [])

  const pump = useCallback(async () => {
    if (running.current) return
    running.current = true
    try {
      for (let job = queue.current.shift(); job; job = queue.current.shift()) {
        const { key, file } = job
        try {
          patch(key, { status: 'prep' })
          const img = await prepareImage(file)
          const preview = URL.createObjectURL(img.blob)
          previews.current.set(key, preview)
          patch(key, { status: 'upload', preview, progress: 0 })
          const url = await generateUploadUrl({ tripId })
          const storageId = await uploadBlob(url, img.blob, (progress) => patch(key, { progress }))
          patch(key, { status: 'save', progress: 1 })
          await addPhoto({
            tripId,
            storageId: storageId as Id<'_storage'>,
            width: img.width,
            height: img.height,
            takenAt: file.lastModified || undefined,
          })
          drop(key)
        } catch (e) {
          patch(key, { status: 'error', error: errText(e) })
        }
      }
    } finally {
      running.current = false
    }
  }, [addPhoto, drop, generateUploadUrl, patch, tripId])

  const onFiles = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    setError('')
    const images = files.filter((f) => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name))
    if (images.length < files.length) setError('Nur Bilder können hochgeladen werden.')
    if (images.length === 0) return
    const jobs = images.map((file, i) => ({ key: `${Date.now()}-${i}-${file.name}`, file }))
    setItems((list) => [...jobs.map((j) => ({ key: j.key, name: j.file.name, preview: null, status: 'wait' as const, progress: 0 })), ...list])
    queue.current.push(...jobs)
    void pump()
  }

  return {
    items,
    error,
    inputRef,
    onFiles,
    pick: () => inputRef.current?.click(),
    dismiss: drop,
  }
}
