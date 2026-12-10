// Sharepic: a trip photo with small texts on top (Titel, Zeitraum, Zufallsspruch) in four styles,
// optionally animated; rendered to a <canvas> and exported as PNG / video or shared.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useConvex, useQuery } from 'convex/react'
import { useSearchParams } from 'react-router'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { SubpageLayout } from '../components/layouts'
import { Button, ButtonRow, Chip, ChipRow, ErrorText, Field, Input, Loading, ProgressBar, Sheet, Slip, SlipHead, Stack, type Color } from '../components/ui'
import { useSession } from '../lib/session'
import { SharepicPreview } from '../sharepic/Preview'
import { canRecordVideo, canShareFile, canvasToPng, download, fileStem, recordLoop, shareOrDownload, type VideoResult } from '../sharepic/export'
import { loadSharepicFonts } from '../sharepic/fonts'
import { loadFileImage, loadRemoteImage } from '../sharepic/images'
import { ACCENTS, ACCENT_LABEL, HEX } from '../sharepic/palette'
import { renderFrame, renderFull } from '../sharepic/render'
import { STYLES, styleById } from '../sharepic/styles'
import { TITLE_PLACEHOLDER, defaultTexts, randomSlogan } from '../sharepic/texts'
import { FORMATS, type Assets, type FormatId, type PhotoTransform, type Texts } from '../sharepic/types'
import '../sharepic/sharepic.css'

type PhotoState = { img: HTMLImageElement; w: number; h: number; caption: string | null; objectUrl: string | null; galleryId: string | null }

const NO_PAN: PhotoTransform = { zoom: 1, ox: 0, oy: 0 }

export default function SharepicPage() {
  const { trip } = useSession()
  const convex = useConvex()
  const [params] = useSearchParams()
  const photoParam = params.get('photo')

  const [templateId, setTemplateId] = useState(STYLES[0].id)
  const tpl = styleById(templateId)
  const [format, setFormat] = useState<FormatId>('story')
  const [accent, setAccent] = useState<Color>(tpl.accent)
  const [overrides, setOverrides] = useState<Partial<Texts>>({})
  const [slogan, setSlogan] = useState(() => randomSlogan())
  const [playing, setPlaying] = useState(true)
  const [fontsReady, setFontsReady] = useState(false)
  const [photo, setPhoto] = useState<PhotoState | null>(null)
  const [photoTf, setPhotoTf] = useState<PhotoTransform>(NO_PAN)
  const [photoBusy, setPhotoBusy] = useState(() => !!photoParam && !!trip)
  const [galleryOpen, setGalleryOpen] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<null | 'png' | 'share' | 'video'>(null)
  const [videoProgress, setVideoProgress] = useState(0)
  const [video, setVideo] = useState<VideoResult | null>(null)
  const timeRef = useRef(0)
  const [photoSlack] = useState(() => ({ x: 0, y: 0 }))
  const videoSupported = useMemo(() => canRecordVideo(), [])

  useEffect(() => {
    let alive = true
    loadSharepicFonts().then(() => alive && setFontsReady(true))
    return () => {
      alive = false
    }
  }, [])

  // Release the device photo's object URL when it is replaced.
  useEffect(() => {
    const url = photo?.objectUrl
    return () => {
      if (url) URL.revokeObjectURL(url)
    }
  }, [photo])

  const applyPhoto = (img: HTMLImageElement, caption: string | null, objectUrl: string | null, galleryId: string | null) => {
    setPhoto({ img, w: img.naturalWidth, h: img.naturalHeight, caption, objectUrl, galleryId })
    setPhotoTf(NO_PAN)
  }

  const pickGalleryPhoto = async (ref: { id: string; url: string; caption: string | null }) => {
    setGalleryOpen(false)
    setPhotoBusy(true)
    setError('')
    try {
      const img = await loadRemoteImage(ref.url)
      applyPhoto(img, ref.caption, null, ref.id)
    } catch {
      setError('Das Foto konnte nicht geladen werden.')
    } finally {
      setPhotoBusy(false)
    }
  }

  // ?photo=<photoId> preselects a gallery photo (and the Polaroid template, see initial state).
  useEffect(() => {
    if (!photoParam || !trip) return
    let alive = true
    convex
      .query(api.photos.get, { photoId: photoParam as Id<'photos'> })
      .then(async (ref) => {
        if (!alive) return
        if (!ref) {
          setError('Dieses Foto wurde nicht gefunden.')
          return
        }
        const img = await loadRemoteImage(ref.url)
        if (alive) applyPhoto(img, ref.caption, null, ref.id)
      })
      .catch(() => alive && setError('Dieses Foto wurde nicht gefunden.'))
      .finally(() => alive && setPhotoBusy(false))
    return () => {
      alive = false
    }
  }, [photoParam, trip, convex])

  const onFile = async (file: File | undefined) => {
    if (!file) return
    setPhotoBusy(true)
    setError('')
    try {
      const { img, url } = await loadFileImage(file)
      applyPhoto(img, null, url, null)
    } catch {
      setError('Dieses Bild kann nicht geöffnet werden.')
    } finally {
      setPhotoBusy(false)
    }
  }

  const defaults = useMemo(() => defaultTexts(trip ?? null, slogan), [trip, slogan])
  const texts: Texts = useMemo(() => ({ ...defaults, ...overrides }), [defaults, overrides])
  const state = useMemo(() => ({ texts, accent }), [texts, accent])
  const assets: Assets = useMemo(
    () => ({
      photo: photo?.img ?? null,
      photoSize: photo ? { w: photo.w, h: photo.h } : null,
      photoTf,
      photoSlack,
    }),
    [photo, photoTf, photoSlack],
  )

  const setText = (key: keyof Texts, value: string) => setOverrides((o) => ({ ...o, [key]: value }))

  const newSlogan = () => {
    setSlogan((cur) => randomSlogan(texts.slogan || cur))
    setOverrides(({ slogan: _drop, ...rest }) => rest)
  }

  const chooseTemplate = (id: string) => {
    if (id === templateId) return
    setTemplateId(id)
    setAccent(styleById(id).accent)
    setVideo(null)
  }

  /* ---------- export ---------- */

  const stillTime = () => (playing ? tpl.still * tpl.duration : timeRef.current)

  const makePng = () => canvasToPng(renderFull(tpl, format, stillTime(), state, assets))

  const savePng = async () => {
    setBusy('png')
    setError('')
    try {
      download(await makePng(), `${fileStem(tpl.id)}.png`)
    } catch {
      setError('Das Bild konnte nicht gespeichert werden.')
    } finally {
      setBusy(null)
    }
  }

  const sharePng = async () => {
    setBusy('share')
    setError('')
    try {
      await shareOrDownload(await makePng(), `${fileStem(tpl.id)}.png`, tpl.name)
    } catch {
      setError('Teilen hat nicht geklappt.')
    } finally {
      setBusy(null)
    }
  }

  const recordVideo = async () => {
    setBusy('video')
    setError('')
    setVideo(null)
    setVideoProgress(0)
    const { w, h } = FORMATS[format]
    try {
      const result = await recordLoop(w, h, tpl.duration, (canvas, t) => renderFrame(canvas, tpl, format, t, state, assets), setVideoProgress)
      setVideo(result)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Die Aufnahme ist fehlgeschlagen.')
    } finally {
      setBusy(null)
    }
  }

  const videoFileName = video ? `${fileStem(tpl.id)}.${video.ext}` : ''
  const videoShareable = video ? canShareFile(new File([video.blob], videoFileName, { type: video.type })) : false

  return (
    <SubpageLayout back="/extras" backLabel="Extras" title="Sharepic" sub="Urlaubsfoto mit Ort, Zeitraum und Spruch – für Status & Story.">
      <Stack>
        <Slip>
          <SlipHead title="Foto" meta={photo ? 'ausgewählt' : 'zuerst ein Foto wählen'} />
          <ButtonRow style={{ marginTop: 12 }}>
            <label className="hd-btn hd-btn--sm" style={{ cursor: 'pointer' }}>
              Vom Gerät
              <input
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  void onFile(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
            </label>
            {trip && (
              <Button size="sm" onClick={() => setGalleryOpen(true)}>
                Aus der Galerie
              </Button>
            )}
            {photo && (
              <Button variant="ghost" size="sm" onClick={() => setPhoto(null)}>
                Entfernen
              </Button>
            )}
          </ButtonRow>
          {photoBusy && <div className="sp-hint" style={{ marginTop: 8 }}>Foto lädt …</div>}
          {photo && (
            <div style={{ marginTop: 12 }}>
              <Field label="Zoom">
                <input
                  className="hd-range"
                  type="range"
                  min={1}
                  max={3}
                  step={0.01}
                  value={photoTf.zoom}
                  onChange={(e) => setPhotoTf((p) => ({ ...p, zoom: Number(e.target.value) }))}
                />
              </Field>
              <div className="sp-hint">Zum Verschieben im Bild ziehen.</div>
              {(photoTf.zoom !== 1 || photoTf.ox !== 0 || photoTf.oy !== 0) && (
                <Button variant="ghost" size="sm" onClick={() => setPhotoTf(NO_PAN)} style={{ marginTop: 6 }}>
                  Ausschnitt zurücksetzen
                </Button>
              )}
            </div>
          )}
        </Slip>
        <ChipRow>
          {STYLES.map((t) => (
            <Chip key={t.id} tone={t.id === tpl.id ? 'accent' : 'default'} onClick={() => chooseTemplate(t.id)} style={{ flex: 'none', padding: '8px 12px' }}>
              {t.name}
            </Chip>
          ))}
        </ChipRow>

        <div className="sp-toolbar">
          <div className="sp-seg" role="group" aria-label="Format">
            {(Object.keys(FORMATS) as FormatId[]).map((f) => (
              <button key={f} type="button" aria-pressed={format === f} onClick={() => setFormat(f)} title={FORMATS[f].hint}>
                {FORMATS[f].label}
              </button>
            ))}
          </div>
          <span className="sp-toolbar__spacer" />
          <div className="sp-seg" role="group" aria-label="Animation">
            <button type="button" aria-pressed={playing} onClick={() => setPlaying((v) => !v)}>
              Animation {playing ? 'an' : 'aus'}
            </button>
          </div>
        </div>

        {!fontsReady ? <Loading /> : null}
        <SharepicPreview
          tpl={tpl}
          format={format}
          state={state}
          assets={assets}
          playing={playing}
          fontsReady={fontsReady}
          timeRef={timeRef}
          onPan={(ox, oy) => setPhotoTf((p) => ({ ...p, ox, oy }))}
        />

        <ErrorText>{error}</ErrorText>

        <ButtonRow style={{ justifyContent: 'center' }}>
          <Button variant="primary" onClick={sharePng} disabled={busy !== null}>
            {busy === 'share' ? 'Einen Moment …' : 'Teilen'}
          </Button>
          <Button onClick={savePng} disabled={busy !== null}>
            {busy === 'png' ? 'Speichert …' : 'Bild speichern'}
          </Button>
          {videoSupported && (
            <Button onClick={recordVideo} disabled={busy !== null}>
              {busy === 'video' ? 'Nimmt auf …' : 'Video speichern'}
            </Button>
          )}
        </ButtonRow>

        {busy === 'video' && (
          <Slip>
            <SlipHead title="Video wird aufgenommen" meta={`${Math.round(videoProgress * 100)}%`} />
            <ProgressBar value={videoProgress} style={{ marginTop: 10 }} />
            <div className="sp-hint" style={{ marginTop: 8 }}>
              Eine Runde dauert {tpl.duration} Sekunden. Bitte die App offen lassen.
            </div>
          </Slip>
        )}

        {video && busy !== 'video' && (
          <Slip tape="sage">
            <div className="sp-video-done">
              <SlipHead title="Video ist bereit" meta={`${video.ext.toUpperCase()} · ${(video.blob.size / 1_000_000).toFixed(1)} MB`} />
              <ButtonRow>
                {videoShareable && (
                  <Button variant="primary" size="sm" onClick={() => shareOrDownload(video.blob, videoFileName, tpl.name)}>
                    Video teilen
                  </Button>
                )}
                <Button size="sm" onClick={() => download(video.blob, videoFileName)}>
                  Herunterladen
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setVideo(null)}>
                  Verwerfen
                </Button>
              </ButtonRow>
              {video.ext === 'webm' && <div className="sp-hint">WebM-Videos spielt nicht jede App ab – im Zweifel das Bild teilen.</div>}
            </div>
          </Slip>
        )}


        <Slip>
          <SlipHead title="Texte" meta="erscheinen auf dem Foto" />
          <div className="sp-fields" style={{ marginTop: 12 }}>
            <Field label="Reise / Ort">
              <Input value={texts.title} placeholder={TITLE_PLACEHOLDER} onChange={(v) => setText('title', v)} style={{ width: '100%' }} />
            </Field>
            <Field label="Zeitraum">
              <Input value={texts.when} placeholder="z. B. Mai 2026" onChange={(v) => setText('when', v)} style={{ width: '100%' }} />
            </Field>
            <Field label="Spruch">
              <Input value={texts.slogan} placeholder="z. B. Ein großer Spaß" onChange={(v) => setText('slogan', v)} style={{ width: '100%' }} />
            </Field>
          </div>
          <ButtonRow style={{ marginTop: 14 }}>
            <Button size="sm" variant="primary" onClick={newSlogan}>
              Neuer Spruch
            </Button>
            {Object.keys(overrides).length > 0 && (
              <Button size="sm" variant="ghost" onClick={() => setOverrides({})}>
                Zurücksetzen
              </Button>
            )}
          </ButtonRow>
        </Slip>

        <Slip>
          <SlipHead title="Farbe" meta={ACCENT_LABEL[accent]} />
          <div className="sp-swatches" role="group" aria-label="Farbe" style={{ marginTop: 12 }}>
            {ACCENTS.map((c) => (
              <button
                key={c}
                type="button"
                className="sp-swatch"
                aria-pressed={accent === c}
                aria-label={ACCENT_LABEL[c]}
                title={ACCENT_LABEL[c]}
                style={{ background: HEX[c] }}
                onClick={() => setAccent(c)}
              />
            ))}
          </div>
        </Slip>

        {!trip && <div className="sp-hint">Ohne aktive Reise einfach Ort und Zeitraum selbst eintragen.</div>}
        <div style={{ height: 8 }} />
      </Stack>

      {galleryOpen && trip && <GallerySheet tripId={trip.id} onClose={() => setGalleryOpen(false)} onPick={pickGalleryPhoto} />}
    </SubpageLayout>
  )
}

function GallerySheet({ tripId, onClose, onPick }: { tripId: Id<'trips'>; onClose: () => void; onPick: (ref: { id: string; url: string; caption: string | null }) => void }) {
  const photos = useQuery(api.photos.recent, { tripId, limit: 30 })
  return (
    <Sheet title="Foto aus der Galerie" onClose={onClose}>
      {photos === undefined ? (
        <Loading />
      ) : photos.length === 0 ? (
        <div className="sp-hint" style={{ padding: '12px 4px' }}>
          In der Galerie sind noch keine Fotos.
        </div>
      ) : (
        <div className="sp-photo-grid">
          {photos.map((ph) => (
            <button key={ph.id} type="button" onClick={() => onPick(ph)} aria-label={ph.caption ?? 'Foto wählen'}>
              <img src={ph.url} alt={ph.caption ?? ''} loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </Sheet>
  )
}
