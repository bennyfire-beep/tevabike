// Server-only helpers for Open Session & Burger (service role). Kept apart
// from lib/open-session.ts, which client components also import.

import { createClient } from '@supabase/supabase-js'
import { CAPACITY, EDITION, PENDING_HOLD_MINUTES, PRICE_KEY, TABLE } from '@/lib/open-session'
import { priceOf, type PaidEvent } from '@/lib/paid-events'

export const admin = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  })

/**
 * Places taken in this edition: paid rows plus pending rows younger than
 * PENDING_HOLD_MINUTES. Test rows never count. Fails closed (CAPACITY).
 */
export async function placesTaken(): Promise<number> {
  const since = new Date(Date.now() - PENDING_HOLD_MINUTES * 60_000).toISOString()
  const { count, error } = await admin()
    .from(TABLE)
    .select('id', { count: 'exact', head: true })
    .eq('edition', EDITION)
    .eq('is_test', false)
    .or(`status.eq.paid,and(status.eq.pending,created_at.gte.${since})`)
  if (error) {
    console.error('[open-session] place count failed:', error.message)
    return CAPACITY
  }
  return count ?? 0
}

/** The price from paid_events, or null (keeps the form closed). */
export const sessionPrice = (ev: PaidEvent | null) => (ev ? priceOf(ev, PRICE_KEY)?.price ?? null : null)
