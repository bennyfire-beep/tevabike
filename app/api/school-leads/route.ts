import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// ============================================================
// נתיב: app/api/school-leads/route.ts
// פנייה מעמוד /schools ("טבע בייק בבית הספר"): שם, בית ספר, תפקיד, טלפון,
// הודעה. נשמר ב-school_leads (service role) ובני מקבל מייל התראה.
// ============================================================

export const dynamic = 'force-dynamic'

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const clip = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n)

async function notifyBenny(r: { full_name: string; school: string; role: string; phone: string; message: string }) {
  const key = process.env.RESEND_API_KEY
  if (!key) return // not configured — the enquiry is already saved
  const row = (label: string, value: string) =>
    value ? `<tr><td style="padding:6px 12px;font-weight:700">${label}</td><td style="padding:6px 12px">${esc(value)}</td></tr>` : ''
  try {
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: 'Teva Bike <leads@mail.tevabike.com>',
        to: ['bennyfire@gmail.com'],
        subject: `🏫 פנייה מבית ספר — ${r.school} (${r.full_name})`,
        html: `<div dir="rtl" style="font-family:Arial,sans-serif">
          <h2 style="margin:0 0 12px">🏫 פנייה חדשה מעמוד בתי הספר</h2>
          <table style="border-collapse:collapse;font-size:15px">
            ${row('שם', r.full_name)}${row('בית ספר', r.school)}${row('תפקיד', r.role)}${row('טלפון', r.phone)}${row('הודעה', r.message)}
          </table>
        </div>`,
      }),
    })
  } catch (e) {
    console.error('[school-leads] notification failed (enquiry was still saved):', e)
  }
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'בקשה לא תקינה' }, { status: 400 })
  }

  // Honeypot: real visitors never see or fill this field.
  if (clip(body.website, 200)) return NextResponse.json({ ok: true })

  const full_name = clip(body.full_name, 80)
  const school = clip(body.school, 120)
  const role = clip(body.role, 80)
  const phone = clip(body.phone, 20)
  const message = clip(body.message, 1000)

  if (!full_name) return NextResponse.json({ error: 'חסר שם' }, { status: 400 })
  if (!school) return NextResponse.json({ error: 'חסר שם בית הספר' }, { status: 400 })
  if (phone.replace(/\D/g, '').length < 9) return NextResponse.json({ error: 'מספר טלפון לא תקין' }, { status: 400 })

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return NextResponse.json({ error: 'שגיאת שרת' }, { status: 500 })
  const db = createClient(url, key, { auth: { persistSession: false } })

  const { error } = await db.from('school_leads').insert({
    full_name, school, role: role || null, phone, message: message || null,
    utm_source: clip(body.utm_source, 100) || null,
    utm_medium: clip(body.utm_medium, 100) || null,
    utm_campaign: clip(body.utm_campaign, 100) || null,
  })
  if (error) {
    console.error('[school-leads] insert failed:', error)
    return NextResponse.json({ error: 'השמירה נכשלה, נסו שוב או כתבו לנו בוואטסאפ' }, { status: 500 })
  }

  await notifyBenny({ full_name, school, role, phone, message })
  return NextResponse.json({ ok: true })
}
