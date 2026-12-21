// Server-only helpers for Sleep & Ride (service role). Kept apart from
// lib/sleep-ride-2027.ts, which client components also import.

import { createClient } from '@supabase/supabase-js'
import { CAPACITY, FLYER_PRICES, PENDING_HOLD_MINUTES, TABLE, TIERS, type Tier } from '@/lib/sleep-ride-2027'
import type { PaidEvent } from '@/lib/paid-events'

const admin = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  })

/**
 * Places taken, both tiers together: paid rows plus pending rows younger than
 * PENDING_HOLD_MINUTES (a parent who is on the payment page right now).
 * Test rows never count. Fails closed (CAPACITY) when the count cannot be read.
 */
export async function placesTaken(): Promise<number> {
  const since = new Date(Date.now() - PENDING_HOLD_MINUTES * 60_000).toISOString()
  const { count, error } = await admin()
    .from(TABLE)
    .select('id', { count: 'exact', head: true })
    .eq('is_test', false)
    .or(`status.eq.paid,and(status.eq.pending,created_at.gte.${since})`)
  if (error) {
    console.error('[sleep-ride-2027] place count failed:', error.message)
    return CAPACITY
  }
  return count ?? 0
}

/**
 * Tier prices from paid_events. null if either tier is missing, which keeps
 * the form closed rather than charging a wrong amount.
 */
export function tierPrices(ev: PaidEvent | null): Record<Tier, number> | null {
  if (!ev) return null
  const out = {} as Record<Tier, number>
  for (const k of Object.keys(TIERS) as Tier[]) {
    const p = ev.prices.find((x) => x.key === k)
    if (!p) return null
    out[k] = p.price
  }
  return out
}

/** Prices to show: the coordinator's when set, else the flyer's (display only). */
export const displayPrices = (p: Record<Tier, number> | null) => p ?? FLYER_PRICES
