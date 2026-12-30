import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { BIKES, EVENT_SLUG, ICREDIT_API, ICREDIT_MODE, ROOMS, TRIP_DATES, TRIP_TITLE, VAN_SEATS, roomText, transportText, type Bike, type DoubleWith, type Room, type Transport } from '@/lib/darom-2027'
import { vanPosition } from '@/lib/darom-2027-server'
import { paidSoNoReminder } from '@/lib/payment-reminder'
import { getPaidEvent, sendPaidConfirmation } from '@/lib/paid-events'

// ============================================================
// נתיב: app/api/darom-2027/ipn/route.ts
// iCredit IPN listener for "טיול הדרום".
//
// iCredit POSTs a form-encoded message here when a payment goes through.
// Nothing in it is trusted as is: the registration is found by Custom1 (our
// row id), and the sale is confirmed by calling iCredit's Verify with OUR
// stored amount for that row. Only a "VERIFIED" answer marks the row 'paid'.
//
// The חשבונית מס קבלה is issued in Rivhit by iCredit itself (DocumentType 2,
// SendMail on the payment page), so this route only records its number and
// link — it never issues a second document.
//
// After the row is marked paid AND a document number came back, the rider gets
// the confirmation email (lib/paid-events): WhatsApp group invite on top (when
// the coordinator set a link for the event), the invoice below it.
//
// Replays are harmless: a row already 'paid' is left as it is.
// ============================================================

export const dynamic = 'force-dynamic'

const TABLE = 'darom_2027_registrations'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const admin = () =>
  createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  )

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

type Paid = {
  first_name: string; last_name: string; email: string; phone: string; bike: Bike; room: Room
  transport: Transport | null; pickup: string | null; double_with: DoubleWith | null; roommate: string | null; food: string[]; allergies: string; medical_notes: string
  photo_consent: boolean; amount: number; is_test: boolean; document_number: string | null; document_url: string | null
  whatsapp_consent: boolean
}

type Confirmation = 'sent' | 'no-document' | 'failed'

async function notifyBenny(r: Paid, confirmation: Confirmation, vanText: string) {
  const key = process.env.RESEND_API_KEY
  if (!key) return
  const rows: [string, string][] = [
    ['שם', `${r.first_name} ${r.last_name}`],
    ['טלפון', r.phone],
    ['מייל', r.email],
    ['אופניים', BIKES[r.bike] ?? '—'],
    ['הסעה', vanText],
    ['חדר', `${roomText(r.room, r.double_with, r.roommate)} · ${r.amount} ₪`],
    ['אוכל', r.food.join(', ')],
    ['אלרגיות', r.allergies],
    ['רפואי', r.medical_notes],
    ['צילום', r.photo_consent ? 'מאשר' : 'לא מאשר'],
    ['עדכונים בוואטסאפ', r.whatsapp_consent ? 'מאשר' : 'לא מאשר (מייל בלבד)'],
    ['חשבונית מס קבלה', r.document_number ? `מס' ${r.document_number}` : 'לא התקבל מסמך מ-iCredit, לבדוק בריווחית'],
    ['מייל אישור לנרשם', {
      sent: 'נשלח, עם ההזמנה לקבוצה',
      'no-document': 'לא נשלח: אין חשבונית. לבדוק בריווחית ולשלוח לנרשם את הקישור לקבוצה ידנית',
      failed: 'השליחה נכשלה. לשלוח לנרשם את הקישור לקבוצה ידנית',
    }[confirmation]],
  ]
  try {
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: 'Teva Bike <leads@mail.tevabike.com>',
        to: ['bennyfire@gmail.com'],
        subject: `${ICREDIT_MODE === 'test' || r.is_test ? '[בדיקה] ' : ''}${TRIP_TITLE}: שולם, ${r.first_name} ${r.last_name} · ${ROOMS[r.room].label}`,
        html: `<div dir="rtl" style="font-family:Arial,sans-serif">
          <h2 style="margin:0 0 12px">🏜️ הרשמה ששולמה: ${esc(TRIP_TITLE)}</h2>
          <table style="border-collapse:collapse;font-size:15px">
            ${rows.map(([k, v]) => `<tr><td style="padding:6px 12px;font-weight:700">${esc(k)}</td><td style="padding:6px 12px">${esc(v)}</td></tr>`).join('')}
          </table>
          ${r.document_url ? `<p><a href="${esc(r.document_url)}">לחשבונית</a></p>` : ''}
        </div>`,
      }),
    })
  } catch (e) {
    console.error('[darom-2027/ipn] notification failed (payment was still recorded):', e)
  }
}

export async function POST(req: NextRequest) {
  const token = process.env.ICREDIT_PRIVATE_TOKEN
  if (!token) {
    console.error('[darom-2027/ipn] ICREDIT_PRIVATE_TOKEN is not set')
    return new NextResponse('not configured', { status: 503 })
  }

  const ipn = new URLSearchParams(await req.text())
  const id = ipn.get('Custom1') ?? ''
  const saleId = ipn.get('SaleId') ?? ''
  if (!UUID.test(id) || !UUID.test(saleId)) return new NextResponse('bad request', { status: 400 })

  const db = admin()
  const { data: reg, error: readErr } = await db
    .from(TABLE)
    .select('id, status, amount, first_name, last_name, email, phone, bike, transport, pickup, room, double_with, roommate, food, allergies, medical_notes, photo_consent, is_test, whatsapp_consent')
    .eq('id', id)
    .maybeSingle()

  if (readErr) {
    console.error('[darom-2027/ipn] read failed:', readErr.message)
    return new NextResponse('error', { status: 500 }) // iCredit can resend
  }
  if (!reg) return new NextResponse('not found', { status: 404 })
  if (reg.status === 'paid') return new NextResponse('ok')

  // ── Ask iCredit whether this sale really happened, for the amount we expect ──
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
    if (!verified) console.error('[darom-2027/ipn] Verify refused:', v?.Status, 'registration', id)
  } catch (e) {
    console.error('[darom-2027/ipn] Verify call failed:', e)
    return new NextResponse('error', { status: 502 }) // iCredit can resend
  }
  if (!verified) return new NextResponse('not verified', { status: 400 })

  const documentType = Number(ipn.get('DocumentType')) || null
  const document_number = ipn.get('DocumentNum') || null
  const document_url = ipn.get('DocumentURL') || null

  // Only a row still unpaid is updated, so two IPNs for the same sale record it once.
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
    console.error('[darom-2027/ipn] update failed:', upErr.message)
    return new NextResponse('error', { status: 500 })
  }

  await paidSoNoReminder(db, `darom:${id}`)
  if (updated && updated.length > 0) {
    const r = { ...(reg as unknown as Paid), document_number, document_url }

    // Van seats go by payment time; past VAN_SEATS the rider is on a waiting list.
    let vanText = transportText(r.transport, r.pickup)
    let vanRider = vanText
    if (r.transport === 'van' && !r.is_test) {
      const pos = await vanPosition(id)
      if (pos && pos > VAN_SEATS) {
        vanText = `${vanText} · ההסעה מלאה (מקום ${pos}), רשימת המתנה: לתאם עם הרוכב`
        vanRider = 'ההסעה התמלאה לפני התשלום שלך. ניצור איתך קשר כדי לתאם הגעה'
      } else if (pos) {
        vanText = `${vanText} · מקום ${pos} מתוך ${VAN_SEATS}`
      }
    }

    // Group link only after a verified payment AND an issued invoice.
    let confirmation: Confirmation = 'no-document'
    if (document_number) {
      const event = await getPaidEvent(EVENT_SLUG)
      const ok = event
        ? await sendPaidConfirmation({
            to: r.email,
            firstName: r.first_name,
            event,
            dates: TRIP_DATES,
            documentNumber: document_number,
            documentUrl: document_url,
            amount: Number(r.amount),
            summary: [
              ['חדר', roomText(r.room, r.double_with, r.roommate)],
              ['אופניים', BIKES[r.bike] ?? '—'],
              ['הסעה', vanRider],
              ['יציאה', 'משגב, שלישי 26.1 בשעה 06:00'],
            ],
            isTest: r.is_test,
          })
        : false
      confirmation = ok ? 'sent' : 'failed'
      if (ok) await db.from(TABLE).update({ confirmation_sent_at: new Date().toISOString() }).eq('id', id)
    }
    await notifyBenny(r, confirmation, vanText)
  }

  return new NextResponse('ok')
}
