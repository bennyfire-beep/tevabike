import { paidSoNoReminder } from '@/lib/payment-reminder'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { DATE_LABEL, GROUP_LABEL, AREA_LABEL } from '@/lib/hakpatzot'
import { EVENT_SLUG, ICREDIT_API } from '@/lib/hakpatzot-server'
import { getPaidEvent, sendPaidConfirmation } from '@/lib/paid-events'

// ============================================================
// נתיב: app/api/hakpatzot/ipn/route.ts
// iCredit IPN listener for ימי הקפצות.
//
// iCredit POSTs a form-encoded message here when a payment goes through.
// Nothing in it is trusted as is: the row(s) are found by Custom1 (a comma-
// separated list of our row ids — one submission can cover several dates),
// and the sale is confirmed by calling iCredit's Verify with OUR stored
// total for those rows. Only a "VERIFIED" answer marks them 'paid'.
//
// The חשבונית מס קבלה is issued in Rivhit by iCredit itself (DocumentType 2,
// SendMail on the payment page), so this route only records its number and
// link — it never issues a second document.
//
// Replays are harmless: rows already 'paid' are left as they are.
// ============================================================

export const dynamic = 'force-dynamic'

const TABLE = 'hakpatzot_registrations'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const admin = () =>
  createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  )

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

type Row = {
  id: string; first_name: string; last_name: string; email: string; phone: string
  group_type: string; area: string; event_date: string; amount: number
}

type Confirmation = 'sent' | 'no-document' | 'failed'

async function notifyBennyPaid(rows: Row[], confirmation: Confirmation, documentNumber: string | null, documentUrl: string | null) {
  const key = process.env.RESEND_API_KEY
  if (!key) return
  const r = rows[0]
  const dates = rows.map((x) => DATE_LABEL[x.event_date] ?? x.event_date).join(' + ')
  const total = rows.reduce((s, x) => s + Number(x.amount), 0)
  const rowsHtml: [string, string][] = [
    ['שם', `${r.first_name} ${r.last_name}`],
    ['טלפון', r.phone],
    ['מייל', r.email],
    ['קבוצה', GROUP_LABEL[r.group_type] ?? r.group_type],
    ['אזור', AREA_LABEL[r.area] ?? r.area],
    ['תאריכים', `${dates} · ${total} ₪`],
    ['חשבונית מס קבלה', documentNumber ? `מס' ${documentNumber}` : 'לא התקבל מסמך מ-iCredit, לבדוק בריווחית'],
    ['מייל אישור לנרשם', {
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
        to: ['bennyfire@gmail.com', 'talmatoki@gmail.com'],
        subject: `הקפצות: שולם, ${r.first_name} ${r.last_name} · ${dates}`,
        html: `<div dir="rtl" style="font-family:Arial,sans-serif">
          <h2 style="margin:0 0 12px">🚐 הרשמה ששולמה: הקפצות</h2>
          <table style="border-collapse:collapse;font-size:15px">
            ${rowsHtml.map(([k, v]) => `<tr><td style="padding:6px 12px;font-weight:700">${esc(k)}</td><td style="padding:6px 12px">${esc(v)}</td></tr>`).join('')}
          </table>
          ${documentUrl ? `<p><a href="${esc(documentUrl)}">לחשבונית</a></p>` : ''}
        </div>`,
      }),
    })
  } catch (e) {
    console.error('[hakpatzot/ipn] notification failed (payment was still recorded):', e)
  }
}

export async function POST(req: NextRequest) {
  const token = process.env.ICREDIT_PRIVATE_TOKEN
  if (!token) {
    console.error('[hakpatzot/ipn] ICREDIT_PRIVATE_TOKEN is not set')
    return new NextResponse('not configured', { status: 503 })
  }

  const ipn = new URLSearchParams(await req.text())
  const ids = (ipn.get('Custom1') ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  const saleId = ipn.get('SaleId') ?? ''
  if (ids.length === 0 || !ids.every((id) => UUID.test(id)) || !UUID.test(saleId)) {
    return new NextResponse('bad request', { status: 400 })
  }

  const db = admin()
  const { data: regs, error: readErr } = await db
    .from(TABLE)
    .select('id, status, amount, first_name, last_name, email, phone, group_type, area, event_date')
    .in('id', ids)

  if (readErr) {
    console.error('[hakpatzot/ipn] read failed:', readErr.message)
    return new NextResponse('error', { status: 500 }) // iCredit can resend
  }
  if (!regs || regs.length !== ids.length) return new NextResponse('not found', { status: 404 })
  if (regs.every((r) => r.status === 'paid')) return new NextResponse('ok')

  // ── Ask iCredit whether this sale really happened, for the amount we expect ──
  const totalAmount = regs.reduce((s, r) => s + Number(r.amount), 0)
  let verified = false
  try {
    const res = await fetch(`${ICREDIT_API}/Verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ GroupPrivateToken: token, SaleId: saleId, TotalAmount: totalAmount }),
      cache: 'no-store',
    })
    const v = await res.json()
    verified = v?.Status === 'VERIFIED'
    if (!verified) console.error('[hakpatzot/ipn] Verify refused:', v?.Status, 'ids', ids)
  } catch (e) {
    console.error('[hakpatzot/ipn] Verify call failed:', e)
    return new NextResponse('error', { status: 502 }) // iCredit can resend
  }
  if (!verified) return new NextResponse('not verified', { status: 400 })

  const documentType = Number(ipn.get('DocumentType')) || null
  const document_number = ipn.get('DocumentNum') || null
  const document_url = ipn.get('DocumentURL') || null
  const paidAt = new Date().toISOString()

  // Only rows still unpaid are updated, so a replayed IPN records it once.
  const { data: updated, error: upErr } = await db
    .from(TABLE)
    .update({
      status: 'paid',
      icredit_sale_id: saleId,
      paid_at: paidAt,
      document_type: documentType,
      document_number,
      document_url,
    })
    .in('id', ids)
    .neq('status', 'paid')
    .select('id, amount')

  if (upErr) {
    console.error('[hakpatzot/ipn] update failed:', upErr.message)
    return new NextResponse('error', { status: 500 })
  }
  // paid_amount per row (each row keeps its own share of the sale).
  if (updated) {
    for (const u of updated) {
      await db.from(TABLE).update({ paid_amount: u.amount }).eq('id', u.id)
    }
  }

  await paidSoNoReminder(db, `hakpatzot:${ids[0]}`)
  if (updated && updated.length > 0) {
    const rows = regs as unknown as Row[]

    // Group link only after a verified payment AND an issued invoice.
    let confirmation: Confirmation = 'no-document'
    if (document_number) {
      const event = await getPaidEvent(EVENT_SLUG)
      const r = rows[0]
      const dates = rows.map((x) => DATE_LABEL[x.event_date] ?? x.event_date).join(' + ')
      const ok = event
        ? await sendPaidConfirmation({
            to: r.email,
            firstName: r.first_name,
            event,
            dates,
            documentNumber: document_number,
            documentUrl: document_url,
            amount: totalAmount,
            summary: [
              ['קבוצה', GROUP_LABEL[r.group_type] ?? r.group_type],
              ['אזור', AREA_LABEL[r.area] ?? r.area],
              ['תאריכים', dates],
            ],
            isTest: false,
          })
        : false
      confirmation = ok ? 'sent' : 'failed'
      if (ok) await db.from(TABLE).update({ confirmation_sent_at: paidAt }).in('id', ids)
    }
    void notifyBennyPaid(rows, confirmation, document_number, document_url)
  }

  return new NextResponse('ok')
}
