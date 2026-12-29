// Shared config for "טיול הדרום" — 3 riding days, 26–28.1.2027 (/darom-2027).
// Used by the page (app/darom-2027), the registration API (app/api/darom-2027)
// and the iCredit IPN listener (app/api/darom-2027/ipn), so prices and option
// lists can never drift between what the rider sees and what they are charged.

export const TRIP_TITLE = 'טיול הדרום'
export const TRIP_DATES = 'שלישי–חמישי, 26–28.1.2027'
// The same dates for the site calendar (/calendar). Change them together.
export const TRIP_START = '2027-01-26'
export const TRIP_END = '2027-01-28'

// Row in `paid_events` (edited at /admin/coordinator/paid-events): the room
// prices and the WhatsApp group link live there, not in code.
export const EVENT_SLUG = 'darom-2027'

// Room types the form offers. Their prices (VAT included) come from
// paid_events.prices by these keys; the IPN verifies the amount stored on the
// registration at the time it was made.
export const ROOMS = {
  double: { label: 'חדר זוגי' },
  single: { label: 'חדר יחיד' },
} as const
export type Room = keyof typeof ROOMS

// Double room: everyone registers and pays separately, per person. 'known' =
// the rider names who they share with (that person registers too); 'open' =
// any partner, Teva Bike pairs riders up.
export const DOUBLE_WITH = {
  known: 'עם שותף/ה שאני בוחר/ת',
  open: 'חדר פתוח: שבצו אותי עם רוכב/ת נוסף/ת',
} as const
export type DoubleWith = keyof typeof DOUBLE_WITH
export const isDoubleWith = (v: unknown): v is DoubleWith => v === 'known' || v === 'open'

/** Short room description for lists and emails. */
export function roomText(room: Room, doubleWith: DoubleWith | null, roommate: string | null) {
  if (room === 'single') return ROOMS.single.label
  if (doubleWith === 'open') return `${ROOMS.double.label} · חדר פתוח`
  return roommate ? `${ROOMS.double.label} · עם ${roommate}` : ROOMS.double.label
}
export const isRoom = (v: unknown): v is Room => v === 'double' || v === 'single'

export const FOOD_OPTIONS = ['דגים', 'גבינות', 'כשר', 'צמחוני', 'אחר'] as const

export const HEALTH = {
  fit: 'אני בריא/ה וכשיר/ה לרכוב במדבר',
  unfit: 'איני כשיר/ה לצאת לטיול',
} as const

export const BIKES = {
  regular: 'אופניים רגילים',
  electric: 'אופניים חשמליים',
} as const
export type Bike = keyof typeof BIKES
export const isBike = (v: unknown): v is Bike => v === 'regular' || v === 'electric'

export const MIN_RIDERS = 8

// ── Transport ───────────────────────────────────────────────────────────────
// Teva Bike's van leaves Misgav; riders can join on Route 6 or along the way,
// there and back. VAN_SEATS seats, first come first served by PAYMENT time:
// a seat is held only once paid. When the van is full the form offers only
// "arriving independently".
export const VAN_SEATS = 8
export const TRANSPORT = {
  van: 'מצטרף/ת להסעה',
  self: 'מגיע/ה עצמאית',
} as const
export type Transport = keyof typeof TRANSPORT
export const isTransport = (v: unknown): v is Transport => v === 'van' || v === 'self'

/** Short transport description for lists and emails. */
export function transportText(t: Transport | null, pickup: string | null) {
  if (t === 'van') return `הסעה · ${pickup || 'משגב'}`
  if (t === 'self') return TRANSPORT.self
  return '—'
}

// ── iCredit (Rivhit's payment page) ─────────────────────────────────────────
// ICREDIT_PRIVATE_TOKEN (Vercel, Production) is the live payment page's token.
// 'test' would send riders to iCredit's test environment instead, which needs
// a test page token and cannot issue a real Rivhit invoice.
export const ICREDIT_MODE = 'live' as 'test' | 'live'

// Public registration. While false, the form is shown only on the hidden
// link /darom-2027?test=1, which charges TEST_PRICE (a real ₪1) so the whole
// chain — payment, IPN, Verify, automatic חשבונית מס קבלה from Rivhit — can be
// checked end to end on www.tevabike.com. Preview deployments cannot be used
// for this: they sit behind Vercel login, so iCredit's IPN cannot reach them.
// Opened 18.12.2026 after the ₪1 test passed (invoice-receipt 15815).
export const REGISTRATION_OPEN = true as boolean
export const TEST_PRICE = 1

// The ₪1 test link (/darom-2027?test=<paid_events.test_code>). Turned off on
// 18.12.2026 after the full test passed (invoice-receipt 15816): with false,
// any test code is ignored and everyone pays the regular room price.
export const TEST_LINK_ENABLED = false as boolean

export const ICREDIT_API =
  ICREDIT_MODE === 'live'
    ? 'https://icredit.rivhit.co.il/API/PaymentPageRequest.svc'
    : 'https://testicredit.rivhit.co.il/API/PaymentPageRequest.svc'

// Rivhit document type 2 = "חשבונית מס קבלה" (Rivhit Document.TypeList).
// iCredit issues it in Rivhit by itself once the payment succeeds and, with
// SendMail, emails it to the rider. No separate Rivhit API call is made: that
// would issue a second invoice for the same payment.
export const RIVHIT_DOC_INVOICE_RECEIPT = 2
