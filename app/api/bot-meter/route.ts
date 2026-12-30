import { NextRequest, NextResponse } from 'next/server'
import { adminDb } from '@/lib/admin-api'
import { alertText, type Pace } from '@/lib/bot-meter-mail'
import { DAY_SHARE, VISITOR_A_DAY, budgetUsd } from '@/lib/bot/meter'
import { isSigned } from '@/lib/bot/meter-sign'

// ============================================================
// נתיב: app/api/bot-meter/route.ts
// מד השימוש של הבינה המלאכותית בבוט של הלקוחות. רק הבוט עצמו יכול לקרוא לו,
// והוא מקבל ומחזיר מספרים בלבד. הבוט לא נוגע במסד הנתונים, רק הנתיב הזה.
// ============================================================

export const dynamic = 'force-dynamic'

const no = (status: number) => NextResponse.json({ ok: false }, { status })
const amount = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1 ? v : null)

async function mail(p: Pace, budget: number): Promise<boolean> {
  const key = process.env.RESEND_API_KEY
  if (!key) return false
  const { subject, lines } = alertText(p, budget)
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        from: 'Teva Bike <leads@mail.tevabike.com>', to: ['bennyfire@gmail.com'], subject,
        html: `<div dir="rtl" style="font-family:Arial,sans-serif;font-size:16px;line-height:1.6"><h2 style="color:#7c3aed;margin:0 0 12px">${subject}</h2>${lines.map((l) => `<p style="margin:0 0 8px">${l}</p>`).join('')}</div>`,
      }),
    })
    return res.ok
  } catch { return false }
}

export async function POST(req: NextRequest) {
  const key = process.env.BOT_ANTHROPIC_API_KEY
  const raw = await req.text()
  if (!key || raw.length > 500 || !isSigned(key, raw, req.headers)) return no(401)
  const db = adminDb()
  if (!db) return no(503)
  const b = JSON.parse(raw) as Record<string, unknown>
  const budget = budgetUsd()

  if (b.do === 'reserve') {
    const hold = amount(b.hold)
    if (hold === null || typeof b.visitor !== 'string') return no(400)
    const { data, error } = await db.rpc('bot_ai_reserve', { p_visitor: b.visitor, p_hold: hold, p_budget: budget, p_day: budget * DAY_SHARE, p_visitor_max: VISITOR_A_DAY })
    if (error) { console.error('[bot-meter] reserve failed:', error.message); return no(503) }
    return NextResponse.json(data)
  }
  if (b.do === 'settle') {
    const usd = amount(b.usd)
    if (usd === null || typeof b.id !== 'string') return no(400)
    const { data, error } = await db.rpc('bot_ai_settle', { p_id: b.id, p_usd: usd, p_budget: budget })
    if (error) { console.error('[bot-meter] settle failed:', error.message); return no(503) }
    // A mail that did not go out is tried again at the next answer.
    if (data?.alert && !(await mail(data as Pace, budget))) {
      console.error('[bot-meter] the 80% mail did not go out')
      await db.from('bot_ai_alerts').delete().eq('budget', budget)
    }
    return NextResponse.json({ ok: data?.ok === true })
  }
  return no(400)
}
