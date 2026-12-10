// Image loading that keeps the canvas exportable (CORS-clean).

function loadImg(src: string, cors: boolean): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    if (cors) img.crossOrigin = 'anonymous'
    img.decoding = 'async'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Bild konnte nicht geladen werden.'))
    img.src = src
  })
}

/** Load a remote image with crossOrigin=anonymous; falls back to fetching it as a blob. */
export async function loadRemoteImage(url: string): Promise<HTMLImageElement> {
  try {
    return await loadImg(url, true)
  } catch {
    const res = await fetch(url, { mode: 'cors' })
    if (!res.ok) throw new Error('Bild konnte nicht geladen werden.')
    const blob = await res.blob()
    return loadImg(URL.createObjectURL(blob), false)
  }
}

/** Load a local file (object URL — same-origin, never taints the canvas). */
export function loadFileImage(file: File): Promise<{ img: HTMLImageElement; url: string }> {
  const url = URL.createObjectURL(file)
  return loadImg(url, false).then(
    (img) => ({ img, url }),
    (e) => {
      URL.revokeObjectURL(url)
      throw e
    },
  )
}
