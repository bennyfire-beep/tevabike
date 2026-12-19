// Server-only helpers for טיול הדרום (service role). Kept apart from
// lib/darom-2027.ts, which the client form also imports.

import { createClient } from '@supabase/supabase-js'
import { VAN_SEATS } from '@/lib/darom-2027'

const admin = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  })

/** Van seats taken = paid, non-test registrations that chose the van. */
export async function vanSeatsTaken(): Promise<number> {
  const { count, error } = await admin()
    .from('darom_2027_registrations')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'paid')
    .eq('transport', 'van')
    .eq('is_test', false)
  if (error) {
    console.error('[darom-2027] van seat count failed:', error.message)
    return VAN_SEATS // fail closed: show the van as full rather than overbook
  }
  return count ?? 0
}

/**
 * The rider's place in the van by payment time (1-based), or null if they are
 * not a paid van rider. Above VAN_SEATS means waiting list.
 */
export async function vanPosition(id: string): Promise<number | null> {
  const { data } = await admin()
    .from('darom_2027_registrations')
    .select('id')
    .eq('status', 'paid')
    .eq('transport', 'van')
    .eq('is_test', false)
    .order('paid_at', { ascending: true })
  const i = (data ?? []).findIndex((r) => r.id === id)
  return i >= 0 ? i + 1 : null
}
