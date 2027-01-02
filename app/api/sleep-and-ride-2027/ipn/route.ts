import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { ARRIVAL, CAMP_DATES, CAMP_PLACE, EVENT_SLUG, ICREDIT_API, ICREDIT_MODE, PICKUP, TABLE, TIERS, type Tier } from '@/lib/sleep-ride-2027'
import { paidSoNoReminder } from '@/lib/payment-reminder'
import { getPaidEvent, sendPaidConfirmation } from '@/lib/paid-events'

// ============================================================
// נתיב: app/api/sleep-and-ride-2027/ipn/route.ts
// iCredit IPN listener for the Sleep & Ride camp. Same rules as darom-2027:
// nothing in the IPN is trusted as is. The registration is found by Custom1
// (our row id) and the sale is confirmed with iCredit's Verify for OUR stored
// amount. Only "VERIFIED" marks the row 'paid'. The invoice is issued by
// iCredit in Rivhit; this route only records its number and link, then emails
// the parent (group invite only after a verified payment + invoice) and Benny.
// Replays are harmless: a row already 'paid' is left as it is.
// ============================================================

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const admin = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  })

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

type Paid = {
  rider_first_name: string; rider_last_name: string; rider_age: string; rider_group: string | null; tier: Tier
  parent_name: string; parent_phone: string; parent_email: string; city: string
  emergency_name: string; emergency_phone: string; allergies: string; medical_notes: string
  photo_consent: boolean; amount: number; is_test: boolean; whatsapp_consent: boolean
  document_number: string | null; document_url: string | null
}

type Confirmation = 'sent' | 'no-document' | 'failed'

async function notifyBenny(r: Paid, confirmation: Confirmation) {
  const key = process.env.RESEND_API_KEY
  if (!key) return
  const rows: [string, string][] = [
    ['רוכב/ת', `${r.rider_first_name} ${r.rider_last_name} · גיל ${r.rider_age}${r.rider_group ? ` · ${r.rider_group}` : ''}`],
    ['תעריף', `${TIERS[r.tier]?.label ?? r.tier} · ${r.amount} ₪`],
    ['הורה', `${r.parent_name} · ${r.parent_phone} · ${r.parent_email}`],
    ['יישוב', r.city],
    ['חירום', `${r.emergency_name} · ${r.emergency_phone}`],
    ['אלרגיות ומזון', r.allergies],
    ['רפואי', r.medical_notes],
    ['צילום', r.photo_consent ? 'מאשר' : 'לא מאשר'],
    ['עדכונים בוואטסאפ', r.whatsapp_consent ? 'מאשר' : 'לא מאשר (מייל בלבד)'],
    ['חשבונית מס קבלה', r.document_number ? `מס' ${r.document_number}` : 'לא התקבל מסמך מ-iCredit, לבדוק בריווחית'],
    ['מייל אישור להורה', {
      sent: 'נשלח',
      'no-document': 'לא נשלח: אין חשבונית. לבדוק בריווחית',
      failed: 'השליחה נכשלה',
    }[confirmation]],
  ]
  try {
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: 'Teva Bike <leads@mail.tevabike.com>',
        to: ['bennyfire@gmail.com'],
        subject: `${ICREDIT_MODE === 'test' || r.is_test ? '[בדיקה] ' : ''}Sleep & Ride: שולם, ${r.rider_first_name} ${r.rider_last_name} · ${TIERS[r.tier]?.label ?? r.tier}`,
        html: `<div dir="rtl" style="font-family:Arial,sans-serif">
          <h2 style="margin:0 0 12px">🏕️ הרשמה ששולמה: מחנה Sleep &amp; Ride</h2>
          <table style="border-collapse:collapse;font-size:15px">
            ${rows.map(([k, v]) => `<tr><td style="padding:6px 12px;font-weight:700;vertical-align:top">${esc(k)}</td><td style="padding:6px 12px">${esc(v)}</td></tr>`).join('')}
          </table>
          ${r.document_url ? `<p><a href="${esc(r.document_url)}">לחשבונית</a></p>` : ''}
        </div>`,
      }),
    })
  } catch (e) {
    console.error('[sleep-ride-2027/ipn] notification failed (payment was still recorded):', e)
  }
}

export async function POST(req: NextRequest) {
  const token = process.env.ICREDIT_PRIVATE_TOKEN
  if (!token) {
    console.error('[sleep-ride-2027/ipn] ICREDIT_PRIVATE_TOKEN is not set')
    return new NextResponse('not configured', { status: 503 })
  }

  const ipn = new URLSearchParams(await req.text())
  const id = ipn.get('Custom1') ?? ''
  const saleId = ipn.get('SaleId') ?? ''
  if (!UUID.test(id) || !UUID.test(saleId)) return new NextResponse('bad request', { status: 400 })

  const db = admin()
  const { data: reg, error: readErr } = await db
    .from(TABLE)
    .select('id, status, amount, rider_first_name, rider_last_name, rider_age, rider_group, tier, parent_name, parent_phone, parent_email, city, emergency_name, emergency_phone, allergies, medical_notes, photo_consent, is_test, whatsapp_consent')
    .eq('id', id)
    .maybeSingle()

  if (readErr) {
    console.error('[sleep-ride-2027/ipn] read failed:', readErr.message)
    return new NextResponse('error', { status: 500 })
  }
  if (!reg) return new NextResponse('not found', { status: 404 })
  if (reg.status === 'paid') return new NextResponse('ok')

  let verified = false
  try {
    const res = await fetch(`${ICREDIT_API}/Verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ GroupPrivateToken: token, SaleId: saleId, TotalAmount: Number(reg.amount) }),
      cache: 'no-store',
    })
    const v = await res.json()
    verified = v?.Status === 'VERIFIED'
    if (!verified) console.error('[sleep-ride-2027/ipn] Verify refused:', v?.Status, 'registration', id)
  } catch (e) {
    console.error('[sleep-ride-2027/ipn] Verify call failed:', e)
    return new NextResponse('error', { status: 502 })
  }
  if (!verified) return new NextResponse('not verified', { status: 400 })

  const documentType = Number(ipn.get('DocumentType')) || null
  const document_number = ipn.get('DocumentNum') || null
  const document_url = ipn.get('DocumentURL') || null

  // A paid sale is recorded even if the row had been released (cancelled) in
  // the meantime: the parent paid, so Benny must see it.
  const { data: updated, error: upErr } = await db
    .from(TABLE)
    .update({
      status: 'paid',
      icredit_sale_id: saleId,
      paid_at: new Date().toISOString(),
      paid_amount: Number(reg.amount),
      document_type: documentType,
      document_number,
      document_url,
    })
    .eq('id', id)
    .neq('status', 'paid')
    .select('id')

  if (upErr) {
    console.error('[sleep-ride-2027/ipn] update failed:', upErr.message)
    return new NextResponse('error', { status: 500 })
  }

  await paidSoNoReminder(db, `sleep-ride:${id}`)
  if (updated && updated.length > 0) {
    const r = { ...(reg as unknown as Paid), document_number, document_url }
    let confirmation: Confirmation = 'no-document'
    if (document_number) {
      const event = await getPaidEvent(EVENT_SLUG)
      const ok = event
        ? await sendPaidConfirmation({
            to: r.parent_email,
            firstName: r.parent_name.split(/\s+/)[0],
            event,
            dates: CAMP_DATES,
            documentNumber: document_number,
            documentUrl: document_url,
            amount: Number(r.amount),
            summary: [
              ['רוכב/ת', `${r.rider_first_name} ${r.rider_last_name}`],
              ['תעריף', TIERS[r.tier]?.label ?? r.tier],
              ['מקום', CAMP_PLACE],
              ['הגעה', ARRIVAL.replace('הגעה: ', '')],
              ['איסוף', PICKUP.replace('איסוף: ', '')],
            ],
            isTest: r.is_test,
          })
        : false
      confirmation = ok ? 'sent' : 'failed'
      if (ok) await db.from(TABLE).update({ confirmation_sent_at: new Date().toISOString() }).eq('id', id)
    }
    await notifyBenny(r, confirmation)
  }

  return new NextResponse('ok')
}
