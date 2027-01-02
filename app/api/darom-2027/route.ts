import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { whatsappOptinFields } from '@/lib/whatsapp-optin'
import { whatsappConsentFields } from '@/lib/whatsapp-consent'
import { remindToPay } from '@/lib/payment-reminder'
import { getPaidEvent, isValidTestCode, priceOf } from '@/lib/paid-events'
import { vanSeatsTaken } from '@/lib/darom-2027-server'
import {
  EVENT_SLUG, FOOD_OPTIONS, ICREDIT_API, REGISTRATION_OPEN, TEST_LINK_ENABLED, RIVHIT_DOC_INVOICE_RECEIPT, TEST_PRICE, TRIP_TITLE, VAN_SEATS, isBike, isDoubleWith, isRoom, isTransport,
} from '@/lib/darom-2027'

// ============================================================
// נתיב: app/api/darom-2027/route.ts
// טיול הדרום 26–28.1.2027: הרשמה ומעבר לתשלום.
// POST: מאמת את הטופס, שומר הרשמה בסטטוס 'pending', מבקש מ-iCredit
//        עמוד תשלום על הסכום של סוג החדר ומחזיר את הכתובת שלו.
// המקום נשמר רק אחרי תשלום מוצלח: app/api/darom-2027/ipn מסמן 'paid'.
// ============================================================

export const dynamic = 'force-dynamic'

const TABLE = 'darom_2027_registrations'

const admin = () =>
  createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  )

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const str = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max)
const bad = (error: string) => NextResponse.json({ error }, { status: 400 })

export async function POST(req: NextRequest) {
  const token = process.env.ICREDIT_PRIVATE_TOKEN
  if (!token) {
    console.error('[darom-2027] ICREDIT_PRIVATE_TOKEN is not set')
    return NextResponse.json({ error: 'התשלום עדיין לא מחובר. נסו שוב מאוחר יותר או התקשרו לבני.' }, { status: 503 })
  }

  let body: Record<string, unknown>
  try { body = await req.json() } catch { return bad('בקשה לא תקינה') }

  const first_name = str(body.first_name, 60)
  const last_name = str(body.last_name, 60)
  const email = str(body.email, 120).toLowerCase()
  const phone = str(body.phone, 20)
  const room = body.room
  const transport = isTransport(body.transport) ? body.transport : null
  const pickup = transport === 'van' ? str(body.pickup, 120) || null : null
  const double_with = body.room === 'double' && isDoubleWith(body.double_with) ? body.double_with : null
  const roommate = double_with === 'known' ? str(body.roommate, 120) || null : null
  const food = Array.isArray(body.food)
    ? FOOD_OPTIONS.filter((f) => (body.food as unknown[]).includes(f))
    : []
  const allergies = str(body.allergies, 500)
  const medical_notes = str(body.medical_notes, 1000)

  if (!first_name || !last_name) return bad('חסרים שם פרטי ושם משפחה')
  if (!EMAIL.test(email)) return bad('כתובת מייל לא תקינה')
  if (phone.replace(/\D/g, '').length < 9) return bad('מספר נייד לא תקין')
  if (!isBike(body.bike)) return bad('יש לבחור איזה אופניים')
  if (!transport) return bad('יש לבחור הסעה או הגעה עצמאית')
  if (transport === 'van' && !pickup) return bad('יש לכתוב מאיפה מצטרפים להסעה')
  if (transport === 'van' && (await vanSeatsTaken()) >= VAN_SEATS)
    return bad('ההסעה התמלאה. אפשר להירשם עם הגעה עצמאית, או להתקשר לבני 052-5708084')
  if (!isRoom(room)) return bad('יש לבחור סוג חדר')
  if (room === 'double' && !double_with) return bad('בחדר זוגי: יש לבחור עם מי בחדר')
  if (double_with === 'known' && !roommate) return bad('יש לכתוב את שם השותף/ה לחדר')
  if (food.length === 0) return bad('יש לסמן העדפת אוכל')
  if (!allergies) return bad('יש למלא רגישות או אלרגיה במזון (אפשר לכתוב "אין")')
  if (body.health !== 'fit' && body.health !== 'unfit') return bad('יש למלא הצהרת בריאות')
  if (body.health === 'unfit') return bad('מי שאינו כשיר לטיול לא יכול להירשם. לשאלות: בני 052-5708084')
  if (!medical_notes) return bad('יש למלא את שדה הבעיה הרפואית (אפשר לכתוב "אין")')
  if (body.photo !== 'yes' && body.photo !== 'no') return bad('יש לבחור אם מאשרים צילום ופרסום')
  if (body.terms !== true) return bad('יש לאשר את תנאי הביטול והאחריות')

  // The test link /darom-2027?test=<paid_events.test_code> charges TEST_PRICE
  // and the row is flagged is_test, so a test never counts as a real spot.
  // Without a valid code (or with the code cleared) everyone pays the room price.
  const is_test = TEST_LINK_ENABLED && await isValidTestCode(EVENT_SLUG, body.test)
  if (!REGISTRATION_OPEN && !is_test) return bad('ההרשמה עדיין לא נפתחה')
  // Prices come from paid_events (coordinator screen), never from the client.
  const event = await getPaidEvent(EVENT_SLUG)
  const roomPrice = event ? priceOf(event, room) : null
  if (!roomPrice) {
    console.error('[darom-2027] no price for room', room, 'in paid_events')
    return NextResponse.json({ error: 'לא הצלחנו לקבוע את המחיר. נסו שוב או התקשרו לבני.' }, { status: 503 })
  }
  const price = is_test ? TEST_PRICE : roomPrice.price
  const db = admin()

  const { data: reg, error: insErr } = await db
    .from(TABLE)
    .insert({
      first_name, last_name, email, phone, bike: body.bike, transport, pickup, room, double_with, roommate, food, allergies,
      health_fit: true, medical_notes, photo_consent: body.photo === 'yes',
      terms_consent: true, amount: price, is_test,
      ...whatsappOptinFields(body.whatsapp_optin === true, 'darom_2027'),
      ...whatsappConsentFields(body.whatsapp_consent === true),
    })
    .select('id')
    .single()

  if (insErr || !reg) {
    console.error('[darom-2027] insert failed:', insErr)
    return NextResponse.json({ error: 'לא הצלחנו לשמור. נסו שוב.' }, { status: 500 })
  }

  // ── iCredit payment page for this registration ──
  const origin = req.nextUrl.origin
  const description = `${is_test ? '[בדיקה] ' : ''}${event?.title ?? TRIP_TITLE} 26–28.1.2027 · ${roomPrice.label}`
  let page: { URL?: string; Status?: number; PrivateSaleToken?: string; PublicSaleToken?: string; DebugMessage?: string | null }
  try {
    const res = await fetch(`${ICREDIT_API}/GetUrl`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        GroupPrivateToken: token,
        Items: [{ UnitPrice: price, Quantity: 1, Description: description }],
        PriceIncludeVAT: true,
        RedirectURL: `${origin}/darom-2027/paid`,
        FailRedirectURL: `${origin}/darom-2027?payment=failed`,
        IPNURL: `${origin}/api/darom-2027/ipn`,
        CustomerFirstName: first_name,
        CustomerLastName: last_name,
        EmailAddress: email,
        PhoneNumber: phone,
        Custom1: reg.id,
        Order: `darom-2027 ${reg.id}`,
        DocumentType: RIVHIT_DOC_INVOICE_RECEIPT,
        DocumentLanguage: 'he',
        SendMail: true,
      }),
      cache: 'no-store',
    })
    page = await res.json()
  } catch (e) {
    console.error('[darom-2027] iCredit GetUrl failed:', e)
    page = {}
  }

  if (page.Status !== 0 || !page.URL) {
    console.error('[darom-2027] iCredit GetUrl refused:', page.Status, page.DebugMessage)
    await db.from(TABLE).update({ status: 'cancelled' }).eq('id', reg.id)
    return NextResponse.json({ error: 'לא הצלחנו לפתוח את עמוד התשלום. נסו שוב בעוד רגע.' }, { status: 502 })
  }

  // iCredit appends ?Token=<public sale token> to RedirectURL; the thank-you
  // page finds the registration by it and shows the group link only once paid.
  let publicToken = page.PublicSaleToken ?? null
  if (!publicToken) {
    try { publicToken = new URL(page.URL).searchParams.get('Token') } catch { publicToken = null }
  }
  await db.from(TABLE).update({
    icredit_private_sale_token: page.PrivateSaleToken ?? null,
    icredit_public_sale_token: publicToken,
  }).eq('id', reg.id)

  // Registered in the bot's chat: whoever does not get to pay receives the link by email.
  const reminder = body.via === 'bot' && !is_test && await remindToPay(db, { ref: `darom:${reg.id}`, to: email, firstName: first_name, activity: `${event?.title ?? TRIP_TITLE}, 26–28.1.2027`, amount: price, payUrl: page.URL })
  return NextResponse.json({ ok: true, payUrl: page.URL, price, reminder })
}
