// Free-amount payment links: shared by the coordinator screen, the customer
// page (/pay/<code>) and the iCredit routes. Safe to import from the client.

export const TABLE = 'payment_links'

export const MIN_AMOUNT = 1
export const MAX_AMOUNT = 50000
export const MAX_DESCRIPTION = 100

// iCredit's limits on the customer fields of GetUrl.
export const MAX_FIRST_NAME = 20
export const MAX_LAST_NAME = 30
export const MAX_EMAIL = 50

export type LinkStatus = 'open' | 'paid' | 'cancelled'

export type PaymentLink = {
  id: string
  code: string
  created_at: string
  amount: number
  description: string
  status: LinkStatus
  customer_name: string | null
  customer_phone: string | null
  customer_email: string | null
  paid_at: string | null
  document_number: string | null
  document_url: string | null
}

const CODE = /^[a-z0-9]{12}$/
export const isCode = (v: unknown): v is string => typeof v === 'string' && CODE.test(v)

/** "1,250.50" → 1250.5. null when it is not a chargeable amount. */
export function parseAmount(v: unknown): number | null {
  const s = String(v ?? '').replace(/[,\s₪]/g, '')
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null
  const n = Number(s)
  return n >= MIN_AMOUNT && n <= MAX_AMOUNT ? n : null
}

/** Israeli ID (or company number): up to 9 digits with a valid check digit. Returns 9 digits, or null. */
export function parseIsraeliId(v: unknown): string | null {
  const digits = String(v ?? '').replace(/[\s-]/g, '')
  if (!/^\d{5,9}$/.test(digits)) return null
  const id = digits.padStart(9, '0')
  const sum = [...id].reduce((acc, d, i) => {
    const n = Number(d) * (i % 2 ? 2 : 1)
    return acc + (n > 9 ? n - 9 : n)
  }, 0)
  return sum > 0 && sum % 10 === 0 ? id : null
}

export const shekels = (n: number) =>
  `${Number(n).toLocaleString('he-IL', { minimumFractionDigits: Number.isInteger(Number(n)) ? 0 : 2, maximumFractionDigits: 2 })} ₪`
