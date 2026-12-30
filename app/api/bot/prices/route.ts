import { NextRequest, NextResponse } from 'next/server'
import { FORMS } from '@/lib/bot/forms'

// ============================================================
// נתיב: app/api/bot/prices/route.ts
// המחיר של פעילות, כמו שהאתר מציג אותו לכולם. נקרא מהכתובת הציבורית של
// האתר (app/api/paid-events), בלי גישה למסד הנתונים. הסכום לחיוב נקבע בשרת
// של הפעילות עצמה ולא כאן.
// ============================================================

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get('slug')
  if (!slug || !FORMS.some((f) => f.slug === slug)) return NextResponse.json({ error: 'not found' }, { status: 404 })
  try {
    const res = await fetch(`https://www.tevabike.com/api/paid-events/${slug}`, { signal: AbortSignal.timeout(5000), next: { revalidate: 60 } })
    const d = await res.json()
    const list: { key?: unknown; price?: unknown }[] = Array.isArray(d?.prices) ? d.prices : []
    const prices = Object.fromEntries(list.flatMap((p) => (typeof p.key === 'string' && Number(p.price) > 0 ? [[p.key, Number(p.price)]] : [])))
    return NextResponse.json({ prices }, { headers: { 'Cache-Control': 'public, s-maxage=60' } })
  } catch (e) {
    console.error('[bot/prices] read failed:', slug, (e as Error).name)
    return NextResponse.json({ prices: {} }, { status: 502 })
  }
}
