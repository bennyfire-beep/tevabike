// Server-only iCredit plumbing for הקפצות — never import from a 'use client'
// file (uses the Supabase service role key). Payment UI config (price, dates,
// copy) stays in lib/hakpatzot.ts, which the public page also imports.

import { createClient } from '@supabase/supabase-js'

export const EVENT_SLUG = 'hakpatzot'

// ── iCredit (Rivhit's payment page) ─────────────────────────────────────────
// ICREDIT_PRIVATE_TOKEN (Vercel, Production) is the live payment page's token,
// shared with the other events on this account (darom-2027).
export const ICREDIT_MODE = 'live' as 'test' | 'live'

export const ICREDIT_API =
  ICREDIT_MODE === 'live'
    ? 'https://icredit.rivhit.co.il/API/PaymentPageRequest.svc'
    : 'https://testicredit.rivhit.co.il/API/PaymentPageRequest.svc'

// Rivhit document type 2 = "חשבונית מס קבלה" (Rivhit Document.TypeList).
export const RIVHIT_DOC_INVOICE_RECEIPT = 2

const admin = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  })

export type HakpatzotPaidState =
  | { state: 'unknown' }
  | { state: 'pending' }
  | { state: 'paid'; documentNumber: string; documentUrl: string | null }

const TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Looks a submission up by iCredit's public sale token. Unlike
 * paid-events.ts's registrationStateByToken (one row per token), a hakpatzot
 * submission can insert several rows (one per selected date) that all share
 * the same token, so this reads them as a set instead of assuming one row.
 */
export async function hakpatzotStateByToken(token: string | null | undefined): Promise<HakpatzotPaidState> {
  if (!token || !TOKEN.test(token)) return { state: 'unknown' }
  const { data, error } = await admin()
    .from('hakpatzot_registrations')
    .select('status, document_number, document_url')
    .eq('icredit_public_sale_token', token)
  if (error) console.error('[hakpatzot] token lookup failed:', error.message)
  if (!data || data.length === 0) return { state: error ? 'pending' : 'unknown' }
  const paid = data.find((r) => r.status === 'paid' && r.document_number)
  if (paid) return { state: 'paid', documentNumber: paid.document_number!, documentUrl: paid.document_url ?? null }
  return { state: 'pending' }
}
