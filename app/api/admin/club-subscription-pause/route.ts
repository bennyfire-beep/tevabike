import { NextRequest, NextResponse } from 'next/server'
import { adminDb } from '@/lib/admin-api'
import { isBillingAdmin } from '@/lib/salary-access'
import { ICREDIT_API } from '@/lib/club-payment-server'

// ============================================================
// נתיב: app/api/admin/club-subscription-pause/route.ts
// עצירה / חידוש / שינוי יום חיוב בהוראת קבע של חוג — לבני, שיר וטל בלבד
// (BILLING_ADMINS ב-lib/salary-access.ts).
//
// POST { id, action: 'pause' | 'resume' }
// POST { id, action: 'day', day: 1–28 } — move the monthly charge to another
//      day of the month (a customer asked to be charged on the 21st, say).
// Calls iCredit's RecurringSaleUpdate with IsActive false/true on the
// subscription's RecurringId, and only if iCredit answers Status 0 marks
// the row 'paused' / 'active'. Cancelling for good (RecurringSaleCancel) is
// left to Benny by hand in iCredit, on purpose.
// ============================================================

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const db = adminDb()
  if (!db) return NextResponse.json({ ok: false, error: 'השרת לא מוגדר' }, { status: 500 })

  const auth = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim()
  if (!auth) return NextResponse.json({ ok: false, error: 'לא מחובר' }, { status: 401 })
  const { data: caller, error: authErr } = await db.auth.getUser(auth)
  if (authErr || !caller?.user) return NextResponse.json({ ok: false, error: 'ההזדהות נכשלה, התחבר מחדש' }, { status: 401 })
  if (!isBillingAdmin(caller.user.email)) return NextResponse.json({ ok: false, error: 'רק בני, שיר וטל יכולים לשנות חיוב' }, { status: 403 })

  const token = process.env.ICREDIT_RECURRING_TOKEN
  if (!token) return NextResponse.json({ ok: false, error: 'ICREDIT_RECURRING_TOKEN לא מוגדר' }, { status: 503 })

  const body = await req.json().catch(() => ({}))
  const id = String(body.id ?? '')
  const action = body.action === 'resume' ? 'resume' : body.action === 'pause' ? 'pause' : body.action === 'day' ? 'day' : null
  const day = Number(body.day)
  if (!id || !action) return NextResponse.json({ ok: false, error: 'בקשה לא תקינה' }, { status: 400 })
  if (action === 'day' && !(Number.isInteger(day) && day >= 1 && day <= 28)) {
    return NextResponse.json({ ok: false, error: 'יום החיוב חייב להיות בין 1 ל-28' }, { status: 400 })
  }

  const { data: sub } = await db.from('club_subscriptions').select('id, status, icredit_recurring_id').eq('id', id).maybeSingle()
  if (!sub) return NextResponse.json({ ok: false, error: 'לא נמצא' }, { status: 404 })
  if (!sub.icredit_recurring_id) {
    return NextResponse.json({ ok: false, error: 'אין מזהה הוראת קבע מ-iCredit לשורה הזו. לעצור ידנית ב-iCredit.' }, { status: 409 })
  }
  if (action === 'pause' && sub.status !== 'active') return NextResponse.json({ ok: false, error: 'אפשר לעצור רק הוראת קבע פעילה' }, { status: 409 })
  if (action === 'resume' && sub.status !== 'paused') return NextResponse.json({ ok: false, error: 'אפשר לחדש רק הוראת קבע שנעצרה' }, { status: 409 })
  if (action === 'day' && sub.status !== 'active' && sub.status !== 'paused') {
    return NextResponse.json({ ok: false, error: 'אפשר לשנות יום חיוב רק להוראת קבע פעילה או עצורה' }, { status: 409 })
  }

  let result: { Status?: number; client_message?: string | null; debug_message?: string | null } = {}
  try {
    const res = await fetch(`${ICREDIT_API}/RecurringSaleUpdate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        GroupPrivateToken: token,
        RecurringSaleId: sub.icredit_recurring_id,
        ...(action === 'day' ? { RecurringDay: day } : { IsActive: action === 'resume' }),
      }),
      cache: 'no-store',
    })
    result = await res.json()
  } catch (e) {
    console.error('[club-subscription-pause] iCredit call failed:', e)
    return NextResponse.json({ ok: false, error: 'iCredit לא ענה. נסה שוב או עצור ידנית ב-iCredit.' }, { status: 502 })
  }
  if (result.Status !== 0) {
    console.error('[club-subscription-pause] iCredit refused:', result)
    return NextResponse.json(
      { ok: false, error: `iCredit סירב (${result.Status ?? '?'}): ${result.client_message || result.debug_message || 'בלי הסבר'}. לעצור ידנית ב-iCredit.` },
      { status: 502 }
    )
  }

  const update = action === 'day'
    ? { charge_day: day }
    : action === 'pause'
      ? { status: 'paused', paused_at: new Date().toISOString() }
      : { status: 'active', paused_at: null }
  await db.from('club_subscriptions').update(update).eq('id', sub.id)
  return NextResponse.json({ ok: true })
}
