// The trip link someone opened before signing in. Kept in localStorage (not sessionStorage) so it
// survives opening the sign-in link from the mail in a new tab: after sign-in the app picks it up
// (AppShell) and finishes joining (JoinPage) without anyone having to find the link again.
const KEY = 'herda.pendingJoin'
const MAX_AGE_MS = 2 * 24 * 60 * 60 * 1000

export function rememberJoin(code: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ code, at: Date.now() }))
  } catch {
    // Private mode etc.: the ?next= redirect still covers the same-tab case.
  }
}

export function pendingJoin(): string | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const { code, at } = JSON.parse(raw) as { code?: unknown; at?: unknown }
    if (typeof code !== 'string' || typeof at !== 'number' || Date.now() - at > MAX_AGE_MS) {
      localStorage.removeItem(KEY)
      return null
    }
    return code
  } catch {
    return null
  }
}

export function forgetJoin() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // ignore
  }
}
