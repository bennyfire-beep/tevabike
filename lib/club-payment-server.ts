// ─────────────────────────────────────────────────────────────────────────────
// Server-only: the iCredit standing order (הוראת קבע) for club registrations.
// Never import from a 'use client' file (uses the Supabase service role key).
// Prices live in lib/club-pricing.ts.
//
// How it works:
//   1. app/api/register saves the registration, then a club_subscriptions row
//      ('awaiting_payment'), then asks iCredit for a payment page with
//      CreateRecurringSale — a monthly charge with no end date.
//   2. The parent enters the card on iCredit's page. iCredit issues the
//      חשבונית מס קבלה in Rivhit itself and emails it.
//   3. iCredit POSTs an IPN to app/api/register/ipn — when the standing order
//      is created and (per Rivhit's docs) on every monthly charge after it.
//      Every IPN is logged to club_subscription_events. A subscription turns
//      'active' only after iCredit's Verify confirms the sale.
//
// The standing order needs its own iCredit payment page, set up by Rivhit
// with recurring permissions — a different token from the one-time events
// (ICREDIT_PRIVATE_TOKEN). It is read from ICREDIT_RECURRING_TOKEN.
// ─────────────────────────────────────────────────────────────────────────────

import { createClient } from '@supabase/supabase-js'

export const ICREDIT_MODE = 'live' as 'test' | 'live'

export const ICREDIT_API =
  ICREDIT_MODE === 'live'
    ? 'https://icredit.rivhit.co.il/API/PaymentPageRequest.svc'
    : 'https://testicredit.rivhit.co.il/API/PaymentPageRequest.svc'

// Rivhit document type 2 = "חשבונית מס קבלה".
export const RIVHIT_DOC_INVOICE_RECEIPT = 2

// The public switch and the ₪1 test price live in lib/club-pricing.ts (the form reads them too).
export { PAYMENT_OPEN, TEST_PRICE } from '@/lib/club-pricing'
import { CHARGE_DAY } from '@/lib/club-pricing'

// The standing order's terms, sent with every payment page. Field meanings
// from Rivhit's API docs (rivhit-api.readme.io, CreateSale):
//   Cycle 3 = monthly, Step 1 = every month, Day = day of the month to charge
//   (1–28), AutoCharge = charge by itself. RecurringSaleCount (how many
//   charges; 0 = until cancelled) is added per registration from
//   chargeCount() in lib/club-pricing.ts — kids end in June, adults don't.
// What iCredit does with the FIRST month (charged now, or on Day) is one of
// the things the ₪1 test is for — see club_subscription_events afterwards.
export const RECURRING_TERMS = {
  CreateRecurringSale: true,
  RecurringSaleCycle: 3,
  RecurringSaleStep: 1,
  RecurringSaleDay: CHARGE_DAY,
  RecurringSaleAutoCharge: true,
} as const

/** True when the hidden test code in the URL matches the one set in Vercel. */
export function isTestCode(code: unknown): boolean {
  const expected = process.env.CLUB_PAYMENT_TEST_CODE
  return typeof code === 'string' && !!expected && code.length >= 6 && code === expected
}

export const admin = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  })

export type ClubPaidState =
  | { state: 'unknown' }
  | { state: 'pending' }
  | { state: 'active'; documentNumber: string | null; documentUrl: string | null; amount: number }

const TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Looks a subscription up by the ?Token= iCredit appends to the thank-you URL. */
export async function clubStateByToken(token: string | null | undefined): Promise<ClubPaidState> {
  if (!token || !TOKEN.test(token)) return { state: 'unknown' }
  const { data, error } = await admin()
    .from('club_subscriptions')
    .select('status, document_number, document_url, amount_monthly')
    .eq('icredit_public_sale_token', token)
    .maybeSingle()
  if (error) console.error('[club-payment] token lookup failed:', error.message)
  if (!data) return { state: error ? 'pending' : 'unknown' }
  if (data.status === 'active') {
    return {
      state: 'active',
      documentNumber: data.document_number ?? null,
      documentUrl: data.document_url ?? null,
      amount: Number(data.amount_monthly),
    }
  }
  return { state: 'pending' }
}
