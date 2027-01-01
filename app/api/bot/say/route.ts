import { NextRequest, NextResponse } from 'next/server'
import { forVoice, MAX_SAY, sayInStudio, studioKey } from '@/lib/bot/studio'
import { clientIp, throttle } from '@/lib/throttle'

// ============================================================
// נתיב: app/api/bot/say/route.ts
// מקריא משפט של הבוט בקול של נמרוד. עולה כסף, ולכן יש מגבלות. בלי מפתח
// הבוט מדבר בקול של הטלפון. הטקסט לא נשמר ולא נרשם.
// ============================================================

export const dynamic = 'force-dynamic'
export const maxDuration = 20

const tooFast = throttle(15, 60_000)
const tooMany = throttle(120, 24 * 60 * 60_000) // about ten spoken registrations for one address in a day
const dayIsFull = throttle(600, 24 * 60 * 60_000)
const no = (status: number) => NextResponse.json({ error: 'no voice' }, { status, headers: { 'Cache-Control': 'no-store' } })

export async function POST(req: NextRequest) {
  const key = studioKey()
  if (!key) return no(404)
  // Only the bot's own page.
  const from = req.headers.get('sec-fetch-site')
  if (from && from !== 'same-origin') return no(403)
  if (Number(req.headers.get('content-length') ?? 0) > 4_000) return no(413)
  const ip = clientIp(req)
  if (tooFast(ip) || tooMany(ip) || dayIsFull('all')) return no(429)
  const body = await req.json().catch(() => null)
  const raw = body?.text
  if (typeof raw !== 'string' || raw.length > MAX_SAY * 3) return no(400)
  // The listening page on a preview plays a sentence also as it was read before the spelling for the voice.
  const before = body?.before === true && process.env.VERCEL_ENV !== 'production'
  const text = before ? raw.replace(/₪\s?([\d,]+)/g, '$1 שקל').replace(/(\d{1,2}:\d{2})–(\d{1,2}:\d{2})/g, '$1 עד $2').slice(0, MAX_SAY) : forVoice(raw)
  if (!/[א-ת]/.test(text)) return no(400)
  const sound = await sayInStudio(text, key)
  if (!sound) return no(503)
  return new Response(new Uint8Array(sound), { headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store' } })
}

/** Is Nimrod's voice on here? */
export async function GET() {
  return NextResponse.json({ on: studioKey() !== null }, { headers: { 'Cache-Control': 'no-store' } })
}
