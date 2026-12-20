// ─────────────────────────────────────────────────────────────────────────────
// מחירון החוגים — המקור היחיד למחיר החודשי של כל חוג.
//
// The registration form (app/register) shows these numbers, and the API
// (app/api/register) recomputes the amount from them on the server before it
// opens the iCredit standing-order page — the amount the browser sends is
// never trusted. Change a price here and both follow.
//
// Shared with a 'use client' page, so no secrets or server imports here.
// The iCredit plumbing lives in lib/club-payment-server.ts.
// ─────────────────────────────────────────────────────────────────────────────

import { HAIFA_BRANCH, HAIFA_DAY_INDEX, HAIFA_DAY_LABEL, HAIFA_PRICE, HAIFA_TIME } from '@/lib/haifa'

// Public payment switch. While false, the form registers exactly as before
// (no payment; the coordinator follows up), EXCEPT on the hidden test link
// /register?test=<CLUB_PAYMENT_TEST_CODE>, which opens a real ₪1-a-month
// standing order so the whole chain — card, IPN, Verify, Rivhit invoice,
// the monthly charge — can be checked on www.tevabike.com. Preview
// deployments can't be used: they sit behind Vercel login, so iCredit's IPN
// can't reach them. Flip to true only after that test passed.
export const PAYMENT_OPEN = false as boolean
export const TEST_PRICE = 1

// ── How long the standing order runs ────────────────────────────────────────
// Kids: the activity year ends 20.6.2027 (app/terms, section א) and each
// charge pays for the coming month in advance (section יג), so the last
// charge is on 1.6.2027. July activity, if it happens, is charged separately.
// Adults: until they ask to stop (RecurringSaleCount 0).
// Update KIDS_LAST_CHARGE when the next activity year opens.
export const KIDS_LAST_CHARGE = '2027-06-01'
export const KIDS_LAST_CHARGE_LABEL = 'יוני 2027'
export const CHARGE_DAY = 1 // day of the month iCredit charges on
// The ₪1 test link runs a short standing order, so it shows a future charge.
export const TEST_CHARGES = 3

/**
 * How many charges to tell iCredit about. 0 = until cancelled (adults).
 * Kids: the first charge at signup, plus one on CHARGE_DAY of every month
 * up to and including KIDS_LAST_CHARGE. (Whether iCredit really charges the
 * first month at signup is checked by the ₪1 test.)
 */
export function chargeCount(type: 'kids' | 'adults', isTest: boolean, now = new Date()): number {
  if (isTest) return TEST_CHARGES
  if (type === 'adults') return 0
  const [y, m] = KIDS_LAST_CHARGE.split('-').map(Number)
  const monthsAhead = (y - now.getFullYear()) * 12 + (m - 1 - now.getMonth())
  return Math.max(1, 1 + monthsAhead)
}

export type ClubTrack = 'once_weekly' | 'twice_weekly'

// Branches where the kid picks a track (once or twice a week).
export const TRACK_PRICES: Record<ClubTrack, number> = {
  once_weekly: 300,
  twice_weekly: 550,
}

// The two training days per track branch (0 = Sunday .. 6 = Saturday,
// matching groups.days_of_week). A once-weekly kid picks one of them.
export const TRACK_BRANCH_DAYS: Record<string, { value: string; label: string }[]> = {
  'משגב': [{ value: '0', label: 'יום ראשון' }, { value: '4', label: 'יום חמישי' }],
  'ביריה': [{ value: '1', label: 'יום שני' }, { value: '3', label: 'יום רביעי' }],
}

// Branches with one fixed weekly session and one fixed monthly price.
export const FIXED_BRANCHES: Record<string, { price: number; dayIndex: string; dayLabel: string }> = {
  'פרוד-אמירים': { price: 270, dayIndex: '3', dayLabel: 'רביעי 15:45–17:00' },
  'צורית-גילון': { price: 270, dayIndex: '2', dayLabel: 'שלישי 14:45–15:45' },
  [HAIFA_BRANCH]: { price: HAIFA_PRICE, dayIndex: HAIFA_DAY_INDEX, dayLabel: `${HAIFA_DAY_LABEL} ${HAIFA_TIME}` },
}

// Adults — Misgav only, one monthly price whatever session they pick.
export const ADULT_PRICE = 300
export const ADULT_BRANCH = 'משגב'

export type ClubPrice = { amount: number; label: string }

// Branches that have a price but are NOT charged on the site yet. Haifa opens
// only if 8 kids register (lib/haifa.ts), so no standing order before that.
export const NOT_PAID_ONLINE = new Set<string>([HAIFA_BRANCH])

/**
 * The monthly price for a registration, or null when it isn't paid on the
 * site (מטה אשר goes through the matnas; "אחר" has no group yet; Haifa hasn't
 * opened). Those still register as before, and the coordinator follows up.
 */
export function clubPrice(input: { type: 'kids' | 'adults'; branch: string; track?: string | null }): ClubPrice | null {
  if (input.type === 'adults') {
    return input.branch === ADULT_BRANCH ? { amount: ADULT_PRICE, label: `חוג מבוגרים ${ADULT_BRANCH}` } : null
  }
  if (NOT_PAID_ONLINE.has(input.branch)) return null
  const fixed = FIXED_BRANCHES[input.branch]
  if (fixed) return { amount: fixed.price, label: `חוג ${input.branch}` }
  if (TRACK_BRANCH_DAYS[input.branch]) {
    const track = input.track as ClubTrack
    if (!(track in TRACK_PRICES)) return null
    return {
      amount: TRACK_PRICES[track],
      label: `חוג ${input.branch} · ${track === 'twice_weekly' ? 'פעמיים בשבוע' : 'פעם בשבוע'}`,
    }
  }
  return null
}
