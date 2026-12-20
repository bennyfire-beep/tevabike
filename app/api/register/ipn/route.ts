import { NextRequest, NextResponse } from 'next/server'
import { ICREDIT_API, ICREDIT_MODE, admin } from '@/lib/club-payment-server'

// ============================================================
// נתיב: app/api/register/ipn/route.ts
// iCredit IPN listener for club standing orders (הוראת קבע).
//
// iCredit POSTs a form-encoded message here when the standing order is
// created and, per Rivhit's docs, on every monthly charge after it
// (RecurringSaleChargeNumber counts them). Nothing in it is trusted as is:
//   - the subscription is found by Custom1 (our club_subscriptions.id),
//   - the sale is checked with iCredit's Verify against OUR stored amount,
//   - every IPN is logged to club_subscription_events (card-like fields
//     dropped), verified or not, so the ₪1 test shows exactly what arrives.
// Only a verified IPN turns the subscription 'active' or counts a charge.
//
// The חשבונית מס קבלה is issued in Rivhit by iCredit itself (DocumentType 2,
// SendMail), so this route only records its number and link.
// ============================================================

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Never store anything that could be card data, even partially.
const DROP = /card|cc|cvv|expir|track|pan|idnumber|tz/i

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

type Sub = {
  id: string; status: string; amount_monthly: number; is_test: boolean
  full_name: string; child_name: string | null; phone: string; email: string
  branch: string; plan_label: string; charge_count: number
}

async function notifyBenny(sub: Sub, kind: 'created' | 'charge' | 'unverified', chargeNumber: number | null, documentNumber: string | null, documentUrl: string | null) {
  const key = process.env.RESEND_API_KEY
  if (!key) return
  const title = {
    created: 'הוראת קבע חדשה',
    charge: `חיוב חודשי${chargeNumber ? ` מס' ${chargeNumber}` : ''}`,
    unverified: 'IPN שלא אומת מול iCredit — לבדוק',
  }[kind]
  const rows: [string, string][] = [
    ['שם', sub.full_name],
    ...(sub.child_name ? ([['רוכב/ת', sub.child_name]] as [string, string][]) : []),
    ['טלפון', sub.phone],
    ['מייל', sub.email],
    ['חוג', sub.plan_label],
    ['סכום חודשי', `${sub.amount_monthly} ₪`],
    ['חשבונית מס קבלה', documentNumber ? `מס' ${documentNumber}` : 'לא התקבל מסמך מ-iCredit, לבדוק בריווחית'],
  ]
  try {
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: 'Teva Bike <leads@mail.tevabike.com>',
        to: ['bennyfire@gmail.com'],
        subject: `${ICREDIT_MODE === 'test' || sub.is_test ? '[בדיקה] ' : ''}חוגים: ${title} · ${sub.child_name ?? sub.full_name} · ${sub.branch}`,
        html: `<div dir="rtl" style="font-family:Arial,sans-serif">
          <h2 style="margin:0 0 12px">💳 ${esc(title)}</h2>
          <table style="border-collapse:collapse;font-size:15px">
            ${rows.map(([k, v]) => `<tr><td style="padding:6px 12px;font-weight:700">${esc(k)}</td><td style="padding:6px 12px">${esc(v)}</td></tr>`).join('')}
          </table>
          ${documentUrl ? `<p><a href="${esc(documentUrl)}">לחשבונית</a></p>` : ''}
        </div>`,
      }),
    })
  } catch (e) {
    console.error('[register/ipn] notification failed (payment was still recorded):', e)
  }
}

export async function POST(req: NextRequest) {
  const token = process.env.ICREDIT_RECURRING_TOKEN
  if (!token) {
    console.error('[register/ipn] ICREDIT_RECURRING_TOKEN is not set')
    return new NextResponse('not configured', { status: 503 })
  }

  const ipn = new URLSearchParams(await req.text())
  const subId = (ipn.get('Custom1') ?? '').trim()
  const saleId = ipn.get('SaleId') ?? ''
  if (!UUID.test(subId)) return new NextResponse('bad request', { status: 400 })

  const db = admin()
  const { data: sub, error: readErr } = await db
    .from('club_subscriptions')
    .select('id, status, amount_monthly, is_test, full_name, child_name, phone, email, branch, plan_label, charge_count')
    .eq('id', subId)
    .maybeSingle()
  if (readErr) {
    console.error('[register/ipn] read failed:', readErr.message)
    return new NextResponse('error', { status: 500 }) // iCredit can resend
  }
  if (!sub) return new NextResponse('not found', { status: 404 })

  const payload: Record<string, string> = {}
  for (const [k, v] of ipn) if (!DROP.test(k)) payload[k] = v

  const chargeNumber = Number(ipn.get('RecurringSaleChargeNumber') ?? '') || 0
  const recurringId = ipn.get('RecurringId') || null
  const document_number = ipn.get('DocumentNum') || null
  const document_url = ipn.get('DocumentURL') || null
  const amount = Number(sub.amount_monthly)

  // ── Ask iCredit whether this sale really happened, for the amount we expect ──
  let verified = false
  let verifyStatus: unknown = null
  if (UUID.test(saleId)) {
    try {
      const res = await fetch(`${ICREDIT_API}/Verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ GroupPrivateToken: token, SaleId: saleId, TotalAmount: amount }),
        cache: 'no-store',
      })
      const v = await res.json()
      verifyStatus = v?.Status ?? null
      verified = v?.Status === 'VERIFIED'
    } catch (e) {
      console.error('[register/ipn] Verify call failed:', e)
      return new NextResponse('error', { status: 502 }) // iCredit can resend
    }
  }
  payload._verify_status = String(verifyStatus)

  // A charge IPN for a subscription already active = a monthly charge;
  // anything else that verifies = the standing order being created.
  const kind: 'created' | 'charge' | 'unverified' = !verified
    ? 'unverified'
    : (sub.status === 'active' || sub.status === 'paused') && chargeNumber > 0 ? 'charge' : 'created'

  // Replays of the same charge are logged once (same sale + charge number).
  const { data: dup } = await db
    .from('club_subscription_events')
    .select('id')
    .eq('subscription_id', sub.id)
    .eq('sale_id', saleId)
    .eq('charge_number', chargeNumber)
    .eq('verified', verified)
    .limit(1)
  if (dup && dup.length > 0) return new NextResponse('ok')

  await db.from('club_subscription_events').insert({
    subscription_id: sub.id,
    kind,
    verified,
    sale_id: saleId || null,
    amount: Number(ipn.get('TransactionAmount') ?? ipn.get('Amount') ?? '') || null,
    charge_number: chargeNumber,
    document_number,
    document_url,
    payload,
  })

  if (!verified) {
    console.error('[register/ipn] not verified:', verifyStatus, 'sub', sub.id)
    void notifyBenny(sub as Sub, 'unverified', chargeNumber, document_number, document_url)
    return new NextResponse('not verified', { status: 400 })
  }

  const now = new Date().toISOString()
  if (kind === 'created') {
    await db.from('club_subscriptions').update({
      status: 'active',
      activated_at: now,
      icredit_sale_id: saleId,
      icredit_recurring_id: recurringId,
      document_number,
      document_url,
      ...(chargeNumber > 0 ? { charge_count: chargeNumber, last_charge_at: now } : {}),
    }).eq('id', sub.id).eq('status', 'awaiting_payment')
  } else {
    await db.from('club_subscriptions').update({
      charge_count: Math.max(sub.charge_count, chargeNumber),
      last_charge_at: now,
      ...(recurringId ? { icredit_recurring_id: recurringId } : {}),
    }).eq('id', sub.id)
  }

  void notifyBenny(sub as Sub, kind, chargeNumber, document_number, document_url)
  return new NextResponse('ok')
}
