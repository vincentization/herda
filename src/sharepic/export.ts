// Export helpers: PNG, one-loop video via MediaRecorder, Web Share with download fallback.

const VIDEO_TYPES = ['video/mp4;codecs=avc1.42E01E', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']

export function pickVideoMime(): string | null {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') return null
  for (const type of VIDEO_TYPES) {
    try {
      if (MediaRecorder.isTypeSupported(type)) return type
    } catch {
      // ignore
    }
  }
  return null
}

export function canRecordVideo(): boolean {
  if (typeof document === 'undefined' || typeof MediaRecorder === 'undefined') return false
  const proto = HTMLCanvasElement.prototype as HTMLCanvasElement & { captureStream?: unknown }
  return typeof proto.captureStream === 'function' && pickVideoMime() !== null
}

export function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Bild konnte nicht erstellt werden.'))), 'image/png')
  })
}

export type VideoResult = { blob: Blob; ext: 'mp4' | 'webm'; type: string }

/**
 * Record exactly one animation loop. `draw(canvas, t)` renders time t (seconds) onto the canvas.
 * The canvas is attached off-screen while recording (some browsers only capture attached canvases).
 */
export function recordLoop(
  width: number,
  height: number,
  duration: number,
  draw: (canvas: HTMLCanvasElement, t: number) => void,
  onProgress: (k: number) => void,
): Promise<VideoResult> {
  const mime = pickVideoMime()
  if (!mime) return Promise.reject(new Error('Video wird von diesem Browser nicht unterstützt.'))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.style.cssText = 'position:fixed;left:-99999px;top:0;width:10px;height:10px;pointer-events:none;'
  document.body.appendChild(canvas)
  draw(canvas, 0)
  const stream = (canvas as HTMLCanvasElement & { captureStream(fps?: number): MediaStream }).captureStream(30)
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_000_000 })
  const chunks: Blob[] = []
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data)
  }
  return new Promise<VideoResult>((resolve, reject) => {
    let raf = 0
    const cleanup = () => {
      cancelAnimationFrame(raf)
      stream.getTracks().forEach((tr) => tr.stop())
      canvas.remove()
    }
    recorder.onstop = () => {
      cleanup()
      const type = (recorder.mimeType || mime).split(';')[0]
      const blob = new Blob(chunks, { type })
      if (blob.size === 0) reject(new Error('Aufnahme ist leer – bitte nochmals versuchen.'))
      else resolve({ blob, type, ext: type.includes('mp4') ? 'mp4' : 'webm' })
    }
    recorder.onerror = () => {
      cleanup()
      reject(new Error('Aufnahme fehlgeschlagen.'))
    }
    recorder.start(250)
    const start = performance.now()
    const tick = () => {
      const t = (performance.now() - start) / 1000
      if (t >= duration) {
        draw(canvas, duration - 0.001)
        onProgress(1)
        // give the encoder a moment to grab the last frame
        window.setTimeout(() => recorder.state !== 'inactive' && recorder.stop(), 60)
        return
      }
      draw(canvas, t)
      onProgress(t / duration)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
  })
}

export function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export function canShareFile(file: File): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })
}

/** Share via the OS share sheet when possible, else download. */
export async function shareOrDownload(blob: Blob, filename: string, title: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = new File([blob], filename, { type: blob.type })
  if (canShareFile(file)) {
    try {
      await navigator.share({ files: [file], title })
      return 'shared'
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled'
      // fall through to download (e.g. NotAllowedError when user activation expired)
    }
  }
  download(blob, filename)
  return 'downloaded'
}

export function fileStem(templateId: string): string {
  const d = new Date()
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`
  return `herda-${templateId}-${stamp}`
}
