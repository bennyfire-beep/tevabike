import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { buildICS } from '@/lib/ics'
import {
  EARLY_BIRD_SLOTS, FLIGHT_ESTIMATE, LAST_DAYS_TEXT, YOUTH_OPTIONS, YOUTH_SLUG,
  youthOption, youthOptionPrice, type YouthOptionId,
} from '@/lib/morzine-youth'

// ============================================================
// נתיב: app/api/morzine-youth-register/route.ts
// הרשמה לחופשת רכיבה לנוער במורזין 2027
//
// שומר את ההרשמה בטבלה המשותפת trip_registrations, תחת ה-trip
// שסלאגו morzine-2027-youth — כך שהיא נכנסת אוטומטית למערכת
// התזכורות (app/api/cron/trip-reminders/route.ts) בדיוק כמו
// נרשמי מורזין מבוגרים, בלי קוד נוסף.
// ============================================================

export const runtime = 'nodejs'
export const maxDuration = 30

const SLUG = YOUTH_SLUG

// המחירים והתאריכים ב-lib/morzine-youth.ts.
// מחיר השקה (שבועיים בלבד): 8 הנרשמים הפעילים הראשונים לאפשרות הזאת.
// ביטול משחרר מקום — הנרשם הבא בתור מקבל את מחיר ההשקה.
const ADMIN_EMAILS = ['bennyfire@gmail.com', 'talmatoki@gmail.com']
const FROM = 'טבע בייק <info@mail.tevabike.com>'

const MAX_FILE = 10 * 1024 * 1024 // 10MB
const OK_TYPES = ['image/jpeg', 'image/png', 'image/heic', 'image/webp', 'application/pdf']

// תמונת פנים לבייק-פס: מפעילת הרכבלים דורשת אותה לכל כרטיס של 8 ימים ומעלה.
// תמונה בלבד (לא PDF). הסיומת נקבעת לפי סוג הקובץ ולא לפי השם שהגיע מהדפדפן.
const FACE_EXT: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/heic': 'heic', 'image/webp': 'webp',
}

function db() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceKey) return null
  return createClient(url, serviceKey)
}

type Attachment = { filename: string; content: string; content_type?: string }

async function sendEmail(to: string[], subject: string, text: string, attachments?: Attachment[], replyTo?: string[]) {
  const key = process.env.RESEND_API_KEY
  if (!key) { console.error('[morzine-youth] RESEND_API_KEY not set'); return }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: FROM, to, subject, text, attachments, reply_to: replyTo }),
    })
    if (!res.ok) console.error('[morzine-youth] resend failed:', res.status, await res.text())
  } catch (err) {
    console.error('[morzine-youth] resend error:', err)
  }
}

// סופר נרשמים פעילים (לא מבוטלים) לאפשרות אחת של הטיול
async function countActiveRegistrations(supabase: NonNullable<ReturnType<typeof db>>, tripId: number, option: YouthOptionId) {
  const { count, error } = await supabase
    .from('trip_registrations')
    .select('id', { count: 'exact', head: true })
    .eq('trip_id', tripId)
    .eq('trip_option', option)
    .or('payment_status.is.null,payment_status.neq.cancelled')
  if (error) console.error('[morzine-youth] count failed:', error.message)
  return count ?? 0
}

// ---------- GET: פרטי הטיול (מחיר/מקדמה) לצורך תצוגה בדף ----------

export async function GET() {
  const supabase = db()
  if (!supabase) return NextResponse.json({ ok: false }, { status: 500 })

  const { data: trip } = await supabase
    .from('trips')
    .select('id, price_small_group, deposit_ils, trip_start, trip_end, is_open')
    .eq('slug', SLUG)
    .maybeSingle()

  if (!trip) return NextResponse.json({ ok: false }, { status: 404 })

  const twoWeeks = YOUTH_OPTIONS.two_weeks
  const activeCount = await countActiveRegistrations(supabase, trip.id, 'two_weeks')
  const earlyBirdSlotsLeft = Math.max(0, EARLY_BIRD_SLOTS - activeCount)

  return NextResponse.json({
    ok: true,
    price: youthOptionPrice(twoWeeks, activeCount),
    regularPrice: twoWeeks.regularPrice,
    earlyBirdPrice: twoWeeks.price,
    earlyBirdSlotsLeft,
    deposit: Number(trip.deposit_ils),
    tripStart: trip.trip_start,
    tripEnd: trip.trip_end,
    isOpen: trip.is_open,
  })
}

// ---------- POST: הרשמה ----------

export async function POST(req: NextRequest) {
  const supabase = db()
  if (!supabase) {
    console.error('[morzine-youth] Supabase env missing')
    return NextResponse.json({ ok: false, error: 'תקלה בשרת. נסו שוב או התקשרו 052-5708084' }, { status: 500 })
  }

  const { data: trip } = await supabase
    .from('trips')
    .select('id, title, deposit_ils, bank_details, payment_note, is_open, workshop_date, workshop_start, workshop_end, workshop_location')
    .eq('slug', SLUG)
    .maybeSingle()

  if (!trip || !trip.is_open) {
    return NextResponse.json({ ok: false, error: 'ההרשמה סגורה כרגע' }, { status: 404 })
  }

  const fd = await req.formData().catch(() => null)
  if (!fd) return NextResponse.json({ ok: false, error: 'בקשה לא תקינה' }, { status: 400 })

  const s = (k: string) => String(fd.get(k) ?? '').trim()

  const riderNameHe = s('rider_name_he')
  const riderNameEn = s('rider_name_en')
  const birthDate   = s('birth_date')
  const idNumber    = s('id_number')
  const riderPhone  = s('rider_phone')
  const parentPhone = s('parent_phone')
  const email       = s('email')
  const address     = s('address')
  const notes       = s('address') ? `כתובת מגורים: ${address}` : ''
  const option      = youthOption(s('trip_option'))
  const termsAccepted      = s('terms_accepted') === 'true'
  const healthDeclared     = s('health_declared') === 'true'
  const insuranceCommitted = s('insurance_committed') === 'true'

  if (!riderNameHe || !riderNameEn || !birthDate || !idNumber || !riderPhone || !parentPhone || !email || !address)
    return NextResponse.json({ ok: false, error: 'חסרים שדות חובה' }, { status: 400 })
  if (!option)
    return NextResponse.json({ ok: false, error: 'יש לבחור אפשרות: שבועיים או 19 יום' }, { status: 400 })
  if (!termsAccepted || !healthDeclared || !insuranceCommitted)
    return NextResponse.json({ ok: false, error: 'יש לאשר את כל ההצהרות כדי להירשם' }, { status: 400 })

  // ---- תמונת פנים לבייק-פס: נבדקת לפני כל העלאה, כדי לא להשאיר קבצים יתומים ----
  const face = fd.get('face_photo')
  if (!(face instanceof File) || face.size === 0)
    return NextResponse.json({ ok: false, error: 'יש להעלות תמונת פנים לבייק-פס' }, { status: 400 })
  if (face.size > MAX_FILE)
    return NextResponse.json({ ok: false, error: 'תמונת הפנים גדולה מדי (מקסימום 10MB)' }, { status: 400 })
  if (!FACE_EXT[face.type])
    return NextResponse.json({ ok: false, error: 'תמונת הפנים צריכה להיות קובץ תמונה (JPG או PNG)' }, { status: 400 })

  // ---- passport upload ----
  let passportPath: string | null = null
  const file = fd.get('passport')
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_FILE)
      return NextResponse.json({ ok: false, error: 'הקובץ גדול מדי (מקסימום 10MB)' }, { status: 400 })
    if (!OK_TYPES.includes(file.type))
      return NextResponse.json({ ok: false, error: 'סוג קובץ לא נתמך' }, { status: 400 })

    const ext = file.name.split('.').pop()?.toLowerCase() ?? 'jpg'
    const safeName = riderNameEn.replace(/[^a-zA-Z0-9]/g, '-').slice(0, 40)
    passportPath = `${SLUG}/${Date.now()}-${safeName}.${ext}`

    const { error: upErr } = await supabase.storage
      .from('passports')
      .upload(passportPath, file, { contentType: file.type, upsert: false })

    if (upErr) {
      console.error('[morzine-youth] passport upload failed:', upErr)
      passportPath = null // שומרים את ההרשמה גם אם ההעלאה נכשלה
    }
  } else {
    return NextResponse.json({ ok: false, error: 'יש להעלות צילום דרכון בתוקף' }, { status: 400 })
  }

  // ---- העלאת תמונת הפנים — אותו דלי פרטי של הדרכונים ----
  const faceName = riderNameEn.replace(/[^a-zA-Z0-9]/g, '-').slice(0, 40)
  let facePath: string | null = `${SLUG}/face/${Date.now()}-${faceName}.${FACE_EXT[face.type]}`
  const { error: faceErr } = await supabase.storage
    .from('passports')
    .upload(facePath, face, { contentType: face.type, upsert: false })
  if (faceErr) {
    console.error('[morzine-youth] face photo upload failed:', faceErr)
    facePath = null // כמו בדרכון: ההרשמה נשמרת, ובמסך הניהול יופיע "חסר"
  }

  // נועלים את המחיר לנרשם/ת לפי מספר הנרשמים הפעילים ברגע ההרשמה
  const activeCount = await countActiveRegistrations(supabase, trip.id, option.id)
  const packagePrice = youthOptionPrice(option, activeCount)
  const isEarlyBird = option.regularPrice !== null && packagePrice < option.regularPrice
  const optionLine = `האפשרות שנבחרה: ${option.title}, ${option.dates}`
  const priceLine = `מחיר החבילה שנקבע: ${packagePrice.toLocaleString()} ש"ח${isEarlyBird ? ' (מחיר השקה)' : ''}`

  const { error } = await supabase.from('trip_registrations').insert({
    trip_id: trip.id,
    name_he: riderNameHe,
    name_passport: riderNameEn,
    birth_date: birthDate,
    phone: riderPhone,
    parent_phone: parentPhone,
    id_number: idNumber,
    email,
    passport_file: passportPath,
    face_photo_file: facePath,
    trip_option: option.id,
    notes,
    terms_accepted: termsAccepted,
    terms_accepted_at: new Date().toISOString(),
    health_declared: healthDeclared,
    insurance_committed: insuranceCommitted,
    payment_status: 'pending',
    package_price_ils: packagePrice,
  })

  if (error) {
    console.error('[morzine-youth] insert failed:', error.message)
    return NextResponse.json({ ok: false, error: 'ההרשמה לא נשמרה. נסו שוב.' }, { status: 500 })
  }

  const deposit = Number(trip.deposit_ils)

  // מפגש ההכנה — מצורף ליומן כבר במייל ההרשמה
  const hasMeeting = Boolean(trip.workshop_date && trip.workshop_start && trip.workshop_end)
  const meetingDate = hasMeeting
    ? new Date(trip.workshop_date + 'T00:00:00').toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    : ''
  const meetingLine = hasMeeting
    ? `מפגש הכנה לחופשה: ${meetingDate} בשעה ${String(trip.workshop_start).slice(0, 5)}` +
      (trip.workshop_location ? `, ${trip.workshop_location}` : '') +
      `.\nבמפגש ניתן את כל הפרטים על החופשה ונכיר את הילדים. מצורף קובץ להוספה ליומן.`
    : ''
  const meetingIcs: Attachment[] | undefined = hasMeeting
    ? [{
        filename: 'mifgash-hachana.ics',
        content_type: 'text/calendar',
        content: Buffer.from(buildICS({
          title: `מפגש הכנה — ${trip.title}`,
          date: trip.workshop_date,
          startTime: trip.workshop_start,
          endTime: trip.workshop_end,
          location: trip.workshop_location,
        }), 'utf-8').toString('base64'),
      }]
    : undefined

  // מייל אישור לרוכב/הורה
  await sendEmail(
    [email],
    `נרשמת ל${trip.title} — ${riderNameHe}`,
    [
      `היי,`,
      ``,
      `ההרשמה של ${riderNameHe} ל${trip.title} התקבלה.`,
      ``,
      `--------------------------------------------`,
      optionLine,
      priceLine,
      `מקדמה: ${deposit.toLocaleString()} ש"ח (אינה ניתנת להחזר)`,
      `--------------------------------------------`,
      ``,
      trip.bank_details ? `להעברה בנקאית:\n${trip.bank_details}` : `פרטי ההעברה יישלחו בוואטסאפ.`,
      ``,
      trip.payment_note || '',
      ``,
      `המקום נשמר סופית רק לאחר קבלת המקדמה.`,
      `אחרי ההעברה — השיבו למייל הזה עם אסמכתת ההעברה מהבנק (צילום מסך או PDF). הקבלה תישלח אליכם רק לאחר קבלת האסמכתה.`,
      ``,
      `--------------------------------------------`,
      `כרטיס טיסה — לא כלול במחיר החבילה`,
      `--------------------------------------------`,
      `הלוך: שני 05.07.2027 · חזור: ${option.flightBack}`,
      `עלות משוערת לכרטיס הלוך ושוב: כ-${(FLIGHT_ESTIMATE.out + FLIGHT_ESTIMATE.back).toLocaleString()} ש"ח (הערכה, נבדק ב-${FLIGHT_ESTIMATE.checkedOn}, המחיר משתנה)`,
      `את כרטיס הטיסה מזמינים דרך סוכנת הנסיעות שלנו, עלית ברק, ומצטרפים לטיסת הקבוצה (אל על, תל אביב ⇄ ז'נבה).`,
      `עלית ברק: 050-994-7666`,
      `וואטסאפ: https://wa.me/972509947666`,
      `ההסעות משדה התעופה בז'נבה למורזין ובחזרה כלולות בחבילה.`,
      ``,
      option.id === 'nineteen_days' ? LAST_DAYS_TEXT : '',
      ``,
      meetingLine,
      ``,
      `שאלות — אני זמין.`,
      ``,
      `בני`,
      `טבע בייק`,
      `052-5708084`,
    ].filter(l => l !== '').join('\n'),
    meetingIcs,
    ADMIN_EMAILS,
  )

  // התראה לבני וטל
  await sendEmail(
    ADMIN_EMAILS,
    `הרשמה חדשה — ${trip.title}: ${riderNameHe}`,
    [
      trip.title,
      ``,
      `רוכב/ת: ${riderNameHe} (${riderNameEn})`,
      `תאריך לידה: ${birthDate} · ת"ז: ${idNumber}`,
      `נייד הרוכב/ת: ${riderPhone}`,
      `נייד ההורה הרשום: ${parentPhone}`,
      `מייל: ${email}`,
      `כתובת מגורים: ${address}`,
      `צילום דרכון: ${passportPath ? 'הועלה' : 'לא הועלה'}`,
      `תמונת פנים לבייק-פס: ${facePath ? 'הועלה' : 'לא הועלה'}`,
      `הצהרות: תנאים כלליים ${termsAccepted ? '✔' : '✘'} · בריאות ${healthDeclared ? '✔' : '✘'} · התחייבות ביטוח ${insuranceCommitted ? '✔' : '✘'}`,
      optionLine,
      priceLine,
      ``,
      `ממתינים לאישור העברה של מקדמה ₪${deposit} — ההורה התבקש להשיב למייל עם צילום. אחרי קבלה: להוציא קבלה בריווחית ולשלוח.`,
    ].join('\n'),
  )

  return NextResponse.json({ ok: true, deposit, packagePrice })
}
