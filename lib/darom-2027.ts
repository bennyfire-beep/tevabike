// Shared config for "טיול הדרום" — 3 riding days, 27–29.1.2027 (/darom-2027).
// Used by the page (app/darom-2027), the registration API (app/api/darom-2027)
// and the iCredit IPN listener (app/api/darom-2027/ipn), so prices and option
// lists can never drift between what the rider sees and what they are charged.

export const TRIP_TITLE = 'טיול הדרום'
export const TRIP_DATES = 'רביעי–שישי, 27–29.1.2027'

// Prices per person, VAT included. The room type picked on the form decides
// the amount sent to iCredit, and the IPN is verified against that amount.
export const ROOMS = {
  double: { label: 'חדר זוגי', price: 1600 },
  single: { label: 'חדר יחיד', price: 2060 },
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
// 'test' sends riders to iCredit's test environment (testicredit.rivhit.co.il),
// where a test card is accepted and nothing is charged. ICREDIT_PRIVATE_TOKEN
// must then hold the token of a TEST payment page. Before going live: switch
// this to 'live', put the live payment page token in ICREDIT_PRIVATE_TOKEN on
// Vercel, and redeploy.
export const ICREDIT_MODE = 'test' as 'test' | 'live'

export const ICREDIT_API =
  ICREDIT_MODE === 'live'
    ? 'https://icredit.rivhit.co.il/API/PaymentPageRequest.svc'
    : 'https://testicredit.rivhit.co.il/API/PaymentPageRequest.svc'

// Rivhit document type 2 = "חשבונית מס קבלה" (Rivhit Document.TypeList).
// iCredit issues it in Rivhit by itself once the payment succeeds and, with
// SendMail, emails it to the rider. No separate Rivhit API call is made: that
// would issue a second invoice for the same payment.
export const RIVHIT_DOC_INVOICE_RECEIPT = 2
