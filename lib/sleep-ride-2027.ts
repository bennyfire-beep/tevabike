// Shared config for "SLEEP & RIDE" — overnight riding camp at the Teva Bike
// club in Rakefet, Thursday 21.1.2027 15:30 → Friday 22.1.2027 12:00
// (/sleep-and-ride-2027).
//
// Used by the page (app/sleep-and-ride-2027), the registration API
// (app/api/sleep-and-ride-2027), the iCredit IPN, the coordinator screen and
// the gear-list PDF script (scripts/build-sleep-ride-gear-pdf.mjs), so the
// schedule, gear list, tiers and cap can never drift between them.
//
// Times are Asia/Jerusalem.

export const EVENT_SLUG = 'sleep-and-ride-2027'
export const PAGE_PATH = '/sleep-and-ride-2027'
export const TABLE = 'sleep_ride_2027_registrations'

export const CAMP_TITLE = 'Sleep & Ride'
export const CAMP_TITLE_HE = 'מחנה רכיבת שטח ולילה עם החבר׳ה ברקפת'
export const CAMP_PLACE = 'מועדון טבע בייק, רקפת, משגב'
export const CAMP_DATES = 'חמישי–שישי, 21–22.1.2027'
export const CAMP_DATES_SHORT = '21–22.1.2027'
// The same dates for the site calendar (/calendar). Change them together.
export const CAMP_START_DATE = '2027-01-21'
export const CAMP_END_DATE = '2027-01-22'
export const CAMP_START = 'חמישי 21.1.2027 בשעה 15:30'
export const CAMP_END = 'שישי 22.1.2027 בשעה 12:00'
export const ARRIVAL = 'הגעה: חמישי 21.1.2027, 15:30'
export const PICKUP = 'איסוף: שישי 22.1.2027, 12:00'
// Benny's words, 1.1.2027. Shown under "מה חשוב לדעת לפני ההרשמה?".
export const RAIN_NOTE = 'במידה ויהיה גשם מבול, נשלח מועד חדש.'
export const SLOGAN = 'טבע בייק | חינוך דרך רכיבה'

// Flyer (no phone number, no URL on the image). public/trips/sleep-ride-2027.webp
export const FLYER = '/trips/sleep-ride-2027.webp'
export const FLYER_W = 1024
export const FLYER_H = 1536
export const FLYER_ALT = 'פלייר מחנה רכיבת שטח ולינה של טבע בייק ברקפת, 21–22 בינואר 2027'

// Gear list as a printable PDF, built from GEAR below by
// scripts/build-sleep-ride-gear-pdf.mjs (run it again after editing GEAR).
export const GEAR_PDF = '/trips/sleep-ride-2027-gear.pdf'

// ── Price tiers ─────────────────────────────────────────────────────────────
// The amounts live in paid_events (slug EVENT_SLUG, edited at
// /admin/coordinator/paid-events) under these keys. Both are final prices per
// participant, VAT included. FLYER_PRICES is what the flyer says; it is used
// only for display while the paid_events row is missing, never to charge.
export const TIERS = {
  member: { label: 'חבר/ת מועדון טבע בייק' },
  guest: { label: 'רוכב/ת שאינו/ה חבר/ת המועדון' },
} as const
export type Tier = keyof typeof TIERS
export const isTier = (v: unknown): v is Tier => v === 'member' || v === 'guest'
export const FLYER_PRICES: Record<Tier, number> = { member: 390, guest: 450 }

// Hard cap across both tiers together, and the minimum to open the camp.
export const CAPACITY = 20
export const MIN_RIDERS = 15

// A pending row holds a place while the parent is on the payment page, so two
// parents cannot both pay for the 20th place. After this many minutes an
// unpaid row stops counting.
export const PENDING_HOLD_MINUTES = 30

// ── Publication ─────────────────────────────────────────────────────────────
// While false, the page shows "ההרשמה נפתחת בקרוב" instead of the form, and the
// API refuses new registrations. Turn on only after Benny approved the
// overnight stay, insurance, night supervision and the forest activity, and
// the migration + paid_events row exist in production.
// Opened 21.12.2026 after Benny approved the overnight stay, insurance, night
// supervision and forest activity; migration and paid_events row applied.
export const REGISTRATION_OPEN = true as boolean

// One-time ₪1 end-to-end test (payment, IPN, Verify, Rivhit invoice, emails):
// /sleep-and-ride-2027?test=<paid_events.test_code>. The row is flagged
// is_test, never counts toward CAPACITY and is hidden from the coordinator
// list. Turn off (false + clear test_code) once the test passed.
export const TEST_LINK_ENABLED = true as boolean
export const TEST_PRICE = 1

// ── Schedule ────────────────────────────────────────────────────────────────
export type Slot = { from: string; to?: string; what: string }
export const DAYS: { key: 'thu' | 'fri'; title: string; date: string; slots: Slot[] }[] = [
  {
    key: 'thu', title: 'מה מחכה לנו בחמישי', date: '21 בינואר',
    slots: [
      { from: '15:30', to: '16:00', what: 'הגעה למועדון, היכרות ובדיקת ציוד' },
      { from: '16:00', to: '17:00', what: 'אימון רכיבה טכנית בשטח' },
      { from: '17:00', to: '18:30', what: 'חזרה למועדון, מקלחות והתארגנות ללינה' },
      { from: '18:30', to: '19:30', what: 'מכינים יחד ארוחת ערב' },
      { from: '19:30', to: '20:00', what: 'ארוחת ערב משותפת' },
      { from: '20:00', to: '21:00', what: 'סדנת כיוון בולמים ותחזוקת אופניים' },
      { from: '21:00', to: '22:00', what: 'סרט רכיבה, פופקורן ושיחה עם החבר׳ה' },
      { from: '22:00', to: '22:30', what: 'התארגנות לשינה' },
      { from: '22:30', what: 'כיבוי אורות ולינה במועדון' },
    ],
  },
  {
    key: 'fri', title: 'מה מחכה לנו בשישי', date: '22 בינואר',
    slots: [
      { from: '06:30', to: '07:00', what: 'השכמה והתארגנות' },
      { from: '07:00', to: '07:45', what: 'ארוחת בוקר' },
      { from: '07:45', to: '08:15', what: 'בדיקת ציוד ויציאה ליער' },
      { from: '08:15', to: '09:45', what: 'סדנת בנייה ותחזוקת סינגל בשטח מאושר' },
      { from: '09:45', to: '10:00', what: 'הפסקת אוכל ושתייה' },
      { from: '10:00', to: '11:30', what: 'סשן רכיבה טכנית ביער' },
      { from: '11:30', to: '12:00', what: 'טיפול באופניים, כריכים ושיחת סיכום' },
      { from: '12:00', what: 'איסוף הורים ממועדון טבע בייק ברקפת' },
    ],
  },
]

export const INCLUDES = [
  'אימוני רכיבה', 'סדנת בניית סינגל', 'סדנת כיוון בולמים', 'לינה במועדון',
  'ארוחת ערב', 'ארוחת בוקר', 'נשנושים וכריכים לסיום',
]

// ── Gear checklist ──────────────────────────────────────────────────────────
// Item ids are stable: the page saves checked items in localStorage under
// GEAR_STORAGE_KEY by these ids. Never reuse an id for a different item.
export const GEAR_STORAGE_KEY = `tevabike:gear:${EVENT_SLUG}:v1`
export const GEAR: { id: string; icon: string; title: string; items: { id: string; label: string }[] }[] = [
  {
    id: 'sleep', icon: '🛏️', title: 'לינה וביגוד',
    items: [
      { id: 'mattress', label: 'מזרן אישי' },
      { id: 'sleeping-bag', label: 'שק שינה' },
      { id: 'pillow', label: 'כרית אישית (לבחירה)' },
      { id: 'warm-night-clothes', label: 'בגדים חמים ללילה' },
      { id: 'spare-clothes', label: 'בגדים להחלפה' },
    ],
  },
  {
    id: 'wash', icon: '🧴', title: 'רחצה',
    items: [
      { id: 'towel', label: 'מגבת' },
      { id: 'shampoo', label: 'שמפו' },
      { id: 'soap', label: 'סבון' },
      { id: 'toothbrush', label: 'מברשת שיניים ומשחת שיניים' },
    ],
  },
  {
    id: 'ride', icon: '🚵', title: 'רכיבה ופעילות ביער',
    items: [
      { id: 'mtb', label: 'אופני הרים תקינים' },
      { id: 'helmet', label: 'קסדה' },
      { id: 'protection', label: 'מיגון רכיבה' },
      { id: 'riding-kits', label: 'שני סטים של בגדי רכיבה' },
      { id: 'closed-shoes', label: 'נעלי רכיבה סגורות' },
      { id: 'hydration-pack', label: 'תיק מים' },
      { id: 'spare-tube', label: 'פנימית רזרבית במידה המתאימה' },
      { id: 'riding-gloves', label: 'כפפות רכיבה' },
      { id: 'work-gloves', label: 'כפפות עבודה לסדנה ביער' },
    ],
  },
]

// ── Parent declaration (same pattern as the Misgav Hanukkah camp) ───────────
export const PARENT_DECLARATION = [
  'אני מאשר/ת את השתתפות בני/בתי במחנה Sleep & Ride של טבע בייק, כולל לינת לילה במועדון טבע בייק ברקפת.',
  'ידוע לי שרכיבת שטח ועבודה בשטח כוללות סיכונים, לרבות נפילה ופציעה, ואני מאשר/ת את ההשתתפות מתוך בחירה מלאה ואחריות הורית.',
  'ידוע לי שההגעה (חמישי 15:30) והאיסוף (שישי 12:00) באחריותי.',
  'אני אחראי/ת לצייד את ילדי באופניים תקינים, קסדה וכל הציוד שברשימה.',
  'אני מאשר/ת שילדי יישמע להוראות הצוות.',
  'עדכנתי בטופס את הצוות בכל אלרגיה, רגישות למזון או צורך רפואי, ואעדכן בכל שינוי.',
]

export const PHOTO = { yes: 'מאשר/ת', no: 'לא מאשר/ת' } as const

// ── Sharing ─────────────────────────────────────────────────────────────────
export const SHARE_TITLE = 'Sleep & Ride | מחנה רכיבה ולינה ברקפת | טבע בייק | 21–22.1.2027'
export const SHARE_DESCRIPTION =
  'אימון שטח, סדנת כיוון בולמים, לילה עם החברים וסשן רכיבה ביער. החל מ־390 ₪.'

// ── iCredit (Rivhit's payment page), same account as the other paid events ─
export const ICREDIT_MODE = 'live' as 'test' | 'live'
export const ICREDIT_API =
  ICREDIT_MODE === 'live'
    ? 'https://icredit.rivhit.co.il/API/PaymentPageRequest.svc'
    : 'https://testicredit.rivhit.co.il/API/PaymentPageRequest.svc'
// Rivhit document type 2 = "חשבונית מס קבלה", issued by iCredit itself.
export const RIVHIT_DOC_INVOICE_RECEIPT = 2
