import { NextRequest, NextResponse } from 'next/server'
import { adminDb } from '@/lib/admin-api'
import { TABLE, payPath, shekels } from '@/lib/payment-links'
import { ICREDIT_API } from '@/lib/payment-links-server'
import { BENNY_EMAIL, sendEmail } from '@/lib/tshirt-order-email'
import { paidSoNoReminder } from '@/lib/payment-reminder'
import { markShopOrderPaid } from '@/lib/shop-order-payment'
import { markClothingPaid } from '@/lib/tshirt-stock-server'

// ============================================================
// נתיב: app/api/pay/ipn/route.ts
// iCredit IPN for free-amount payment links.
//
// Nothing in the message is trusted: the link is found by Custom1 (our row id)
// and the sale is confirmed with iCredit's Verify for OUR stored amount.
// The invoice is issued in Rivhit by iCredit itself; only its number is kept.
//
// A verified payment is recorded even if the link was cancelled meanwhile: the
// money was taken. A second, different sale on a paid link is a double charge,
// so Benny gets an email to refund it.
// ============================================================

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

async function notifyBenny(subject: string, title: string, rows: [string, unknown][]) {
  try {
    const ok = await sendEmail(BENNY_EMAIL, undefined, subject, `<div dir="rtl" style="font-family:Arial,sans-serif">
      <h2 style="margin:0 0 12px">${esc(title)}</h2>
      <table style="border-collapse:collapse;font-size:15px">
        ${rows.map(([k, v]) => `<tr><td style="padding:6px 12px;font-weight:700">${esc(k)}</td><td style="padding:6px 12px">${esc(v || '—')}</td></tr>`).join('')}
      </table></div>`)
    if (!ok) console.error('[pay/ipn] notification email was not sent')
  } catch (e) {
    console.error('[pay/ipn] notification failed (payment was still recorded):', e)
  }
}

export async function POST(req: NextRequest) {
  const token = process.env.ICREDIT_PRIVATE_TOKEN
  const db = adminDb()
  if (!token || !db) {
    console.error('[pay/ipn] ICREDIT_PRIVATE_TOKEN or Supabase keys are not set')
    return new NextResponse('not configured', { status: 503 })
  }

  const ipn = new URLSearchParams(await req.text())
  const id = ipn.get('Custom1') ?? ''
  const saleId = (ipn.get('SaleId') ?? '').toLowerCase()
  if (!UUID.test(id) || !UUID.test(saleId)) return new NextResponse('bad request', { status: 400 })

  const { data: link, error: readErr } = await db
    .from(TABLE)
    .select('id, code, amount, description, status, customer_name, customer_phone, customer_email, icredit_sale_id')
    .eq('id', id)
    .maybeSingle()
  if (readErr) {
    console.error('[pay/ipn] read failed:', readErr.message)
    return new NextResponse('error', { status: 500 }) // iCredit can resend
  }
  if (!link) return new NextResponse('not found', { status: 404 })
  if (link.icredit_sale_id === saleId) return new NextResponse('ok') // replay

  // ── Ask iCredit whether this sale really happened, for the amount we expect ──
  const amount = Number(link.amount)
  try {
    const res = await fetch(`${ICREDIT_API}/Verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ GroupPrivateToken: token, SaleId: saleId, TotalAmount: amount }),
      cache: 'no-store',
    })
    const v = await res.json()
    if (v?.Status !== 'VERIFIED') {
      console.error('[pay/ipn] Verify refused:', v?.Status, 'link', id)
      return new NextResponse('not verified', { status: 400 })
    }
  } catch (e) {
    console.error('[pay/ipn] Verify call failed:', e)
    return new NextResponse('error', { status: 502 }) // iCredit can resend
  }

  const document_number = ipn.get('DocumentNum') || null
  const { data: updated, error: upErr } = await db
    .from(TABLE)
    .update({
      status: 'paid',
      icredit_sale_id: saleId,
      paid_at: new Date().toISOString(),
      document_type: Number(ipn.get('DocumentType')) || null,
      document_number,
      document_url: ipn.get('DocumentURL') || null,
    })
    .eq('id', id)
    .neq('status', 'paid')
    .select('id')
  if (upErr) {
    console.error('[pay/ipn] update failed:', upErr.message)
    // 23505: this sale already paid a different link.
    return new NextResponse('error', { status: upErr.code === '23505' ? 409 : 500 })
  }

  await paidSoNoReminder(db, `pay:${link.code}`)

  // Opened by the registration bot: show the registration as paid too. The
  // payment_links row stays the source of truth (see registrations/approve).
  if (updated?.length) {
    const { error: regErr } = await db
      .from('registrations')
      .update({ paid_at: new Date().toISOString(), sale_id: saleId })
      .eq('payment_url', payPath(link.code))
    if (regErr) console.error('[pay/ipn] marking the registration paid failed:', regErr.message)
  }
  // An order from /shop: mark it paid. For clothing that also takes it off the stock.
  const order = updated?.length ? [...(await markClothingPaid(db, id)), ...(await markShopOrderPaid(db, id))] : []

  const rows: [string, unknown][] = [
    ['סכום', shekels(amount)],
    ['עבור', link.description],
    ['שם', link.customer_name],
    ['טלפון', link.customer_phone],
    ['מייל', link.customer_email],
    ['חשבונית מס קבלה', document_number ? `מס' ${document_number}` : 'לא התקבל מסמך מ-iCredit, לבדוק בריווחית'],
    ...order,
  ]
  if (updated?.length) {
    await notifyBenny(`שולם ${shekels(amount)}: ${link.description}`, '💳 התקבל תשלום בקישור', rows)
  } else {
    // Either a second charge, or the same IPN handled twice at the same moment.
    const { data: now } = await db.from(TABLE).select('icredit_sale_id').eq('id', id).maybeSingle()
    if (now && now.icredit_sale_id !== saleId)
      await notifyBenny(`⚠️ חיוב כפול ${shekels(amount)}: ${link.description}`, 'הלקוח שילם פעמיים על אותו קישור. יש לזכות תשלום אחד ב-iCredit', rows)
  }
  return new NextResponse('ok')
}
