import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { BENNY_EMAIL, sendEmail } from '@/lib/shop-order-email'
import { GEFEN_HOURLY_RATE } from '@/lib/attendance'
import { gefenRateFor, gefenLessonLabel, canonicalGefenSchool, GEFEN_SCHOOLS, GEFEN_LESSON_MINUTES } from '@/lib/gefen-access'

// דוח גפן חודשי — רץ ב-1 לכל חודש דרך Vercel Cron (vercel.json) ושולח לבני
// את כל דיווחי הגפן של החודש שעבר, מקובצים לפי בית ספר: תאריך, מדריך, שעות
// לימוד (45 דק׳ כל אחת), שמות הילדים שנכחו, וסכום (₪90 לשעת לימוד; בני —
// ללא תשלום). בסוף: סיכום לפי מדריך.
//
// ידני: ?month=2026-12 לחודש מסוים, ?dry=1 מחזיר את ה-HTML בלי לשלוח.
// Authorization: Bearer CRON_SECRET (Vercel Cron שולח אותו אוטומטית).

export const dynamic = 'force-dynamic'
export const maxDuration = 30

type Row = {
  id: string
  session_date: string
  branch: string | null
  duration: number | null
  gefen_children: string[] | null
  instructor_id: string | null
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const ils = (n: number) => `₪${n.toLocaleString('he-IL')}`
const fmtDate = (d: string) => d.split('-').reverse().join('/')
/** 45-minute units → "6 ש׳ 45 דק׳" */
const fmtMinutes = (units: number) => {
  const mins = Math.round(units * GEFEN_LESSON_MINUTES)
  const h = Math.floor(mins / 60), m = mins % 60
  return [h ? `${h} ש׳` : '', m ? `${m} דק׳` : ''].filter(Boolean).join(' ') || '0'
}

/** Previous calendar month in Israel time, as YYYY-MM. */
function lastMonth() {
  const [y, m] = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }).split('-').map(Number)
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
}

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 })
  }

  const month = req.nextUrl.searchParams.get('month') ?? lastMonth()
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return NextResponse.json({ ok: false, error: 'bad_month' }, { status: 400 })
  const dry = req.nextUrl.searchParams.get('dry') === '1'

  const [y, m] = month.split('-').map(Number)
  const from = `${month}-01`
  const to = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`

  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  })
  const [{ data, error }, { data: roles }] = await Promise.all([
    db.from('class_sessions')
      .select('id, session_date, branch, duration, gefen_children, instructor_id')
      .eq('is_gefen', true)
      .gte('session_date', from)
      .lt('session_date', to)
      .order('session_date'),
    db.from('admin_roles').select('id, name').eq('role', 'instructor'),
  ])
  if (error) {
    console.error('[gefen-monthly-report] select failed:', error)
    return NextResponse.json({ ok: false }, { status: 500 })
  }
  const rows = (data ?? []) as Row[]
  const nameOf = new Map((roles ?? []).map(r => [r.id as string, r.name as string]))

  // Group by school (case/space-insensitive key, first spelling wins for display).
  type Line = Row & { instructor: string; units: number; pay: number; kids: string[] }
  const schools = new Map<string, { name: string; lines: Line[] }>()
  const byInstructor = new Map<string, { units: number; pay: number; sessions: number }>()
  for (const r of rows) {
    const instructor = (r.instructor_id && nameOf.get(r.instructor_id)) || 'מדריך לא ידוע'
    const units = Number(r.duration) || 0
    const pay = units * gefenRateFor(instructor)
    const kids = r.gefen_children ?? []
    // New reports carry a name from GEFEN_SCHOOLS; older free-text ones
    // ("בית ספר מעיינות כברי") are mapped onto the list.
    const school = canonicalGefenSchool(r.branch) || 'ללא שם בית ספר'
    const key = school
    if (!schools.has(key)) schools.set(key, { name: school, lines: [] })
    schools.get(key)!.lines.push({ ...r, instructor, units, pay, kids })
    const t = byInstructor.get(instructor) ?? { units: 0, pay: 0, sessions: 0 }
    t.units += units; t.pay += pay; t.sessions += 1
    byInstructor.set(instructor, t)
  }

  const totalUnits = rows.reduce((s, r) => s + (Number(r.duration) || 0), 0)
  const totalPay = [...byInstructor.values()].reduce((s, t) => s + t.pay, 0)
  const totalKidVisits = rows.reduce((s, r) => s + (r.gefen_children?.length ?? 0), 0)
  const monthLabel = new Date(y, m - 1, 1).toLocaleDateString('he-IL', { month: 'long', year: 'numeric' })

  const td = 'padding:6px 8px;border-bottom:1px solid #eee;vertical-align:top'
  const th = `${td};text-align:right;background:#f5f5f5`
  const schoolBlocks = [...schools.values()]
    // Same order as the school list; anything unrecognised goes last.
    .sort((a, b) => {
      const ia = (GEFEN_SCHOOLS as readonly string[]).indexOf(a.name), ib = (GEFEN_SCHOOLS as readonly string[]).indexOf(b.name)
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.name.localeCompare(b.name, 'he')
    })
    .map(({ name, lines }) => {
      const sUnits = lines.reduce((s, l) => s + l.units, 0)
      const sPay = lines.reduce((s, l) => s + l.pay, 0)
      const body = lines.map(l => `<tr>
        <td style="${td};white-space:nowrap">${fmtDate(l.session_date)}</td>
        <td style="${td};white-space:nowrap">${esc(l.instructor)}</td>
        <td style="${td};text-align:center;white-space:nowrap">${gefenLessonLabel(l.units)}</td>
        <td style="${td}">${l.kids.length ? `<b>${l.kids.length}:</b> ${l.kids.map(esc).join(', ')}` : '<span style="color:#c77">— לא נרשמו שמות (דיווח ישן)</span>'}</td>
        <td style="${td};text-align:left;white-space:nowrap">${l.pay > 0 ? ils(l.pay) : 'ללא תשלום'}</td>
      </tr>`).join('')
      return `<h3 style="margin:22px 0 6px">🏫 ${esc(name)}</h3>
      <table style="border-collapse:collapse;width:100%;font-size:13px">
        <thead><tr><th style="${th}">תאריך</th><th style="${th}">מדריך</th><th style="${th};text-align:center">משך</th><th style="${th}">ילדים שנכחו</th><th style="${th};text-align:left">סכום</th></tr></thead>
        <tbody>${body}
          <tr style="background:#eef7e0"><td style="${td}" colspan="2"><b>סה״כ ${esc(name)}</b> · ${lines.length} מפגשים</td><td style="${td};text-align:center"><b>${fmtMinutes(sUnits)}</b></td><td style="${td}"></td><td style="${td};text-align:left"><b>${ils(sPay)}</b></td></tr>
        </tbody>
      </table>`
    }).join('')

  const instructorRows = [...byInstructor.entries()]
    .sort((a, b) => b[1].pay - a[1].pay)
    .map(([name, t]) => `<tr><td style="${td}">${esc(name)}</td><td style="${td};text-align:center">${t.sessions}</td><td style="${td};text-align:center">${fmtMinutes(t.units)}</td><td style="${td};text-align:left">${t.pay > 0 ? `<b>${ils(t.pay)}</b>` : 'ללא תשלום'}</td></tr>`)
    .join('')

  const html = `<div dir="rtl" style="font-family:Heebo,Arial,sans-serif;padding:20px;max-width:780px">
  <h2 style="margin:0 0 4px">🌱 דוח גפן — ${monthLabel}</h2>
  <p style="color:#555;font-size:13px;margin:0 0 6px">${schools.size} בתי ספר · ${rows.length} שיעורים · ${fmtMinutes(totalUnits)} · ${totalKidVisits} נוכחויות ילדים · לתשלום ${ils(totalPay)}</p>
  <p style="color:#888;font-size:12px;margin:0 0 10px">כל שיעור: 45 דקות = ₪${GEFEN_HOURLY_RATE}, שעה וחצי = ₪${2 * GEFEN_HOURLY_RATE}. בני להט — ללא תשלום.</p>
  ${rows.length ? schoolBlocks : '<p>לא היו דיווחי גפן בחודש הזה.</p>'}
  ${rows.length ? `<h3 style="margin:26px 0 6px">סיכום לפי מדריך</h3>
  <table style="border-collapse:collapse;font-size:13px;min-width:380px">
    <thead><tr><th style="${th}">מדריך</th><th style="${th};text-align:center">שיעורים</th><th style="${th};text-align:center">זמן עבודה</th><th style="${th};text-align:left">לתשלום</th></tr></thead>
    <tbody>${instructorRows}
      <tr style="background:#eef7e0"><td style="${td}"><b>סה״כ</b></td><td style="${td};text-align:center"><b>${rows.length}</b></td><td style="${td};text-align:center"><b>${fmtMinutes(totalUnits)}</b></td><td style="${td};text-align:left"><b>${ils(totalPay)}</b></td></tr>
    </tbody>
  </table>` : ''}
</div>`

  if (dry) return new NextResponse(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })

  const sent = await sendEmail(BENNY_EMAIL, undefined, `🌱 דוח גפן — ${monthLabel} — ${schools.size} בתי ספר, ${ils(totalPay)}`, html)
  return NextResponse.json({ ok: true, month, sessions: rows.length, schools: schools.size, units: totalUnits, pay: totalPay, sent })
}
