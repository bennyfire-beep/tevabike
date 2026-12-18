// Shared config for "ינואר בדרום" — 3-day riding trip 27–29.1.2027
// (app/yanuar-badarom + app/api/yanuar-badarom). Prices include VAT.

export const TRIP_SLUG = 'yanuar-badarom-2027'
export const TRIP_TITLE = 'ינואר בדרום'

export const ROOMS = {
  double: { label: 'חדר זוגי', price: 1600, catalog: 'SOUTH27-DBL' },
  single: { label: 'חדר יחיד', price: 2060, catalog: 'SOUTH27-SGL' },
} as const
export type Room = keyof typeof ROOMS

// ₪1 check of the whole live path (real iCredit page, real invoice), offered only
// on preview deployments with ?test=1 — never on the production site.
export const TEST_PAYMENT = { label: 'תשלום בדיקה', price: 1, catalog: 'SOUTH27-TEST' } as const
export const testPaymentAllowed = () => process.env.VERCEL_ENV !== 'production'

export const FOOD_OPTIONS = ['דגים', 'גבינות', 'כשר', 'צמחוני'] as const

export const isRoom = (v: unknown): v is Room => v === 'double' || v === 'single'
