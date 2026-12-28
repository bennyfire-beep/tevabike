// The payer's name for iCredit. Its card page answers "שם הלקוח אינו תקין"
// when the last name is missing, so every form with one name field asks for a
// first and a last name before the payment page opens. Safe on the client.
import { MAX_FIRST_NAME, MAX_LAST_NAME } from '@/lib/payment-links'

export const FULL_NAME_LABEL = 'שם פרטי ושם משפחה'
export const FULL_NAME_ERROR = 'יש למלא שם פרטי ושם משפחה של מי שמשלם/ת'

const letters = (s: string) => (s.match(/\p{L}/gu) ?? []).length

/** "דנה לוי כהן" → { first: 'דנה', last: 'לוי כהן' }. null when a part is missing or too long for iCredit. */
export function splitFullName(raw: string): { first: string; last: string } | null {
  const [first = '', ...rest] = raw.trim().split(/\s+/)
  const last = rest.join(' ')
  if (letters(first) < 2 || letters(last) < 2) return null
  if (first.length > MAX_FIRST_NAME || last.length > MAX_LAST_NAME) return null
  return { first, last }
}
