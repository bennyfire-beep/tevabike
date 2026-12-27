// A small per-visitor brake for public endpoints. In memory, so it counts per
// server instance: it slows abuse down, it is not a hard limit.

/** Returns a check: true once `key` made `limit` calls within `windowMs`. */
export function throttle(limit: number, windowMs: number) {
  const hits = new Map<string, number[]>()
  return (key: string): boolean => {
    const now = Date.now()
    if (hits.size > 5000) hits.clear()
    const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs)
    if (recent.length >= limit) return true
    hits.set(key, [...recent, now])
    return false
  }
}

export const clientIp = (req: Request) => req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown'
