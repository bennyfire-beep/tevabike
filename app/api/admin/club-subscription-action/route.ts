import { NextRequest, NextResponse } from 'next/server'
import { adminDb } from '@/lib/admin-api'
import { isBillingAdmin } from '@/lib/salary-access'
import { ICREDIT_API } from '@/lib/club-payment-server'

// ============================================================
// נתיב: app/api/admin/club-subscription-action/route.ts
// כל השינויים בהוראת קבע של חוג, מתוך /admin/coordinator/subscriptions —
// לבני, שיר וטל בלבד (BILLING_ADMINS ב-lib/salary-access.ts).
//
// POST { id, action, ... }
//   pause            → iCredit RecurringSaleUpdate IsActive=false
//   resume           → iCredit RecurringSaleUpdate IsActive=true
//   day, day: 1–28   → iCredit RecurringSaleUpdate RecurringDay
//   amount, amount, label → iCredit RecurringSaleUpdateItems (e.g. the kid
//                      moved from once to twice a week; applies to the
//                      charges still to come, not to past ones)
//   cancel           → iCredit RecurringSaleCancel — final, no more charges
//
// The row here changes only after iCredit answers Status 0, so the screen
// never shows a change iCredit did not make. Refunds (זיכוי) are NOT done
// here: Benny does them by hand in iCredit.
// ============================================================

export const dynamic = 'force-dynamic'

type Action = 'pause' | 'resume' | 'day' | 'amount' | 'cancel'
const ACTIONS: Action[] = ['pause', 'resume', 'day', 'amount', 'cancel']
const LIVE = ['active', 'paused']

export async function POST(req: NextRequest) {
  const db = adminDb()
  if (!db) return NextResponse.json({ ok: false, error: 'השרת לא מוגדר' }, { status: 500 })

  const auth = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim()
  if (!auth) return NextResponse.json({ ok: false, error: 'לא מחובר' }, { status: 401 })
  const { data: caller, error: authErr } = await db.auth.getUser(auth)
  if (authErr || !caller?.user) return NextResponse.json({ ok: false, error: 'ההזדהות נכשלה, התחבר מחדש' }, { status: 401 })
  if (!isBillingAdmin(caller.user.email)) {
    return NextResponse.json({ ok: false, error: 'רק בני, שיר וטל יכולים לשנות חיוב' }, { status: 403 })
  }

  const token = process.env.ICREDIT_RECURRING_TOKEN
  if (!token) return NextResponse.json({ ok: false, error: 'ICREDIT_RECURRING_TOKEN לא מוגדר' }, { status: 503 })

  const body = await req.json().catch(() => ({}))
  const id = String(body.id ?? '')
  const action = ACTIONS.find((a) => a === body.action)
  if (!id || !action) return NextResponse.json({ ok: false, error: 'בקשה לא תקינה' }, { status: 400 })

  const day = Number(body.day)
  if (action === 'day' && !(Number.isInteger(day) && day >= 1 && day <= 28)) {
    return NextResponse.json({ ok: false, error: 'יום החיוב חייב להיות בין 1 ל-28' }, { status: 400 })
  }
  const amount = Math.round(Number(body.amount) * 100) / 100
  const label = String(body.label ?? '').trim().slice(0, 120)
  if (action === 'amount' && !(amount > 0 && amount <= 5000)) {
    return NextResponse.json({ ok: false, error: 'סכום לא תקין' }, { status: 400 })
  }

  const { data: sub } = await db
    .from('club_subscriptions')
    .select('id, status, icredit_recurring_id, plan_label')
    .eq('id', id)
    .maybeSingle()
  if (!sub) return NextResponse.json({ ok: false, error: 'לא נמצא' }, { status: 404 })
  if (!sub.icredit_recurring_id) {
    return NextResponse.json({ ok: false, error: 'אין מזהה הוראת קבע מ-iCredit לשורה הזו. לטפל ידנית ב-iCredit.' }, { status: 409 })
  }
  const wrongState =
    (action === 'pause' && sub.status !== 'active') ||
    (action === 'resume' && sub.status !== 'paused') ||
    (['day', 'amount', 'cancel'].includes(action) && !LIVE.includes(sub.status))
  if (wrongState) return NextResponse.json({ ok: false, error: 'הפעולה לא מתאימה למצב הנוכחי של הוראת הקבע' }, { status: 409 })

  const rid = sub.icredit_recurring_id
  const call =
    action === 'cancel'
      ? { op: 'RecurringSaleCancel', payload: { RecurringSaleId: rid } }
      : action === 'amount'
        ? { op: 'RecurringSaleUpdateItems', payload: { RecurringSaleId: rid, items: [{ Name: label || sub.plan_label, Quantity: 1, UnitPrice: amount }] } }
        : action === 'day'
          ? { op: 'RecurringSaleUpdate', payload: { RecurringSaleId: rid, RecurringDay: day } }
          : { op: 'RecurringSaleUpdate', payload: { RecurringSaleId: rid, IsActive: action === 'resume' } }

  let result: { Status?: number; client_message?: string | null; debug_message?: string | null } = {}
  try {
    const res = await fetch(`${ICREDIT_API}/${call.op}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ GroupPrivateToken: token, ...call.payload }),
      cache: 'no-store',
    })
    result = await res.json()
  } catch (e) {
    console.error(`[club-subscription-action] ${call.op} failed:`, e)
    return NextResponse.json({ ok: false, error: 'iCredit לא ענה. נסה שוב או טפל ידנית ב-iCredit.' }, { status: 502 })
  }
  if (result.Status !== 0) {
    console.error(`[club-subscription-action] ${call.op} refused:`, result)
    return NextResponse.json(
      { ok: false, error: `iCredit סירב (${result.Status ?? '?'}): ${result.client_message || result.debug_message || 'בלי הסבר'}. אפשר לטפל ידנית ב-iCredit.` },
      { status: 502 }
    )
  }

  const now = new Date().toISOString()
  const update =
    action === 'cancel' ? { status: 'cancelled', cancelled_at: now }
    : action === 'amount' ? { amount_monthly: amount, ...(label ? { plan_label: label } : {}) }
    : action === 'day' ? { charge_day: day }
    : action === 'pause' ? { status: 'paused', paused_at: now }
    : { status: 'active', paused_at: null }
  await db.from('club_subscriptions').update(update).eq('id', sub.id)

  // Who changed what, kept next to iCredit's own IPNs.
  await db.from('club_subscription_events').insert({
    subscription_id: sub.id,
    kind: `admin_${action}`,
    verified: true,
    amount: action === 'amount' ? amount : null,
    payload: { by: caller.user.email, action, day: action === 'day' ? day : undefined, label: label || undefined },
  })

  return NextResponse.json({ ok: true })
}
