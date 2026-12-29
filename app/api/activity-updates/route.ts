import { NextRequest, NextResponse } from 'next/server'
import { bySecret, confirm, isLive, stop, subscribe } from '@/lib/activity-updates-server'
import { adminDb } from '@/lib/admin-api'
import { isFeed } from '@/lib/calendar-feed'
import { clientIp, throttle } from '@/lib/throttle'

// Activities in the calendar by mail (components/CalendarPopup.tsx, /calendar/updates).
//   POST { email, audience, consent }          → saves and sends the first mail
//   POST { key, action: 'confirm', audience }  → confirms or changes the choice
//   POST { key, action: 'stop' }, or ?key=…&stop=1 from the mail app's own button → stops

export const dynamic = 'force-dynamic'
export const maxDuration = 30

const tooMany = throttle(6, 60 * 60 * 1000)
const fail = (error: string, status: number) => NextResponse.json({ ok: false, error }, { status })

export async function POST(req: NextRequest) {
  const db = adminDb()
  const url = req.nextUrl.searchParams
  try {
    if (url.get('stop') === '1') {
      const s = db && isLive() ? await bySecret(db, url.get('key') ?? '') : null
      if (db && s) await stop(db, s)
      return NextResponse.json({ ok: true })
    }

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
    if (!body) return fail('בקשה לא תקינה', 400)

    if (body.action === 'stop' || body.action === 'confirm') {
      if (!db || !isLive()) return fail('זו תצוגה. באתר עצמו זה יעבוד.', 503)
      const s = await bySecret(db, String(body.key ?? ''))
      if (!s) return fail('הקישור לא תקין. אפשר להירשם שוב באתר.', 404)
      if (body.action === 'stop') await stop(db, s)
      else await confirm(db, s, isFeed(body.audience) ? body.audience : s.audience)
      return NextResponse.json({ ok: true })
    }

    const email = String(body.email ?? '').trim().toLowerCase()
    if (email.length > 200 || !/^[^\s@<>"',;:]+@[^\s@<>"',;:]+\.[^\s@<>"',;:]+$/.test(email)) return fail('כתובת המייל לא נראית תקינה.', 400)
    if (!isFeed(body.audience)) return fail('צריך לבחור מי רוכב.', 400)
    if (body.consent !== true) return fail('צריך לאשר קבלת מיילים.', 400)
    if (!isLive()) return NextResponse.json({ ok: true, preview: true })
    if (tooMany(clientIp(req))) return fail('יותר מדי ניסיונות. נסו שוב בעוד שעה.', 429)
    if (!db || !(await subscribe(db, email, body.audience))) return fail('המייל לא נשלח. נסו שוב עוד מעט.', 502)
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('[activity-updates]', e instanceof Error ? e.message : e)
    return fail('משהו השתבש. נסו שוב עוד מעט.', 500)
  }
}
