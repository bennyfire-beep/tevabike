import { NextRequest, NextResponse } from 'next/server'
import { adminDb } from '@/lib/admin-api'
import { shekels } from '@/lib/payment-links'
import { ICREDIT_API } from '@/lib/payment-links-server'
import { GOOD_FOR, VALID_YEARS, hebDate, showCode } from '@/lib/gift-cards'
import { BENNY_EMAIL, sendEmail } from '@/lib/tshirt-order-email'

// ============================================================
// נתיב: app/api/gift/ipn/route.ts
// iCredit IPN for gift cards. Same rules as app/api/pay/ipn: nothing in the
// message is trusted, the sale is confirmed with iCredit's Verify for OUR
// stored amount, and only then the card becomes active and is emailed to the
// buyer. A second, different sale on one card is a double charge: Benny is told.
// ============================================================

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

async function mail(to: string, subject: string, html: string) {
  try {
    if (!(await sendEmail(to, undefined, subject, html))) console.error('[gift/ipn] email was not sent:', subject)
  } catch (e) {
    console.error('[gift/ipn] email failed (payment was still recorded):', e)
  }
}

export async function POST(req: NextRequest) {
  const token = process.env.ICREDIT_PRIVATE_TOKEN
  const db = adminDb()
  if (!token || !db) {
    console.error('[gift/ipn] ICREDIT_PRIVATE_TOKEN or Supabase keys are not set')
    return new NextResponse('not configured', { status: 503 })
  }

  const ipn = new URLSearchParams(await req.text())
  const id = ipn.get('Custom1') ?? ''
  const saleId = (ipn.get('SaleId') ?? '').toLowerCase()
  if (!UUID.test(id) || !UUID.test(saleId)) return new NextResponse('bad request', { status: 400 })

  const { data: card, error: readErr } = await db
    .from('gift_cards')
    .select('id, code, amount, buyer_name, buyer_email, buyer_phone, recipient_name, icredit_sale_id')
    .eq('id', id)
    .maybeSingle()
  if (readErr) {
    console.error('[gift/ipn] read failed:', readErr.message)
    return new NextResponse('error', { status: 500 }) // iCredit can resend
  }
  if (!card) return new NextResponse('not found', { status: 404 })
  if (card.icredit_sale_id === saleId) return new NextResponse('ok') // replay

  const amount = Number(card.amount)
  try {
    const res = await fetch(`${ICREDIT_API}/Verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ GroupPrivateToken: token, SaleId: saleId, TotalAmount: amount }),
      cache: 'no-store',
    })
    const v = await res.json()
    if (v?.Status !== 'VERIFIED') {
      console.error('[gift/ipn] Verify refused:', v?.Status, 'card', id)
      return new NextResponse('not verified', { status: 400 })
    }
  } catch (e) {
    console.error('[gift/ipn] Verify call failed:', e)
    return new NextResponse('error', { status: 502 }) // iCredit can resend
  }

  const now = new Date()
  const expires = new Date(now)
  expires.setFullYear(expires.getFullYear() + VALID_YEARS)
  const { data: updated, error: upErr } = await db
    .from('gift_cards')
    .update({
      status: 'active',
      icredit_sale_id: saleId,
      paid_at: now.toISOString(),
      expires_at: expires.toISOString(),
      document_number: ipn.get('DocumentNum') || null,
      document_url: ipn.get('DocumentURL') || null,
    })
    .eq('id', id)
    .eq('status', 'pending')
    .select('id')
  if (upErr) {
    console.error('[gift/ipn] update failed:', upErr.message)
    // 23505: this sale already paid for a different card.
    return new NextResponse('error', { status: upErr.code === '23505' ? 409 : 500 })
  }

  const about = `${esc(card.buyer_name)} · ${esc(card.buyer_phone)} · ${esc(card.buyer_email)}`
  if (!updated?.length) {
    // Either a second charge, or the same IPN handled twice at the same moment.
    const { data: again } = await db.from('gift_cards').select('icredit_sale_id').eq('id', id).maybeSingle()
    if (again && again.icredit_sale_id !== saleId)
      await mail(BENNY_EMAIL, `⚠️ חיוב כפול ${shekels(amount)}: גיפט קארד`,
        `<div dir="rtl"><h2>הלקוח שילם פעמיים על אותו גיפט קארד. יש לזכות תשלום אחד ב-iCredit</h2><p>${about}</p></div>`)
    return new NextResponse('ok')
  }

  const url = `${req.nextUrl.origin}/gift/${card.code}`
  await mail(card.buyer_email, `הגיפט קארד ל${card.recipient_name} מוכן 🎁`, `
    <div dir="rtl" style="font-family:Heebo,Arial,sans-serif;background:#0C1814;color:#F5F2EE;padding:32px 24px;border-radius:16px;max-width:520px;margin:0 auto">
      <h1 style="color:#D4288A;font-size:24px;margin:0 0 12px">הגיפט קארד ל${esc(card.recipient_name)} מוכן!</h1>
      <p style="margin:0 0 20px;line-height:1.6">שלחו את הקישור הזה למי שמקבל את המתנה. הסכום והברכה מופיעים בו.</p>
      <p style="margin:0 0 20px"><a href="${url}" style="background:#D4288A;color:#fff;padding:14px 24px;border-radius:10px;font-weight:700;text-decoration:none;display:inline-block">לכרטיס המתנה</a></p>
      <p style="margin:0 0 6px"><b>סכום:</b> ${shekels(amount)}</p>
      <p style="margin:0 0 6px"><b>קוד:</b> <span dir="ltr">${showCode(card.code)}</span></p>
      <p style="margin:0 0 6px"><b>בתוקף עד:</b> ${hebDate(expires.toISOString())}</p>
      <p style="margin:0 0 20px"><b>למימוש על:</b> ${GOOD_FOR}</p>
      <p style="color:#9FB3A8;font-size:13px;line-height:1.6">למימוש או לביטול: בני 052-5708084. מי שמחזיק בקישור יכול לממש את הכרטיס, אז כדאי לשמור עליו.</p>
    </div>`)
  await mail(BENNY_EMAIL, `🎁 נמכר גיפט קארד: ${shekels(amount)}`,
    `<div dir="rtl"><h2>נמכר גיפט קארד על ${shekels(amount)}</h2><p>${about}</p><p>עבור: ${esc(card.recipient_name)}</p><p>${ipn.get('DocumentNum') ? `חשבונית מס קבלה ${esc(ipn.get('DocumentNum'))}` : 'לא התקבל מסמך מ-iCredit, לבדוק ברווחית'}</p></div>`)
  return new NextResponse('ok')
}
