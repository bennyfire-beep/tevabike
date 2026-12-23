// app/api/cancel-request/route.ts — "ביטול עסקה" for activities (/cancel).
//
// Records the request with its time and alerts Benny. It never moves money:
// the refund is made by hand in Arbox / iCredit. Store orders have their own
// form (/shop/cancel).
//
// Saved in shop_cancellation_requests, the table the coordinator's cancellation
// screen already reads, so no new table is needed. The activity goes into
// order_reference; the email, the registration date and the free text go into
// reason_details, because the table has no columns for them.
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { CANCEL_ACTIVITIES } from '@/lib/cancellation'

export const dynamic = 'force-dynamic'

const FROM = 'טבע בייק <info@mail.tevabike.com>'
const ALERT_TO = 'bennyfire@gmail.com'

const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

async function alertStaff(rows: [string, string][], name: string) {
  const key = process.env.RESEND_API_KEY
  if (!key) return console.error('[cancel-request] RESEND_API_KEY missing, alert not sent')
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: FROM,
        to: ALERT_TO,
        subject: `בקשת ביטול עסקה: ${name}`,
        html: `<div dir="rtl" style="font-family:Arial,sans-serif;line-height:1.7">
          <h2 style="margin:0 0 12px">בקשת ביטול עסקה</h2>
          ${rows.map(([k, v]) => `<p style="margin:0 0 6px"><b>${k}:</b> ${esc(v)}</p>`).join('')}
          <p style="margin:16px 0 0">לפי החוק, אם הביטול בזמן צריך להחזיר את הכסף תוך 14 יום מהיום. הזיכוי נעשה ידנית.</p>
        </div>`,
      }),
    })
    if (!res.ok) console.error('[cancel-request] Resend refused:', res.status)
  } catch (e) {
    console.error('[cancel-request] alert failed:', (e as Error).message)
  }
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'בקשה לא תקינה' }, { status: 400 })
  }
  // Honeypot: people never see this field.
  if (clean(body.website, 100)) return NextResponse.json({ ok: true })

  const name = clean(body.name, 100)
  const phone = clean(body.phone, 30)
  const email = clean(body.email, 150)
  const activity = clean(body.activity, 60)
  const registered = clean(body.registered, 10)
  const details = clean(body.details, 700)

  if (!name || phone.replace(/\D/g, '').length < 9) {
    return NextResponse.json({ error: 'צריך שם מלא ומספר טלפון תקין' }, { status: 400 })
  }
  if (!CANCEL_ACTIVITIES.includes(activity)) {
    return NextResponse.json({ error: 'בחרו מה לבטל' }, { status: 400 })
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceKey) return NextResponse.json({ error: 'שגיאת שרת' }, { status: 500 })

  const { data, error } = await createClient(url, serviceKey, { auth: { persistSession: false } })
    .from('shop_cancellation_requests')
    .insert({
      customer_name: name,
      customer_phone: phone,
      order_reference: `פעילות: ${activity}`,
      reason: 'other',
      reason_details: [email && `מייל: ${email}`, registered && `תאריך ההרשמה: ${registered}`, details]
        .filter(Boolean)
        .join('\n') || null,
    })
    .select('id, created_at')
    .single()

  if (error || !data) {
    console.error('[cancel-request] insert failed:', error?.message)
    return NextResponse.json({ error: 'הבקשה לא נשמרה' }, { status: 500 })
  }

  await alertStaff(
    [
      ['שם', name],
      ['טלפון', phone],
      ['מייל', email || '—'],
      ['מה לבטל', activity],
      ['תאריך ההרשמה', registered || '—'],
      ['פרטים', details || '—'],
      ['מספר הבקשה', String(data.id).slice(0, 8)],
    ],
    name,
  )

  return NextResponse.json({ ok: true, reference: String(data.id).slice(0, 8) })
}
