import { NextRequest, NextResponse } from 'next/server'
import { DATE_LABEL, EDITION, REGISTRATION_OPEN, VOLUNTEERS_TABLE } from '@/lib/open-session'
import { admin } from '@/lib/open-session-server'

// ============================================================
// נתיב: app/api/open-session/volunteer/route.ts
// הורה מתנדב/ת ל-Open Session & Burger: שם וטלפון (וילד/ה ותחום עזרה אם
// רוצים). בלי תשלום. נשמר ב-open_session_volunteers ובני מקבל מייל.
// "website" הוא שדה מלכודת לבוטים: מוסתר מבני אדם, ואם מולא, לא נשמר כלום.
// ============================================================

export const dynamic = 'force-dynamic'

const str = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max)
const bad = (error: string) => NextResponse.json({ error }, { status: 400 })
const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

export async function POST(req: NextRequest) {
  if (!REGISTRATION_OPEN) return bad('ההרשמה עדיין לא נפתחה')

  let body: Record<string, unknown>
  try { body = await req.json() } catch { return bad('בקשה לא תקינה') }
  if (str(body.website, 200)) return NextResponse.json({ ok: true })

  const parent_name = str(body.parent_name, 120)
  const parent_phone = str(body.parent_phone, 20)
  const rider_name = str(body.rider_name, 120) || null
  const note = str(body.note, 500) || null
  if (!parent_name) return bad('חסר שם')
  if (parent_phone.replace(/\D/g, '').length < 9) return bad('מספר הטלפון לא תקין')

  const { error } = await admin().from(VOLUNTEERS_TABLE).insert({ edition: EDITION, parent_name, parent_phone, rider_name, note })
  if (error) {
    console.error('[open-session/volunteer] insert failed:', error.message)
    return NextResponse.json({ error: 'לא הצלחנו לשמור. נסו שוב.' }, { status: 500 })
  }

  const key = process.env.RESEND_API_KEY
  if (key) {
    const rows: [string, string][] = [
      ['שם', parent_name], ['טלפון', parent_phone], ['ילד/ה', rider_name ?? '—'], ['במה אפשר לעזור', note ?? '—'],
    ]
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: 'Teva Bike <leads@mail.tevabike.com>',
        to: ['bennyfire@gmail.com'],
        subject: `Open Session: הורה מתנדב/ת, ${parent_name}`,
        html: `<div dir="rtl" style="font-family:Arial,sans-serif">
          <h2 style="margin:0 0 12px">🙌 הורה מתנדב/ת: Open Session &amp; Burger, ${esc(DATE_LABEL)}</h2>
          <table style="border-collapse:collapse;font-size:15px">
            ${rows.map(([k, v]) => `<tr><td style="padding:6px 12px;font-weight:700">${esc(k)}</td><td style="padding:6px 12px">${esc(v)}</td></tr>`).join('')}
          </table>
        </div>`,
      }),
    }).catch((e) => console.error('[open-session/volunteer] email failed (row was saved):', e))
  }

  return NextResponse.json({ ok: true })
}
