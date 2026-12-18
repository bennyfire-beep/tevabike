import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { EVENT_SLUG, TRIP_DATES, TRIP_TITLE } from '@/lib/darom-2027'
import { getPaidEvent } from '@/lib/paid-events'

// ============================================================
// נתיב: app/api/admin/darom-2027-message/route.ts
// שליחת מייל מהמסך /admin/coordinator/darom-2027 לנרשמים שנבחרו.
// רק רכז או אדמין מחובר. הנמענים נטענים כאן מהטבלה לפי מזהים, כך שאי אפשר
// לשלוח דרך הנתיב הזה לכתובת שלא שייכת לנרשם.
// כפתור הקבוצה בוואטסאפ מצורף רק לנרשמים ששילמו (status = paid).
// ============================================================

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const FROM = 'טבע בייק <info@mail.tevabike.com>'
const TABLE = 'darom_2027_registrations'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type Db = ReturnType<typeof createClient>
type Reg = { id: string; first_name: string; last_name: string; email: string; status: string }

function admin(): Db | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })
}

async function guard(req: NextRequest, db: Db) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim()
  if (!token) return NextResponse.json({ ok: false, error: 'לא מחובר' }, { status: 401 })
  const { data: caller, error } = await db.auth.getUser(token)
  if (error || !caller?.user) return NextResponse.json({ ok: false, error: 'ההזדהות נכשלה, התחבר מחדש' }, { status: 401 })
  const { data: roleRows } = await db.from('admin_roles').select('role').eq('user_id', caller.user.id)
  const roles = ((roleRows ?? []) as Array<{ role?: string }>).map((r) => r.role)
  if (!roles.some((r) => r === 'coordinator' || r === 'admin'))
    return NextResponse.json({ ok: false, error: 'אין לך הרשאה לשלוח הודעות' }, { status: 403 })
  return null
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function html(firstName: string, subject: string, message: string, groupUrl: string | null) {
  const paragraphs = esc(message)
    .split(/\n\s*\n/)
    .map((p) => `<p style="line-height:1.8;margin:0 0 14px">${p.replace(/\n/g, '<br>')}</p>`)
    .join('')
  const group = groupUrl
    ? `<p style="margin:22px 0"><a href="${esc(groupUrl)}" style="background:#1FA855;color:#fff;padding:12px 24px;border-radius:10px;text-decoration:none;font-weight:700;display:inline-block">לקבוצת הוואטסאפ של הטיול</a></p>`
    : ''
  return `<div dir="rtl" style="font-family:Arial,Helvetica,sans-serif;color:#1a1a1a;max-width:600px">
    <h2 style="margin:0 0 4px">${esc(subject)}</h2>
    <p style="margin:0 0 20px;color:#555">${esc(TRIP_TITLE)} · ${esc(TRIP_DATES)}</p>
    ${firstName ? `<p style="margin:0 0 14px">היי ${esc(firstName)},</p>` : ''}
    ${paragraphs}
    ${group}
    <p style="margin-top:26px;color:#666;font-size:13px">שאלות? בני 052-5708084 · טבע בייק</p>
  </div>`
}

async function sendEmail(to: string, subject: string, body: string) {
  const key = process.env.RESEND_API_KEY
  if (!key) return false
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: FROM, to: [to], subject, html: body }),
    })
    if (!res.ok) console.error('[darom-2027-message] resend failed:', res.status, await res.text())
    return res.ok
  } catch (e) {
    console.error('[darom-2027-message] resend error:', e)
    return false
  }
}

export async function POST(req: NextRequest) {
  const db = admin()
  if (!db) return NextResponse.json({ ok: false, error: 'השרת לא מוגדר נכון' }, { status: 500 })
  const denied = await guard(req, db)
  if (denied) return denied

  let body: { subject?: string; message?: string; ids?: unknown; includeGroup?: boolean; testTo?: string }
  try { body = await req.json() } catch { return NextResponse.json({ ok: false, error: 'בקשה לא תקינה' }, { status: 400 }) }

  const subject = (body.subject ?? '').trim().slice(0, 200)
  const message = (body.message ?? '').trim().slice(0, 10000)
  const ids = Array.isArray(body.ids) ? body.ids.filter((x): x is string => typeof x === 'string' && UUID.test(x)) : []
  if (!subject) return NextResponse.json({ ok: false, error: 'חסרה כותרת' }, { status: 400 })
  if (message.length < 5) return NextResponse.json({ ok: false, error: 'ההודעה קצרה מדי' }, { status: 400 })
  if (ids.length === 0) return NextResponse.json({ ok: false, error: 'לא נבחרו נמענים' }, { status: 400 })

  const groupUrl = body.includeGroup ? (await getPaidEvent(EVENT_SLUG))?.whatsapp_group_url ?? null : null

  const { data, error } = await db.from(TABLE).select('id, first_name, last_name, email, status').in('id', ids)
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 })
  const regs = ((data ?? []) as Reg[]).filter((r) => r.status !== 'cancelled')
  if (regs.length === 0) return NextResponse.json({ ok: false, error: 'אין נמענים' }, { status: 400 })

  // Test: one copy to the coordinator, nothing to riders. Shown as a paid rider would see it.
  const testTo = (body.testTo ?? '').trim()
  if (testTo) {
    const ok = await sendEmail(testTo, `[בדיקה] ${subject}`, html(regs[0].first_name, subject, message, groupUrl))
    return NextResponse.json({ ok, test: true, sent: ok ? 1 : 0 })
  }

  let sent = 0
  const failed: string[] = []
  for (const r of regs) {
    // Group link only to riders who paid.
    const ok = await sendEmail(r.email, subject, html(r.first_name, subject, message, r.status === 'paid' ? groupUrl : null))
    if (ok) sent++
    else failed.push(`${r.first_name} ${r.last_name} (${r.email})`)
  }
  return NextResponse.json({ ok: true, sent, total: regs.length, failed })
}
