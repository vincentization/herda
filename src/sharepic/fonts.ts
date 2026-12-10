// Make sure the web fonts are available before drawing on the canvas.
// Young Serif + Work Sans come from index.html; Caveat (handwriting) is added here on demand.

const CAVEAT_HREF = 'https://fonts.googleapis.com/css2?family=Caveat:wght@600&display=swap'

let ready: Promise<void> | null = null

function injectCaveat(): Promise<void> {
  if (typeof document === 'undefined') return Promise.resolve()
  const existing = document.querySelector<HTMLLinkElement>(`link[href="${CAVEAT_HREF}"]`)
  if (existing) return Promise.resolve()
  return new Promise((resolve) => {
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = CAVEAT_HREF
    link.onload = () => resolve()
    link.onerror = () => resolve()
    document.head.appendChild(link)
    window.setTimeout(resolve, 3000)
  })
}

const FACES = ['400 100px "Young Serif"', '400 100px "Work Sans"', '500 100px "Work Sans"', '600 100px "Work Sans"', '600 100px "Caveat"']

export function loadSharepicFonts(): Promise<void> {
  if (!ready) {
    const timeout = new Promise<void>((r) => window.setTimeout(r, 4000))
    const load = injectCaveat()
      .then(() => Promise.all(FACES.map((f) => document.fonts.load(f).catch(() => []))))
      .then(() => document.fonts.ready)
      .then(() => undefined)
    ready = Promise.race([load, timeout])
  }
  return ready
}
