import type { SupabaseClient } from '@supabase/supabase-js'

// ─────────────────────────────────────────────────────────────────────────────
// Signed activity prices (Sleep & Ride, a camp, a project): the addition to pay.
//
// Every pay screen reads the same database view, signed_activity_pay, so none
// can disagree about what counts: the offer was signed by the employee, was not
// cancelled, and the activity has already ended. It is paid once, in the month
// the activity ended.
// ─────────────────────────────────────────────────────────────────────────────

export type ActivityPay = {
  id: string
  instructor_id: string
  title: string
  pay_date: string
  amount: number
}

export async function loadActivityPay(
  db: SupabaseClient, first: string, last: string, instructorId?: string,
): Promise<{ rows: ActivityPay[]; error: string | null }> {
  let q = db.from('signed_activity_pay')
    .select('id, instructor_id, title, pay_date, amount')
    .gte('pay_date', first).lte('pay_date', last).order('pay_date')
  if (instructorId) q = q.eq('instructor_id', instructorId)
  const { data, error } = await q
  if (error) {
    // The migration that adds the view has not run yet, so nothing can be signed.
    if (error.code === 'PGRST205' || error.code === '42P01') return { rows: [], error: null }
    console.error('[activity-pay]', error.message)
    return { rows: [], error: error.message }
  }
  return { rows: (data ?? []).map((r) => ({ ...r, amount: Number(r.amount) })) as ActivityPay[], error: null }
}

/** Total signed activity pay per instructor id. */
export function activityTotals(rows: ActivityPay[]): Map<string, number> {
  const m = new Map<string, number>()
  for (const r of rows) m.set(r.instructor_id, (m.get(r.instructor_id) ?? 0) + r.amount)
  return m
}
