const WINDOW_MS = 60_000
const MAX_REQUESTS = 10

interface RateLimitEntry {
  readonly count: number
  readonly resetAt: number
}

const store = new Map<string, RateLimitEntry>()

// Periodically clean up expired entries
setInterval(() => {
  const now = Date.now()
  for (const [key, entry] of store) {
    if (now > entry.resetAt) {
      store.delete(key)
    }
  }
}, WINDOW_MS)

export function checkRateLimit(ip: string): { allowed: boolean; remaining: number } {
  const now = Date.now()
  const entry = store.get(ip)

  if (!entry || now > entry.resetAt) {
    store.set(ip, { count: 1, resetAt: now + WINDOW_MS })
    return { allowed: true, remaining: MAX_REQUESTS - 1 }
  }

  if (entry.count >= MAX_REQUESTS) {
    return { allowed: false, remaining: 0 }
  }

  store.set(ip, { count: entry.count + 1, resetAt: entry.resetAt })
  return { allowed: true, remaining: MAX_REQUESTS - entry.count - 1 }
}
