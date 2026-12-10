// Client-side image preparation + upload with progress for the Foto-Galerie.
import { ConvexError } from 'convex/values'

export function errText(e: unknown) {
  if (e instanceof ConvexError) return String(e.data)
  if (e instanceof Error && e.message && !e.message.includes('[CONVEX')) return e.message
  return 'Das hat nicht geklappt. Versuch es nochmal.'
}

export const MAX_EDGE = 2048
export const JPEG_QUALITY = 0.85
const MAX_UPLOAD_BYTES = 15 * 1024 * 1024

export type PreparedImage = { blob: Blob; width: number; height: number }

type Source = { image: CanvasImageSource; width: number; height: number; close: () => void }

/** Decode respecting EXIF orientation. Falls back to <img> (which also honours orientation). */
async function decode(file: File): Promise<Source> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
      return { image: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close() }
    } catch {
      // e.g. HEIC on browsers without native support — try <img> below.
    }
  }
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.decoding = 'async'
    img.src = url
    await img.decode()
    return { image: img, width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(url) }
  } catch {
    URL.revokeObjectURL(url)
    throw new Error('Bild konnte nicht gelesen werden')
  }
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Bild konnte nicht umgewandelt werden'))), 'image/jpeg', JPEG_QUALITY)
  })
}

/** Downscale to max 2048px on the long edge and re-encode as JPEG. */
export async function prepareImage(file: File): Promise<PreparedImage> {
  const src = await decode(file)
  try {
    if (!src.width || !src.height) throw new Error('Bild konnte nicht gelesen werden')
    const scale = Math.min(1, MAX_EDGE / Math.max(src.width, src.height))
    const width = Math.max(1, Math.round(src.width * scale))
    const height = Math.max(1, Math.round(src.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Bild konnte nicht umgewandelt werden')
    // JPEG has no alpha: paper background instead of black for transparent PNGs.
    ctx.fillStyle = '#fffcf5'
    ctx.fillRect(0, 0, width, height)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(src.image, 0, 0, width, height)
    const blob = await canvasToBlob(canvas)
    canvas.width = canvas.height = 0
    if (blob.size > MAX_UPLOAD_BYTES) throw new Error('Das Bild ist zu gross (max. 15 MB)')
    return { blob, width, height }
  } finally {
    src.close()
  }
}

/** POST the blob to a Convex upload URL, reporting progress 0..1. Resolves with the storage id. */
export function uploadBlob(url: string, blob: Blob, onProgress: (p: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', url)
    xhr.setRequestHeader('Content-Type', blob.type || 'image/jpeg')
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(e.loaded / e.total)
    }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const { storageId } = JSON.parse(xhr.responseText) as { storageId: string }
          resolve(storageId)
        } catch {
          reject(new Error('Upload fehlgeschlagen'))
        }
      } else reject(new Error('Upload fehlgeschlagen'))
    }
    xhr.onerror = () => reject(new Error('Keine Verbindung. Upload fehlgeschlagen.'))
    xhr.send(blob)
  })
}

/** Share the photo as a file (Web Share API) or fall back to a download. */
export async function shareOrDownload(url: string, caption: string | null, name: string): Promise<void> {
  let blob: Blob | null = null
  try {
    const res = await fetch(url)
    if (res.ok) blob = await res.blob()
  } catch {
    blob = null
  }
  if (!blob) {
    window.open(url, '_blank', 'noopener')
    return
  }
  const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg'
  const file = new File([blob], `${name}.${ext}`, { type: blob.type || 'image/jpeg' })
  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text: caption ?? undefined })
      return
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return
      // fall through to download
    }
  }
  const objectUrl = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = objectUrl
  a.download = file.name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000)
}
