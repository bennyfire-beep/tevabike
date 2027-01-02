import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { FULL_NAME_ERROR, splitFullName } from '@/lib/full-name'
import { whatsappOptinFields } from '@/lib/whatsapp-optin'
import { whatsappConsentFields } from '@/lib/whatsapp-consent'
import { remindToPay } from '@/lib/payment-reminder'
import { getPaidEvent, isValidTestCode, priceOf } from '@/lib/paid-events'
import { placesTaken } from '@/lib/sleep-ride-2027-server'
import {
  CAMP_DATES_SHORT, CAPACITY, EVENT_SLUG, ICREDIT_API, PAGE_PATH, REGISTRATION_OPEN, RIVHIT_DOC_INVOICE_RECEIPT, TABLE, TEST_LINK_ENABLED, TEST_PRICE, TIERS, isTier,
} from '@/lib/sleep-ride-2027'

// ============================================================
// נתיב: app/api/sleep-and-ride-2027/route.ts
// מחנה Sleep & Ride 21–22.1.2027: הרשמה ומעבר לתשלום.
// POST: מאמת את הטופס, בודק שנשאר מקום (עד CAPACITY בשני התעריפים יחד),
//        שומר הרשמה בסטטוס 'pending', מבקש מ-iCredit עמוד תשלום על מחיר
//        התעריף (paid_events, כולל מע״מ, סופי) ומחזיר את הכתובת שלו.
// המקום נשמר סופית רק אחרי תשלום מוצלח: ipn/route.ts מסמן 'paid'.
// ============================================================

export const dynamic = 'force-dynamic'

const admin = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  })

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const str = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max)
const phoneOk = (p: string) => p.replace(/\D/g, '').length >= 9
const bad = (error: string) => NextResponse.json({ error }, { status: 400 })
const FULL = 'המחנה מלא. אפשר לכתוב לנו בוואטסאפ ונעדכן אם יתפנה מקום.'

export async function POST(req: NextRequest) {
  const token = process.env.ICREDIT_PRIVATE_TOKEN
  if (!token) {
    console.error('[sleep-ride-2027] ICREDIT_PRIVATE_TOKEN is not set')
    return NextResponse.json({ error: 'התשלום עדיין לא מחובר. נסו שוב מאוחר יותר.' }, { status: 503 })
  }

  let body: Record<string, unknown>
  try { body = await req.json() } catch { return bad('בקשה לא תקינה') }

  const rider_first_name = str(body.rider_first_name, 60)
  const rider_last_name = str(body.rider_last_name, 60)
  const rider_age = str(body.rider_age, 10)
  const rider_group = str(body.rider_group, 80) || null
  const tier = body.tier
  const parent_name = str(body.parent_name, 120)
  const parent_phone = str(body.parent_phone, 20)
  const parent_email = str(body.parent_email, 120).toLowerCase()
  const city = str(body.city, 80)
  const emergency_name = str(body.emergency_name, 120)
  const emergency_phone = str(body.emergency_phone, 20)
  const allergies = str(body.allergies, 500)
  const medical_notes = str(body.medical_notes, 1000)
  const consent_parent_name = str(body.consent_parent_name, 120)

  // ₪1 test link: charges TEST_PRICE, row flagged is_test (never a real place).
  const is_test = TEST_LINK_ENABLED && await isValidTestCode(EVENT_SLUG, body.test)
  if (!REGISTRATION_OPEN && !is_test) return bad('ההרשמה עדיין לא נפתחה')

  if (!rider_first_name || !rider_last_name) return bad('חסרים שם פרטי ושם משפחה של הרוכב/ת')
  if (!/^\d{1,2}$/.test(rider_age)) return bad('יש למלא גיל')
  if (!isTier(tier)) return bad('יש לבחור תעריף')
  const payer = splitFullName(parent_name)
  if (!payer) return bad(FULL_NAME_ERROR)
  if (!phoneOk(parent_phone)) return bad('מספר הנייד של ההורה לא תקין')
  if (!EMAIL.test(parent_email)) return bad('כתובת המייל לא תקינה')
  if (!city) return bad('חסר יישוב')
  if (!emergency_name || !phoneOk(emergency_phone)) return bad('יש למלא איש קשר לחירום וטלפון')
  if (!allergies) return bad('יש למלא אלרגיות ורגישויות למזון (אפשר לכתוב "אין")')
  if (!medical_notes) return bad('יש למלא צרכים רפואיים (אפשר לכתוב "אין")')
  if (body.photo !== 'yes' && body.photo !== 'no') return bad('יש לבחור אם מאשרים צילום ופרסום')
  if (body.consent !== true || !consent_parent_name) return bad('יש לאשר את הצהרת ההורה ולמלא את שם ההורה החותם')

  // Price from paid_events (coordinator screen), never from the client.
  const event = await getPaidEvent(EVENT_SLUG)
  const tierPrice = event ? priceOf(event, tier) : null
  if (!tierPrice) {
    console.error('[sleep-ride-2027] no price for tier', tier, 'in paid_events')
    return NextResponse.json({ error: 'לא הצלחנו לקבוע את המחיר. נסו שוב מאוחר יותר.' }, { status: 503 })
  }

  const price = is_test ? TEST_PRICE : tierPrice.price

  if (!is_test && (await placesTaken()) >= CAPACITY) return bad(FULL)

  const db = admin()
  const { data: reg, error: insErr } = await db
    .from(TABLE)
    .insert({
      rider_first_name, rider_last_name, rider_age, rider_group, tier,
      parent_name, parent_phone, parent_email, city, emergency_name, emergency_phone,
      allergies, medical_notes, photo_consent: body.photo === 'yes',
      consent_parent_name, consent_approved: true,
      amount: price, is_test,
      ...whatsappOptinFields(body.whatsapp_optin === true, 'sleep_ride_2027'),
      ...whatsappConsentFields(body.whatsapp_consent === true),
    })
    .select('id')
    .single()

  if (insErr || !reg) {
    console.error('[sleep-ride-2027] insert failed:', insErr)
    return NextResponse.json({ error: 'לא הצלחנו לשמור. נסו שוב.' }, { status: 500 })
  }

  // Two parents submitting at the same moment for the last place: recount
  // with this row included and give the place back if it went over.
  if (!is_test && (await placesTaken()) > CAPACITY) {
    await db.from(TABLE).update({ status: 'cancelled' }).eq('id', reg.id)
    return bad(FULL)
  }

  // ── iCredit payment page for this registration ──
  const origin = req.nextUrl.origin
  const description = `${is_test ? '[בדיקה] ' : ''}${event?.title ?? 'מחנה Sleep & Ride'} ${CAMP_DATES_SHORT} · ${TIERS[tier].label} · ${rider_first_name} ${rider_last_name}`
  let page: { URL?: string; Status?: number; PrivateSaleToken?: string; PublicSaleToken?: string; DebugMessage?: string | null }
  try {
    const res = await fetch(`${ICREDIT_API}/GetUrl`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        GroupPrivateToken: token,
        Items: [{ UnitPrice: price, Quantity: 1, Description: description }],
        PriceIncludeVAT: true,
        RedirectURL: `${origin}${PAGE_PATH}/paid`,
        FailRedirectURL: `${origin}${PAGE_PATH}?payment=failed#register`,
        IPNURL: `${origin}/api/sleep-and-ride-2027/ipn`,
        CustomerFirstName: payer.first,
        CustomerLastName: payer.last,
        EmailAddress: parent_email,
        PhoneNumber: parent_phone,
        Custom1: reg.id,
        Order: `${EVENT_SLUG} ${reg.id}`,
        DocumentType: RIVHIT_DOC_INVOICE_RECEIPT,
        DocumentLanguage: 'he',
        SendMail: true,
      }),
      cache: 'no-store',
    })
    page = await res.json()
  } catch (e) {
    console.error('[sleep-ride-2027] iCredit GetUrl failed:', e)
    page = {}
  }

  if (page.Status !== 0 || !page.URL) {
    console.error('[sleep-ride-2027] iCredit GetUrl refused:', page.Status, page.DebugMessage)
    await db.from(TABLE).update({ status: 'cancelled' }).eq('id', reg.id)
    return NextResponse.json({ error: 'לא הצלחנו לפתוח את עמוד התשלום. נסו שוב בעוד רגע.' }, { status: 502 })
  }

  let publicToken = page.PublicSaleToken ?? null
  if (!publicToken) {
    try { publicToken = new URL(page.URL).searchParams.get('Token') } catch { publicToken = null }
  }
  await db.from(TABLE).update({
    icredit_private_sale_token: page.PrivateSaleToken ?? null,
    icredit_public_sale_token: publicToken,
  }).eq('id', reg.id)

  // Registered in the bot's chat: whoever does not get to pay receives the link by email.
  const reminder = body.via === 'bot' && !is_test && await remindToPay(db, { ref: `sleep-ride:${reg.id}`, to: parent_email, firstName: payer.first, activity: `${event?.title ?? 'מחנה Sleep & Ride'}, ${CAMP_DATES_SHORT}`, amount: price, payUrl: page.URL })
  return NextResponse.json({ ok: true, payUrl: page.URL, price, reminder })
}
