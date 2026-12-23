import { NextRequest, NextResponse } from 'next/server'
import { adminDb } from '@/lib/admin-api'
import { MAX_EMAIL, MAX_FIRST_NAME, MAX_LAST_NAME, TABLE, parseIsraeliId } from '@/lib/payment-links'
import { ICREDIT_API, RIVHIT_DOC_INVOICE_RECEIPT, getLinkByCode } from '@/lib/payment-links-server'

// ============================================================
// נתיב: app/api/pay/[code]/route.ts
// GET  → סטטוס הקישור (דף התודה בודק עד שהתשלום אושר)
// POST → הלקוח מילא פרטים לחשבונית: פותח עמוד תשלום ב-iCredit ומחזיר כתובת.
//        הסכום נלקח רק מהטבלה, אף פעם לא מהדפדפן.
// ============================================================

export const dynamic = 'force-dynamic'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

type Ctx = { params: Promise<{ code: string }> }

export async function GET(_req: NextRequest, { params }: Ctx) {
  try {
    const link = await getLinkByCode((await params).code)
    if (!link) return fail('הקישור לא נמצא', 404)
    return NextResponse.json({ status: link.status }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    console.error(e)
    return fail('שגיאת שרת', 500)
  }
}

export async function POST(req: NextRequest, { params }: Ctx) {
  const token = process.env.ICREDIT_PRIVATE_TOKEN
  const db = adminDb()
  if (!token || !db) {
    console.error('[pay] ICREDIT_PRIVATE_TOKEN or Supabase keys are not set')
    return fail('התשלום לא זמין כרגע. נסו שוב מאוחר יותר או התקשרו לבני 052-5708084', 503)
  }

  let link
  try { link = await getLinkByCode((await params).code) } catch (e) {
    console.error(e)
    return fail('שגיאת שרת. נסו שוב בעוד רגע.', 500)
  }
  if (!link) return fail('הקישור לא נמצא', 404)
  if (link.status === 'paid') return fail('התשלום הזה כבר בוצע', 409)
  if (link.status !== 'open') return fail('הקישור בוטל. לפרטים: בני 052-5708084', 409)

  const body = await req.json().catch(() => null)
  const first = String(body?.first_name ?? '').trim()
  const last = String(body?.last_name ?? '').trim()
  const email = String(body?.email ?? '').trim().toLowerCase()
  const phone = String(body?.phone ?? '').replace(/[^\d+]/g, '')
  if (!first || !last) return fail('חסרים שם פרטי ושם משפחה', 400)
  if (first.length > MAX_FIRST_NAME || last.length > MAX_LAST_NAME) return fail('השם ארוך מדי', 400)
  if (!EMAIL.test(email) || email.length > MAX_EMAIL) return fail('כתובת מייל לא תקינה', 400)
  if (phone.length < 9 || phone.length > 15) return fail('מספר נייד לא תקין', 400)

  // Goes to iCredit/Rivhit for the invoice only; never stored or logged here.
  const idNumber = parseIsraeliId(body?.id_number)
  if (!idNumber) return fail('מספר תעודת זהות לא תקין', 400)

  const origin = req.nextUrl.origin
  let page: { URL?: string; Status?: number; PrivateSaleToken?: string; DebugMessage?: string | null } = {}
  try {
    const res = await fetch(`${ICREDIT_API}/GetUrl`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        GroupPrivateToken: token,
        Items: [{ UnitPrice: link.amount, Quantity: 1, Description: link.description }],
        PriceIncludeVAT: true,
        RedirectURL: `${origin}/pay/${link.code}/paid`,
        FailRedirectURL: `${origin}/pay/${link.code}?payment=failed`,
        IPNURL: `${origin}/api/pay/ipn`,
        CustomerFirstName: first,
        CustomerLastName: last,
        EmailAddress: email,
        PhoneNumber: phone,
        IdNumber: Number(idNumber),
        Custom1: link.id,
        Order: link.code,
        DocumentType: RIVHIT_DOC_INVOICE_RECEIPT,
        DocumentLanguage: 'he',
        SendMail: true,
      }),
      cache: 'no-store',
    })
    page = await res.json()
  } catch (e) {
    console.error('[pay] iCredit GetUrl failed:', e)
  }
  if (page.Status !== 0 || !page.URL) {
    console.error('[pay] iCredit GetUrl refused:', page.Status, page.DebugMessage)
    return fail('לא הצלחנו לפתוח את עמוד התשלום. נסו שוב בעוד רגע.', 502)
  }

  // The link may have been paid in another tab meanwhile: touch open rows only.
  const { data: saved, error } = await db
    .from(TABLE)
    .update({
      customer_name: `${first} ${last}`, customer_email: email, customer_phone: phone,
      icredit_private_sale_token: page.PrivateSaleToken ?? null,
    })
    .eq('id', link.id)
    .eq('status', 'open')
    .select('id')
  if (error) {
    console.error('[pay] saving customer failed:', error.message)
    return fail('שגיאת שרת. נסו שוב בעוד רגע.', 500)
  }
  if (!saved?.length) return fail('הקישור כבר שולם או בוטל', 409)

  return NextResponse.json({ ok: true, payUrl: page.URL })
}
