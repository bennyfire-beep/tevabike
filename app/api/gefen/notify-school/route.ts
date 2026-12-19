import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { FROM, BENNY_EMAIL } from '@/lib/shop-order-email'
import { isGefenUser, canonicalGefenSchool, gefenLessonLabel } from '@/lib/gefen-access'
import { GEFEN_SCHOOL_CONTACTS } from '@/lib/gefen-school-contacts'

// POST { sessionId } — called right after a גפן lesson is saved (instructor
// tab and coordinator form, via notifyGefenSchool in lib/gefen-access.ts).
// If the lesson's school has contacts in lib/gefen-school-contacts.ts
// (currently only אסיף משגב), emails them the attendance: date, time and the
// names of the children present — nothing about pay. Benny gets a bcc.
//
// Once per session: gefen_school_notified_at is claimed atomically before
// sending, so a double click or retry can never email the school twice.

export const dynamic = 'force-dynamic'

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const hhmm = (t: string | null) => (t ?? '').slice(0, 5)

export async function POST(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return NextResponse.json({ error: 'server_misconfigured' }, { status: 500 })
  const db = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })

  // Only the people who may file גפן reports can trigger the school email.
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim()
  if (!token) return NextResponse.json({ error: 'לא מחובר' }, { status: 401 })
  const { data: caller } = await db.auth.getUser(token)
  if (!caller?.user || !isGefenUser(caller.user.email)) {
    return NextResponse.json({ error: 'אין הרשאה' }, { status: 403 })
  }

  const body = await req.json().catch(() => ({})) as { sessionId?: string }
  const sessionId = typeof body.sessionId === 'string' ? body.sessionId : ''
  if (!/^[0-9a-f-]{36}$/i.test(sessionId)) return NextResponse.json({ error: 'bad_session' }, { status: 400 })

  const { data: s, error } = await db
    .from('class_sessions')
    .select('id, is_gefen, branch, session_date, start_time, end_time, duration, gefen_children, gefen_school_notified_at')
    .eq('id', sessionId)
    .single()
  if (error || !s) return NextResponse.json({ error: 'not_found' }, { status: 404 })
  if (!s.is_gefen) return NextResponse.json({ skipped: 'not_gefen' })

  const school = canonicalGefenSchool(s.branch)
  const contacts = GEFEN_SCHOOL_CONTACTS[school] ?? []
  if (contacts.length === 0) return NextResponse.json({ skipped: 'no_contacts' })
  const kids = (s.gefen_children ?? []) as string[]
  if (kids.length === 0) return NextResponse.json({ skipped: 'no_children' })
  if (s.gefen_school_notified_at) return NextResponse.json({ skipped: 'already_sent' })

  // Claim before sending so two calls can't both send.
  const { data: claimed } = await db
    .from('class_sessions')
    .update({ gefen_school_notified_at: new Date().toISOString() })
    .eq('id', sessionId)
    .is('gefen_school_notified_at', null)
    .select('id')
  if (!claimed || claimed.length === 0) return NextResponse.json({ skipped: 'already_sent' })

  const d = new Date(`${s.session_date}T12:00:00`)
  const dateLabel = d.toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'Asia/Jerusalem' })
  const time = s.start_time ? `${hhmm(s.start_time)}${s.end_time ? `–${hhmm(s.end_time)}` : ''}` : ''

  const html = `<div dir="rtl" style="font-family:Arial,Helvetica,sans-serif;color:#1a1a1a;max-width:560px">
  <h2 style="margin:0 0 6px">נוכחות — חוג אופניים גפן, טבע בייק</h2>
  <p style="margin:0 0 16px;color:#444;line-height:1.7">
    בית הספר: <b>${esc(school)}</b><br>
    תאריך: <b>${esc(dateLabel)}</b><br>
    ${time ? `שעה: <b>${esc(time)}</b> (${esc(gefenLessonLabel(s.duration))})<br>` : ''}
    נכחו: <b>${kids.length} ילדים</b>
  </p>
  <ol style="margin:0 0 18px;padding-right:22px;line-height:1.9;font-size:15px">
    ${kids.map(k => `<li>${esc(k)}</li>`).join('')}
  </ol>
  <p style="margin-top:22px;color:#666;font-size:13px">נשלח אוטומטית לפי דיווח המדריך · שאלות: בני להט 052-5708084 · טבע בייק</p>
</div>`

  const resendKey = process.env.RESEND_API_KEY
  let ok = false
  if (resendKey) {
    try {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: FROM,
          to: contacts.map(c => c.email),
          bcc: [BENNY_EMAIL],
          reply_to: BENNY_EMAIL,
          subject: `נוכחות גפן אופניים — ${school} — ${s.session_date.split('-').reverse().join('/')}${time ? ` ${hhmm(s.start_time)}` : ''}`,
          html,
        }),
      })
      ok = r.ok
      if (!ok) console.error('[gefen/notify-school] resend', r.status, await r.text().catch(() => ''))
    } catch (e) {
      console.error('[gefen/notify-school] resend threw', e)
    }
  }

  if (!ok) {
    // Release the claim so a later retry can send.
    await db.from('class_sessions').update({ gefen_school_notified_at: null }).eq('id', sessionId)
    return NextResponse.json({ sent: false, error: 'mail_failed' }, { status: 502 })
  }
  return NextResponse.json({ sent: true, to: contacts.length })
}
