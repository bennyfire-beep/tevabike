import { NextRequest, NextResponse } from 'next/server'
import { adminDb } from '@/lib/admin-api'
import { MAX_EMAIL, MAX_FIRST_NAME, MAX_LAST_NAME } from '@/lib/payment-links'
import { ICREDIT_API, RIVHIT_DOC_INVOICE_RECEIPT, newCode } from '@/lib/payment-links-server'
import { MAX_GIFT, MAX_GIFT_MESSAGE, MAX_GIFT_NAME, MIN_GIFT, parseGiftAmount } from '@/lib/gift-cards'

// ============================================================
// נתיב: app/api/gift/route.ts
// POST → הזמנת גיפט קארד: שומר כרטיס "ממתין" ופותח עמוד תשלום ב-iCredit.
// הכרטיס הופך לפעיל רק אחרי אימות התשלום (app/api/gift/ipn).
// ============================================================

export const dynamic = 'force-dynamic'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

export async function POST(req: NextRequest) {
  const token = process.env.ICREDIT_PRIVATE_TOKEN
  const db = adminDb()
  if (!token || !db) {
    console.error('[gift] ICREDIT_PRIVATE_TOKEN or Supabase keys are not set')
    return fail('הרכישה לא זמינה כרגע. נסו שוב מאוחר יותר או התקשרו לבני 052-5708084', 503)
  }

  const body = await req.json().catch(() => null)
  const str = (k: string) => String(body?.[k] ?? '').trim()
  const amount = parseGiftAmount(body?.amount)
  const recipient_name = str('recipient_name')
  const from_name = str('from_name')
  const message = str('message')
  const first = str('first_name')
  const last = str('last_name')
  const email = str('email').toLowerCase()
  const phone = str('phone').replace(/[^\d+]/g, '')

  if (amount === null) return fail(`אפשר לבחור סכום בשקלים שלמים, בין ${MIN_GIFT} ל-${MAX_GIFT}`, 400)
  if (!recipient_name || !from_name) return fail('חסר למי המתנה או ממי', 400)
  if (recipient_name.length > MAX_GIFT_NAME || from_name.length > MAX_GIFT_NAME) return fail('השם על הכרטיס ארוך מדי', 400)
  if (message.length > MAX_GIFT_MESSAGE) return fail('הברכה ארוכה מדי', 400)
  if (!first || !last) return fail('חסרים שם פרטי ושם משפחה', 400)
  if (first.length > MAX_FIRST_NAME || last.length > MAX_LAST_NAME) return fail('השם ארוך מדי', 400)
  if (!EMAIL.test(email) || email.length > MAX_EMAIL) return fail('כתובת מייל לא תקינה', 400)
  if (phone.length < 9 || phone.length > 15) return fail('מספר נייד לא תקין', 400)

  const { data: card, error } = await db
    .from('gift_cards')
    .insert({
      code: newCode(), amount, recipient_name, from_name, message: message || null,
      buyer_name: `${first} ${last}`, buyer_email: email, buyer_phone: phone,
    })
    .select('id, code')
    .single()
  if (error) {
    console.error('[gift] insert failed:', error.message)
    return fail('שגיאת שרת. נסו שוב בעוד רגע.', 500)
  }

  const origin = req.nextUrl.origin
  let page: { URL?: string; Status?: number; DebugMessage?: string | null } = {}
  try {
    const res = await fetch(`${ICREDIT_API}/GetUrl`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        GroupPrivateToken: token,
        Items: [{ UnitPrice: amount, Quantity: 1, Description: 'גיפט קארד טבע בייק' }],
        PriceIncludeVAT: true,
        RedirectURL: `${origin}/gift/${card.code}`,
        FailRedirectURL: `${origin}/gift?payment=failed`,
        IPNURL: `${origin}/api/gift/ipn`,
        CustomerFirstName: first,
        CustomerLastName: last,
        EmailAddress: email,
        PhoneNumber: phone,
        Custom1: card.id,
        Order: card.code,
        DocumentType: RIVHIT_DOC_INVOICE_RECEIPT,
        DocumentLanguage: 'he',
        SendMail: true,
      }),
      cache: 'no-store',
    })
    page = await res.json()
  } catch (e) {
    console.error('[gift] iCredit GetUrl failed:', e)
  }
  if (page.Status !== 0 || !page.URL) {
    console.error('[gift] iCredit GetUrl refused:', page.Status, page.DebugMessage)
    return fail('לא הצלחנו לפתוח את עמוד התשלום. נסו שוב בעוד רגע.', 502)
  }
  return NextResponse.json({ ok: true, payUrl: page.URL })
}
