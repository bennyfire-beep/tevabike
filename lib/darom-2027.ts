// Shared config for "טיול הדרום" — 3 riding days, 27–29.1.2027 (/darom-2027).
// Used by the page (app/darom-2027), the registration API (app/api/darom-2027)
// and the iCredit IPN listener (app/api/darom-2027/ipn), so prices and option
// lists can never drift between what the rider sees and what they are charged.

export const TRIP_TITLE = 'טיול הדרום'
export const TRIP_DATES = 'רביעי–שישי, 27–29.1.2027'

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

export const ICREDIT_API =
  ICREDIT_MODE === 'live'
    ? 'https://icredit.rivhit.co.il/API/PaymentPageRequest.svc'
    : 'https://testicredit.rivhit.co.il/API/PaymentPageRequest.svc'

// Rivhit document type 2 = "חשבונית מס קבלה" (Rivhit Document.TypeList).
// iCredit issues it in Rivhit by itself once the payment succeeds and, with
// SendMail, emails it to the rider. No separate Rivhit API call is made: that
// would issue a second invoice for the same payment.
export const RIVHIT_DOC_INVOICE_RECEIPT = 2
