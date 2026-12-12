// Text with its links clickable and shortened (src/lib/links.ts).
import type { CSSProperties } from 'react'
import { URL_RE, hrefOf, shortUrl } from '../lib/links'

const linkStyle: CSSProperties = { color: 'var(--terracotta-deep)', textDecoration: 'underline', textUnderlineOffset: 2, overflowWrap: 'anywhere' }

/** One link, shortened, opening in a new tab. */
export function ShortLink({ url, max }: { url: string; max?: number }) {
  return (
    <a href={hrefOf(url)} target="_blank" rel="noreferrer" title={url} style={linkStyle}>
      {shortUrl(url, max)}
    </a>
  )
}

/** Plain text in which every web address becomes a short link. */
export function LinkText({ text }: { text: string }) {
  const parts: Array<string | { url: string }> = []
  let last = 0
  for (const m of text.matchAll(URL_RE)) {
    if (m.index > last) parts.push(text.slice(last, m.index))
    parts.push({ url: m[0] })
    last = m.index + m[0].length
  }
  if (last < text.length) parts.push(text.slice(last))
  return (
    <>
      {parts.map((p, i) => (typeof p === 'string' ? p : <ShortLink key={i} url={p.url} />))}
    </>
  )
}
