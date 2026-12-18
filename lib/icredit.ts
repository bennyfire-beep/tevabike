// ─────────────────────────────────────────────────────────────────────────────
// iCredit (Rivhit's clearing) — payment page per registrant.
//
//   1. createPaymentUrl → POST /API/PaymentPageRequest.svc/GetUrl with the
//      exact amount; the rider is sent to the returned URL.
//   2. iCredit posts an IPN to our IPNURL after a successful charge. The IPN is
//      only a claim: verifySale → POST /Verify must answer "VERIFIED" before a
//      registration is marked paid.
//   3. The חשבונית מס קבלה is issued by iCredit itself, from the payment page's
//      Rivhit settings (document type, e-mail to the customer). The IPN carries
//      DocumentNum / DocumentURL / DocumentType. No separate Rivhit API call.
//
// Mode: test unless ICREDIT_MODE=live. Test talks to testicredit.rivhit.co.il
// with ICREDIT_TEST_TOKEN (or the sandbox page token from Rivhit's API docs);
// live talks to icredit.rivhit.co.il with ICREDIT_PRIVATE_TOKEN — the
// payment page's GroupPrivateToken, a UUID. Tokens live only in Vercel env vars.
// Docs: https://rivhit-api.readme.io/reference/post_api-paymentpagerequest-svc-geturl
// ─────────────────────────────────────────────────────────────────────────────

import { safeEqual } from '@/lib/security'

export type ICreditMode = 'test' | 'live'

// Sandbox payment page used in Rivhit's own API examples (test environment only).
const DOCS_TEST_TOKEN = 'a1408bfc-18da-49dc-aa77-d65870f7943e'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function icreditMode(): ICreditMode {
  return process.env.ICREDIT_MODE?.trim().toLowerCase() === 'live' ? 'live' : 'test'
}

function config(mode: ICreditMode = icreditMode()) {
  const base = mode === 'live' ? 'https://icredit.rivhit.co.il' : 'https://testicredit.rivhit.co.il'
  const token = (mode === 'live'
    ? process.env.ICREDIT_PRIVATE_TOKEN
    : process.env.ICREDIT_TEST_TOKEN || DOCS_TEST_TOKEN)?.trim() ?? ''
  return { mode, base, token }
}

/** True when the configured token has the shape of a GroupPrivateToken. */
export function tokenLooksValid(mode: ICreditMode = icreditMode()): boolean {
  return UUID.test(config(mode).token)
}

/** Constant-time check that an IPN came for our payment page. */
export function isOurPage(groupPrivateToken: string, mode: ICreditMode): boolean {
  const { token } = config(mode)
  return !!token && !!groupPrivateToken && safeEqual(groupPrivateToken.trim().toLowerCase(), token.toLowerCase())
}

export type PaymentRequest = {
  amount: number
  catalogNumber: string
  description: string
  firstName: string
  lastName: string
  email: string
  phone: string
  reference: string // our registration id, echoed back in the IPN as Custom1
  redirectUrl: string
  ipnUrl: string
}

export async function createPaymentUrl(
  p: PaymentRequest,
  forceMode?: ICreditMode,
): Promise<{ url: string; saleToken: string | null; mode: ICreditMode }> {
  const { mode, base, token } = config(forceMode)
  if (!UUID.test(token)) {
    // Describe the shape only, never the value.
    const shape = token
      ? `length ${token.length}, dashes ${(token.match(/-/g) ?? []).length}, url ${/https?:|\//i.test(token)}, quotes ${/["']/.test(token)}`
      : 'empty'
    throw new Error(`iCredit token missing or not a UUID (mode ${mode}; ${shape}; env ${process.env.VERCEL_ENV ?? '-'})`)
  }

  const docType = Number(process.env.ICREDIT_DOCUMENT_TYPE)
  const body: Record<string, unknown> = {
    GroupPrivateToken: token,
    Items: [{ Id: 0, CatalogNumber: p.catalogNumber, UnitPrice: p.amount, Quantity: 1, Description: p.description }],
    RedirectURL: p.redirectUrl,
    IPNURL: p.ipnUrl,
    IPNMethod: 1, // POST
    PriceIncludeVAT: true,
    CustomerFirstName: p.firstName.slice(0, 20),
    CustomerLastName: p.lastName.slice(0, 30),
    EmailAddress: p.email.slice(0, 50),
    PhoneNumber: p.phone.slice(0, 15),
    Custom1: p.reference,
    SendMail: true,
    DocumentLanguage: 'he',
  }
  // Optional: force the Rivhit document type; otherwise the payment page's setting is used.
  if (Number.isInteger(docType) && docType > 0) body.DocumentType = docType

  const res = await fetch(`${base}/API/PaymentPageRequest.svc/GetUrl`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  })
  const data = (await res.json().catch(() => null)) as
    | { Status?: number; URL?: string; PrivateSaleToken?: string; DebugMessage?: string | null }
    | null
  if (!res.ok || !data || data.Status !== 0 || !data.URL) {
    throw new Error(`iCredit GetUrl failed (${mode}, HTTP ${res.status}, status ${data?.Status ?? '—'}): ${data?.DebugMessage ?? ''}`)
  }
  return { url: data.URL, saleToken: data.PrivateSaleToken ?? null, mode }
}

/** Ask iCredit whether an IPN's sale is real. Only "VERIFIED" counts. */
export async function verifySale(saleId: string, totalAmount: number, mode: ICreditMode): Promise<boolean> {
  const { base, token } = config(mode)
  const res = await fetch(`${base}/API/PaymentPageRequest.svc/Verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ GroupPrivateToken: token, SaleId: saleId, TotalAmount: totalAmount }),
    cache: 'no-store',
  })
  const data = (await res.json().catch(() => null)) as { Status?: string } | null
  return res.ok && data?.Status === 'VERIFIED'
}
