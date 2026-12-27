import { NextRequest, NextResponse } from 'next/server'
import { MAX_EMAIL, MAX_FIRST_NAME, MAX_LAST_NAME } from '@/lib/payment-links'
import { getLinkByCode, openIcreditPage } from '@/lib/payment-links-server'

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

  const opened = await openIcreditPage(link, { first, last, email, phone }, req.nextUrl.origin)
  if ('error' in opened) return fail(opened.error, opened.status)
  return NextResponse.json({ ok: true, payUrl: opened.payUrl })
}
