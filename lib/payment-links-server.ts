// Server-only helpers for payment links (service role).
import { randomInt } from 'crypto'
import { adminDb } from '@/lib/admin-api'
import { MAX_EMAIL, MAX_FIRST_NAME, MAX_LAST_NAME, TABLE, isCode, payPath, type LinkStatus } from '@/lib/payment-links'
import { shopInvoiceItems } from '@/lib/shop-order-payment'
import { clothingInvoiceItems, renewClothingHold } from '@/lib/tshirt-stock-server'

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

export type Payer = { first: string; last: string; email: string; phone: string }

/**
 * Opens iCredit's payment page for an open link and remembers who is paying.
 * Used by /pay/<code> and by the clothing shop, which already has the details.
 * The amount always comes from our table, never from the browser.
 */
export async function openIcreditPage(
  link: { id: string; code: string; amount: number; description: string }, payer: Payer, origin: string,
): Promise<{ payUrl: string } | { error: string; status: number }> {
  const token = process.env.ICREDIT_PRIVATE_TOKEN
  const db = adminDb()
  if (!token || !db) {
    console.error('[pay] ICREDIT_PRIVATE_TOKEN or Supabase keys are not set')
    return { error: 'התשלום לא זמין כרגע. נסו שוב מאוחר יותר או התקשרו לבני 052-5708084', status: 503 }
  }

  // A clothing order: the shirts may have been sold since it was placed.
  if (!(await renewClothingHold(db, link.id)))
    return { error: 'המידה שהזמנתם אזלה בינתיים. אפשר להזמין מידה אחרת בחנות, או לדבר עם בני 052-5708084', status: 409 }
  const items = (await clothingInvoiceItems(db, link)) ?? (await shopInvoiceItems(db, link)) ?? [{ UnitPrice: link.amount, Quantity: 1, Description: link.description }]

  let page: { URL?: string; Status?: number; PrivateSaleToken?: string; DebugMessage?: string | null } = {}
  try {
    const res = await fetch(`${ICREDIT_API}/GetUrl`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        GroupPrivateToken: token,
        Items: items,
        PriceIncludeVAT: true,
        RedirectURL: `${origin}/pay/${link.code}/paid`,
        FailRedirectURL: `${origin}/pay/${link.code}?payment=failed`,
        IPNURL: `${origin}/api/pay/ipn`,
        CustomerFirstName: payer.first,
        CustomerLastName: payer.last,
        EmailAddress: payer.email,
        PhoneNumber: payer.phone,
        Custom1: link.id,
        Order: link.code,
        DocumentType: RIVHIT_DOC_INVOICE_RECEIPT,
        DocumentLanguage: 'he',
        SendMail: true,
      }),
      cache: 'no-store',
    })
    page = await res.json()
  } catch (e) {
    console.error('[pay] iCredit GetUrl failed:', e)
  }
  if (page.Status !== 0 || !page.URL) {
    console.error('[pay] iCredit GetUrl refused:', page.Status, page.DebugMessage)
    return { error: 'לא הצלחנו לפתוח את עמוד התשלום. נסו שוב בעוד רגע.', status: 502 }
  }

  // The link may have been paid in another tab meanwhile: touch open rows only.
  const { data: saved, error } = await db
    .from(TABLE)
    .update({
      customer_name: `${payer.first} ${payer.last}`, customer_email: payer.email, customer_phone: payer.phone,
      icredit_private_sale_token: page.PrivateSaleToken ?? null,
    })
    .eq('id', link.id)
    .eq('status', 'open')
    .select('id')
  if (error) {
    console.error('[pay] saving customer failed:', error.message)
    return { error: 'שגיאת שרת. נסו שוב בעוד רגע.', status: 500 }
  }
  if (!saved?.length) return { error: 'הקישור כבר שולם או בוטל', status: 409 }
  return { payUrl: page.URL }
}

/**
 * A shop order was placed: straight to the card page. When the name does not
 * split into first and last, or iCredit does not answer, the customer gets
 * /pay/<code> and pays from there.
 */
export async function shopPayUrl(
  link: { id: string; code: string; amount: number; description: string },
  customer: { name: string; email: string; phone: string }, origin: string,
): Promise<string> {
  const [first, ...rest] = customer.name.trim().split(/\s+/)
  const last = rest.join(' ')
  const email = customer.email.toLowerCase()
  const phone = customer.phone.replace(/[^\d+]/g, '')
  if (last && first.length <= MAX_FIRST_NAME && last.length <= MAX_LAST_NAME && email.length <= MAX_EMAIL
    && phone.length >= 9 && phone.length <= 15) {
    const opened = await openIcreditPage(link, { first, last, email, phone }, origin)
    if ('payUrl' in opened) return opened.payUrl
  }
  return `${origin}${payPath(link.code)}`
}
