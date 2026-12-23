// Server-only helpers for payment links (service role).
import { randomInt } from 'crypto'
import { adminDb } from '@/lib/admin-api'
import { TABLE, isCode, type LinkStatus } from '@/lib/payment-links'

// Always the live payment page, the same one the paid events use.
export const ICREDIT_API = 'https://icredit.rivhit.co.il/API/PaymentPageRequest.svc'

// Rivhit document type 2 = "חשבונית מס קבלה". iCredit issues and emails it.
export const RIVHIT_DOC_INVOICE_RECEIPT = 2

// No 0/o/1/l/i, so a code read over the phone is not misheard.
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'
export const newCode = () => Array.from({ length: 12 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')

export type PublicLink = {
  id: string; code: string; amount: number; description: string; status: LinkStatus; customer_name: string | null
}

/** What the customer page may know. Throws when the database cannot be read. */
export async function getLinkByCode(code: string): Promise<PublicLink | null> {
  if (!isCode(code)) return null
  const db = adminDb()
  if (!db) throw new Error('server_misconfigured')
  const { data, error } = await db
    .from(TABLE)
    .select('id, code, amount, description, status, customer_name')
    .eq('code', code)
    .maybeSingle()
  if (error) throw new Error(`[pay] read failed: ${error.message}`)
  return data ? { ...(data as PublicLink), amount: Number(data.amount) } : null
}
