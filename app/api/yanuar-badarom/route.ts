import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { whatsappOptinFields } from '@/lib/whatsapp-optin'
import { createPaymentUrl } from '@/lib/icredit'
import { FOOD_OPTIONS, ROOMS, TEST_PAYMENT, TRIP_SLUG, TRIP_TITLE, isRoom, testPaymentAllowed } from '@/lib/yanuar-badarom'

// ============================================================
// נתיב: app/api/yanuar-badarom/route.ts
// הרשמה לטיול "ינואר בדרום" 27–29.1.2027.
// POST — שומר את ההרשמה (status=pending) ומחזיר קישור לעמוד תשלום של iCredit
//        עם הסכום לפי סוג החדר. התשלום מאושר רק ב-IPN (./ipn/route.ts).
// ============================================================

export const dynamic = 'force-dynamic'

const TABLE = 'south_trip_registrations'
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const admin = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  })

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const t = (k: string, max = 200) => String(body[k] ?? '').trim().slice(0, max)

    const first_name = t('first_name', 60)
    const last_name = t('last_name', 60)
    const email = t('email', 120)
    const phone = t('phone', 20)
    const room = body.room
    const roommate = t('roommate', 120) || null
    const food = (Array.isArray(body.food) ? body.food : []).filter((f: unknown) =>
      (FOOD_OPTIONS as readonly unknown[]).includes(f)
    ) as string[]
    const food_other = t('food_other', 200) || null
    const allergies = t('allergies', 300)
    const medical_notes = t('medical_notes', 500)

    if (!first_name || !last_name) return NextResponse.json({ error: 'חסרים שם פרטי ושם משפחה' }, { status: 400 })
    if (!EMAIL.test(email)) return NextResponse.json({ error: 'כתובת מייל לא תקינה' }, { status: 400 })
    if (phone.replace(/\D/g, '').length < 9) return NextResponse.json({ error: 'מספר טלפון לא תקין' }, { status: 400 })
    const isTest = room === 'test' && testPaymentAllowed()
    if (!isRoom(room) && !isTest) return NextResponse.json({ error: 'יש לבחור סוג חדר' }, { status: 400 })
    if (food.length === 0 && !food_other) return NextResponse.json({ error: 'יש לבחור העדפת אוכל' }, { status: 400 })
    if (!allergies) return NextResponse.json({ error: 'יש למלא רגישות או אלרגיה (או לכתוב "אין")' }, { status: 400 })
    if (body.health_ok !== true) {
      return NextResponse.json({ error: 'ההרשמה פתוחה רק למי שמצהיר/ה שהוא/היא כשיר/ה לרכיבה. לשאלות: 052-5708084' }, { status: 400 })
    }
    if (!medical_notes) return NextResponse.json({ error: 'יש למלא פירוט רפואי (או לכתוב "אין")' }, { status: 400 })
    if (typeof body.photo_consent !== 'boolean') return NextResponse.json({ error: 'יש לבחור לגבי צילום ופרסום' }, { status: 400 })
    if (body.terms !== true) return NextResponse.json({ error: 'יש לאשר את תנאי הביטול והאחריות' }, { status: 400 })

    const r = isTest ? TEST_PAYMENT : ROOMS[room as keyof typeof ROOMS]
    const db = admin()
    const { data: reg, error: insErr } = await db
      .from(TABLE)
      .insert({
        trip: TRIP_SLUG,
        first_name, last_name, email, phone, room: isTest ? 'test' : room, roommate, food, food_other, allergies,
        health_ok: true, medical_notes, photo_consent: body.photo_consent,
        terms_accepted: true, terms_accepted_at: new Date().toISOString(),
        amount: r.price,
        ...whatsappOptinFields(body.whatsapp_optin === true, 'yanuar_badarom'),
      })
      .select('id')
      .single()

    if (insErr || !reg) {
      console.error('[yanuar-badarom] insert failed:', insErr)
      return NextResponse.json({ error: 'לא הצלחנו לשמור. נסו שוב.' }, { status: 500 })
    }

    const origin = req.nextUrl.origin
    try {
      const pay = await createPaymentUrl({
        amount: r.price,
        catalogNumber: r.catalog,
        description: `${TRIP_TITLE} 27–29.1.2027 · ${r.label}`,
        firstName: first_name,
        lastName: last_name,
        email,
        phone,
        reference: reg.id,
        redirectUrl: `${origin}/yanuar-badarom?paid=1`,
        ipnUrl: `${origin}/api/yanuar-badarom/ipn`,
      }, isTest ? 'live' : undefined)
      await db.from(TABLE).update({ icredit_mode: pay.mode, icredit_sale_token: pay.saleToken }).eq('id', reg.id)
      return NextResponse.json({ ok: true, payUrl: pay.url, amount: r.price })
    } catch (e) {
      console.error('[yanuar-badarom] payment link failed:', e)
      return NextResponse.json(
        { ok: true, payUrl: null, amount: r.price, error: 'ההרשמה נשמרה, אבל עמוד התשלום לא נפתח. בני ישלח לך קישור לתשלום.' },
        { status: 200 }
      )
    }
  } catch (e) {
    console.error('[yanuar-badarom] POST error:', e)
    return NextResponse.json({ error: 'שגיאת שרת' }, { status: 500 })
  }
}
