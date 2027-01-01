// Shared config for "OPEN SESSION & BURGER": a monthly afternoon session for
// all Teva Bike groups at the club in Rakefet (/open-session).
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
export const TITLE_HE = 'מתאמנים יחד לתחרות, ועושים המבורגרים על האש'
// Who it is for (Benny, 22.12.2026): all ages, riders who already jump and handle the bike well.
export const AUDIENCE = 'לכל הגילאים, לרוכבים שקופצים, שולטים טוב באופניים ורוצים לשפר את היכולות שלהם'
export const PLACE = 'מועדון טבע בייק, רקפת, משגב'
export const SLOGAN = 'מאתגרים את עצמנו דרך רכיבה'

// ── This edition ────────────────────────────────────────────────────────────
export const EDITION = '2027-02-12'
export const DATE_LABEL = 'שישי 12.2.2027'
export const DATE_SHORT = '12.2.2027'
export const HOURS = '10:00 עד 14:00'
export const START_ISO = '2027-02-12T10:00:00+02:00'
export const END_ISO = '2027-02-12T14:00:00+02:00'
export const WHEN = `${DATE_LABEL}, ${HOURS}`

// Cover frame of the video below: its poster, the home page card, the calendar.
export const FLYER = '/events/open-session-recap-2027-01.webp'
export const FLYER_W = 720
export const FLYER_H = 1280
export const FLYER_ALT = 'Open Session & Burger של טבע בייק: רוכב באוויר מעל קפיצת עפר ביער'
export const OG_IMAGE = '/events/open-session-recap-2027-01-og.jpg'

// ── The last session, on video (Benny, 1.1.2027) ────────────────────────────
// The recap text comes from the captions in the video itself.
export const VIDEO = '/events/open-session-recap-2027-01.mp4'
export const VIDEO_LABEL = 'סרטון מהמפגש של 1.1.2027: קפיצות לאיירבג, רכיבה ביער שגב והמבורגרים על האש'
export const RECAP_TITLE = 'ככה היה במפגש הקודם'
export const RECAP = 'ב־1.1.2027, ביום אביבי, פתחנו לילדים את האיירבג, רכבנו במסלולים של יער שגב ועשינו המבורגרים על האש. שאלנו את אחד הרוכבים מה הוא למד היום, והוא ענה: ״לעשות וויפים, מלא דברים״.'
export const INVITE = `מוזמנים למפגש הבא, יום ${DATE_LABEL}!`

// What is planned this time, in Benny's words (1.1.2027). The last of the three
// lines is a maybe: he picks one of them later, with the detailed schedule.
export const PLAN = [
  'מתאמנים עם הילדים לתחרות, ועושים תחרות קטנה בינינו',
  'המבורגרים על האש, כלולים במחיר',
  'אולי גם מדידות זמנים, איירבג או סדנת קפיצות',
]
export const PLAN_NOTE = 'לו״ז מפורט ייקבע בהמשך.'

// ── Price and cap ───────────────────────────────────────────────────────────
// The amount lives in paid_events (slug EVENT_SLUG, key PRICE_KEY), edited at
// /admin/coordinator/paid-events. Final, VAT included, session + hamburger.
// 148 from the 12.2.2027 session on (Benny, 1.1.2027); the paid_events row changes with it.
// FLYER_PRICE is only shown while that row cannot be read, never charged.
export const PRICE_KEY = 'rider'
export const FLYER_PRICE = 148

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
  'אני מאשר/ת את השתתפות בני/בתי ב־Open Session & Burger של טבע בייק, כולל סשן רכיבה וקפיצות, אימון לתחרות, תחרות קטנה וארוחת המבורגרים במועדון.',
  'ידוע לי שהמפגש מיועד לחברי טבע בייק בלבד, ובני/בתי רוכב/ת בקבוצות טבע בייק.',
  'ידוע לי שרכיבת שטח וקפיצות כוללות סיכונים, לרבות נפילה ופציעה, ואני מאשר/ת את ההשתתפות מתוך בחירה מלאה ואחריות הורית.',
  `ידוע לי שההגעה והאיסוף (${HOURS}) באחריותי.`,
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
  `סשן קהילתי לחברי טבע בייק: מתאמנים יחד לתחרות, ועושים המבורגרים על האש במועדון ברקפת. ${DATE_LABEL}, ${FLYER_PRICE} ₪, ההמבורגרים כלולים במחיר.`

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
