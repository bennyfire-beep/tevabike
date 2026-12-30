import { NextRequest, NextResponse } from 'next/server'
import { DATE_LABEL, EVENT_SLUG, ICREDIT_API, ICREDIT_MODE, PLACE, START, END, TABLE } from '@/lib/open-session'
import { paidSoNoReminder } from '@/lib/payment-reminder'
import { getPaidEvent, sendPaidConfirmation } from '@/lib/paid-events'
import { admin } from '@/lib/open-session-server'

// ============================================================
// נתיב: app/api/open-session/ipn/route.ts
// iCredit IPN for Open Session & Burger. Same rules as sleep-and-ride-2027:
// the row is found by Custom1 (our id) and the sale is confirmed with
// iCredit's Verify for OUR stored amount. Only "VERIFIED" marks it 'paid'.
// Then the parent gets the confirmation (group link only after a verified
// payment + invoice) and Benny gets the details. Replays are harmless.
// ============================================================

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

type Paid = {
  edition: string
  rider_first_name: string; rider_last_name: string; rider_age: string; rider_group: string | null
  parent_name: string; parent_phone: string; parent_email: string; parent_volunteer: boolean
  allergies: string; medical_notes: string; photo_consent: boolean
  amount: number; is_test: boolean; whatsapp_consent: boolean
  document_number: string | null; document_url: string | null
}

type Confirmation = 'sent' | 'no-document' | 'failed'

async function notifyBenny(r: Paid, confirmation: Confirmation) {
  const key = process.env.RESEND_API_KEY
  if (!key) return
  const rows: [string, string][] = [
    ['מפגש', r.edition],
    ['רוכב/ת', `${r.rider_first_name} ${r.rider_last_name} · גיל ${r.rider_age}${r.rider_group ? ` · ${r.rider_group}` : ''}`],
    ['סכום', `${r.amount} ₪`],
    ['הורה', `${r.parent_name} · ${r.parent_phone} · ${r.parent_email}`],
    ['הורה מתנדב/ת', r.parent_volunteer ? 'כן 🙌' : 'לא'],
    ['אלרגיות ומזון', r.allergies],
    ['רפואי', r.medical_notes],
    ['צילום', r.photo_consent ? 'מאשר' : 'לא מאשר'],
    ['עדכונים בוואטסאפ', r.whatsapp_consent ? 'מאשר' : 'לא מאשר (מייל בלבד)'],
    ['חשבונית מס קבלה', r.document_number ? `מס' ${r.document_number}` : 'לא התקבל מסמך מ-iCredit, לבדוק בריווחית'],
    ['מייל אישור להורה', { sent: 'נשלח', 'no-document': 'לא נשלח: אין חשבונית. לבדוק בריווחית', failed: 'השליחה נכשלה' }[confirmation]],
  ]
  try {
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: 'Teva Bike <leads@mail.tevabike.com>',
        to: ['bennyfire@gmail.com'],
        subject: `${ICREDIT_MODE === 'test' || r.is_test ? '[בדיקה] ' : ''}Open Session: שולם, ${r.rider_first_name} ${r.rider_last_name}${r.parent_volunteer ? ' · הורה מתנדב' : ''}`,
        html: `<div dir="rtl" style="font-family:Arial,sans-serif">
          <h2 style="margin:0 0 12px">🍔 הרשמה ששולמה: Open Session &amp; Burger</h2>
          <table style="border-collapse:collapse;font-size:15px">
            ${rows.map(([k, v]) => `<tr><td style="padding:6px 12px;font-weight:700;vertical-align:top">${esc(k)}</td><td style="padding:6px 12px">${esc(v)}</td></tr>`).join('')}
          </table>
          ${r.document_url ? `<p><a href="${esc(r.document_url)}">לחשבונית</a></p>` : ''}
        </div>`,
      }),
    })
  } catch (e) {
    console.error('[open-session/ipn] notification failed (payment was still recorded):', e)
  }
}

export async function POST(req: NextRequest) {
  const token = process.env.ICREDIT_PRIVATE_TOKEN
  if (!token) {
    console.error('[open-session/ipn] ICREDIT_PRIVATE_TOKEN is not set')
    return new NextResponse('not configured', { status: 503 })
  }

  const ipn = new URLSearchParams(await req.text())
  const id = ipn.get('Custom1') ?? ''
  const saleId = ipn.get('SaleId') ?? ''
  if (!UUID.test(id) || !UUID.test(saleId)) return new NextResponse('bad request', { status: 400 })

  const db = admin()
  const { data: reg, error: readErr } = await db
    .from(TABLE)
    .select('id, status, edition, amount, rider_first_name, rider_last_name, rider_age, rider_group, parent_name, parent_phone, parent_email, parent_volunteer, allergies, medical_notes, photo_consent, is_test, whatsapp_consent')
    .eq('id', id)
    .maybeSingle()

  if (readErr) {
    console.error('[open-session/ipn] read failed:', readErr.message)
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
    if (!verified) console.error('[open-session/ipn] Verify refused:', v?.Status, 'registration', id)
  } catch (e) {
    console.error('[open-session/ipn] Verify call failed:', e)
    return new NextResponse('error', { status: 502 })
  }
  if (!verified) return new NextResponse('not verified', { status: 400 })

  const documentType = Number(ipn.get('DocumentType')) || null
  const document_number = ipn.get('DocumentNum') || null
  const document_url = ipn.get('DocumentURL') || null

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
    console.error('[open-session/ipn] update failed:', upErr.message)
    return new NextResponse('error', { status: 500 })
  }

  await paidSoNoReminder(db, `open-session:${id}`)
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
            dates: `${DATE_LABEL}, ${START}`,
            documentNumber: document_number,
            documentUrl: document_url,
            amount: Number(r.amount),
            summary: [
              ['רוכב/ת', `${r.rider_first_name} ${r.rider_last_name}`],
              ['מקום', PLACE],
              ['מתי', `${DATE_LABEL}, ${START} עד ${END}`],
              ['מה להביא', 'אופניים תקינים, קסדה ומיגון'],
              ...(r.parent_volunteer ? [['התנדבות', 'רשמנו שאת/ה רוצה להתנדב. ניצור קשר 🙌'] as [string, string]] : []),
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
