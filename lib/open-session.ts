// Shared config for "OPEN SESSION & BURGER": a monthly afternoon session for
// all Teva Bike groups (jumps and drills), then hamburgers on the grill at the
// club in Rakefet (/open-session).
//
// It runs once a month. Each date is an "edition": registrations and
// volunteers are stored with EDITION, and the 25-place cap is counted per
// edition. For the next month change the EDITION block and the flyer; the
// tables, API and coordinator screen stay as they are.
//
// Times are Asia/Jerusalem.

export const EVENT_SLUG = 'open-session'
export const PAGE_PATH = '/open-session'
export const TABLE = 'open_session_registrations'
export const VOLUNTEERS_TABLE = 'open_session_volunteers'

export const TITLE = 'Open Session & Burger'
export const TITLE_HE = 'סשן קפיצות על הטייבלים לכל הגילאים, ואחריו המבורגרים על האש'
// Who it is for (Benny, 22.12.2026): all ages, riders who already jump and handle the bike well.
export const AUDIENCE = 'לכל הגילאים, לרוכבים שקופצים, שולטים טוב באופניים ורוצים לשפר את היכולות שלהם'
export const PLACE = 'מועדון טבע בייק, רקפת, משגב'
export const SLOGAN = 'מאתגרים את עצמנו דרך רכיבה'

// ── This edition ────────────────────────────────────────────────────────────
export const EDITION = '2027-01-01'
export const DATE_LABEL = 'שישי 1.1.2027'
export const DATE_SHORT = '1.1.2027'
export const START = '10:00'
export const END = '14:00'
export const START_ISO = '2027-01-01T10:00:00+02:00'
export const END_ISO = '2027-01-01T14:00:00+02:00'
export const WHEN = `${DATE_LABEL}, ${START} עד ${END}`

export const FLYER = '/events/open-session-2027-01-v7.webp'
export const FLYER_W = 1024
export const FLYER_H = 1536
export const FLYER_ALT = 'פלייר Open Session & Burger של טבע בייק: סשן קפיצות לכל הגילאים לרוכבים שקופצים ושולטים טוב באופניים, והמבורגרים על האש, יום שישי 1.1.2027 בשעה 10:00, 118 ₪'
export const OG_IMAGE = '/events/open-session-2027-01-v7-og.jpg'

export const SCHEDULE: { from: string; what: string }[] = [
  { from: '10:00', what: 'נפגשים במועדון והתארגנות' },
  { from: '10:20', what: 'תחילת הסשן על הטייבלים: קפיצות ותרגילים עד 12:00' },
  { from: '12:30', what: 'עולים למועדון לארוחת צהריים: המבורגרים על האש' },
  { from: '14:00', what: 'סיום והביתה' },
]

// ── Price and cap ───────────────────────────────────────────────────────────
// The amount lives in paid_events (slug EVENT_SLUG, key PRICE_KEY), edited at
// /admin/coordinator/paid-events. Final, VAT included, session + hamburger.
// FLYER_PRICE is only shown while that row cannot be read, never charged.
export const PRICE_KEY = 'rider'
export const FLYER_PRICE = 118

// Community price, members only (Benny, 21.12.2026).
export const COMMUNITY_NOTE = 'סשן קהילתי לחברי טבע בייק בלבד, במחיר קהילתי נמוך, כדי שכמה שיותר רוכבים יבואו ונרכב יחד'
export const CAPACITY = 30

// A pending row holds a place while the parent is on the payment page.
export const PENDING_HOLD_MINUTES = 30

// ── Publication ─────────────────────────────────────────────────────────────
// While false the page shows "ההרשמה נפתחת בקרוב", and both APIs (riders and
// volunteer parents) refuse. On a Vercel preview the forms are shown for
// review, but submitting is still refused.
// Opened 21.12.2026 on Benny's approval.
export const REGISTRATION_OPEN = true as boolean

// ₪1 end-to-end test link (/open-session?test=<paid_events.test_code>).
// On for the first end-to-end check; turn off (false + clear test_code) after it passed.
export const TEST_LINK_ENABLED = true as boolean
export const TEST_PRICE = 1

// ── Parent declaration ──────────────────────────────────────────────────────
export const PARENT_DECLARATION = [
  'אני מאשר/ת את השתתפות בני/בתי ב־Open Session & Burger של טבע בייק, כולל סשן קפיצות ותרגילים וארוחת צהריים במועדון.',
  'ידוע לי שהמפגש מיועד לחברי טבע בייק בלבד, ובני/בתי רוכב/ת בקבוצות טבע בייק.',
  'ידוע לי שרכיבת שטח וקפיצות כוללות סיכונים, לרבות נפילה ופציעה, ואני מאשר/ת את ההשתתפות מתוך בחירה מלאה ואחריות הורית.',
  `ידוע לי שההגעה (${START}) והאיסוף (${END}) באחריותי.`,
  'אני אחראי/ת לצייד את ילדי באופניים תקינים, קסדה ומיגון.',
  'אני מאשר/ת שילדי יישמע להוראות הצוות.',
  'עדכנתי בטופס את הצוות בכל אלרגיה, רגישות למזון או צורך רפואי.',
]

// Required on this form (Benny, 21.12.2026): reminders and details go out on WhatsApp.
export const WHATSAPP_REQUIRED_LABEL = 'אני מאשר/ת לקבל בוואטסאפ תזכורת ופרטים על המפגש *'

export const PHOTO = { yes: 'מאשר/ת', no: 'לא מאשר/ת' } as const

// ── Sharing ─────────────────────────────────────────────────────────────────
export const SHARE_TITLE = `Open Session & Burger | טבע בייק | ${DATE_SHORT}`
export const SHARE_DESCRIPTION =
  `סשן קהילתי לחברי טבע בייק: קפיצות ותרגילים לכל הגילאים, לרוכבים שקופצים ושולטים טוב באופניים, ואחריו המבורגרים על האש במועדון ברקפת. ${FLYER_PRICE} ₪ כולל המבורגר.`

// ── iCredit, same account as the other paid events ──────────────────────────
export const ICREDIT_MODE = 'live' as 'test' | 'live'
export const ICREDIT_API =
  ICREDIT_MODE === 'live'
    ? 'https://icredit.rivhit.co.il/API/PaymentPageRequest.svc'
    : 'https://testicredit.rivhit.co.il/API/PaymentPageRequest.svc'
export const RIVHIT_DOC_INVOICE_RECEIPT = 2

// ── Food: the hamburger dinner ──────────────────────────────────────────────
// Ticked in the form and saved, joined, in `allergies` (with any free text).
export const FOOD_ALLERGENS = [
  'גלוטן / צליאק', 'בוטנים', 'אגוזים', 'שומשום', 'ביצים', 'חלב / לקטוז', 'סויה', 'דגים',
] as const
export const FOOD_DIETS = ['צמחוני/ת', 'טבעוני/ת', 'כשרות מהדרין'] as const

/**
 * iCredit outage, from 27.12.2026: sign up without paying on the site, pay
 * Benny by Bit, and a coordinator marks who paid at /admin/coordinator/open-session.
 * Set to false to bring the card payment back.
 */
export const BIT_ONLY: boolean = true
export const BIT_PHONE = '052-5708084'
