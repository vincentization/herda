// Web links in free text: find them, and shorten them for display so a long one doesn't run past its card.

/** http(s) links and bare www. addresses. */
export const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>()]+[^\s<>().,;:!?'"]/gi

/** The address to open: bare "www.…" gets https://. */
export function hrefOf(url: string): string {
  return /^https?:\/\//i.test(url) ? url : `https://${url}`
}

/** "https://www.airbnb.ch/rooms/123456789?adults=4" → "airbnb.ch/rooms/1234…" */
export function shortUrl(url: string, max = 28): string {
  let label = url
  try {
    const u = new URL(hrefOf(url))
    const path = u.pathname === '/' ? '' : u.pathname.replace(/\/$/, '')
    label = u.hostname.replace(/^www\./, '') + path
  } catch {
    // Not parseable: show it as it is, cut below.
  }
  return label.length > max ? `${label.slice(0, max - 1)}…` : label
}
