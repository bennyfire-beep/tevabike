// Paid events (server only): prices and the WhatsApp group link, edited by the
// coordinator at /admin/coordinator/paid-events (table `paid_events`), plus
// the confirmation email a rider gets once the payment is verified.
//
// Rule for every paid event:
//   the group link goes out ONLY after iCredit verified the payment AND the
//   חשבונית מס קבלה was issued — in the confirmation email and on the
//   thank-you page. Never to someone who has not paid. No WhatsApp API is used:
//   the coordinator opens the group and pastes its invite link.
//
// To add an event: insert a row into paid_events (slug, title, prices with the
// keys its form uses), read it with getPaidEvent(slug) in the page and the
// registration API, and call sendPaidConfirmation from its iCredit IPN.

import { createClient } from '@supabase/supabase-js'

export type PriceOption = { key: string; label: string; price: number }
export type PaidEvent = {
  slug: string
  title: string
  whatsapp_group_url: string | null
  prices: PriceOption[]
}

export const WHATSAPP_GROUP_URL = /^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]+$/

const admin = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  })

/** Reads an event with the service role. null if missing or unreadable. */
export async function getPaidEvent(slug: string): Promise<PaidEvent | null> {
  const { data, error } = await admin()
    .from('paid_events')
    .select('slug, title, whatsapp_group_url, prices')
    .eq('slug', slug)
    .maybeSingle()
  if (error || !data) {
    if (error) console.error('[paid-events] read failed:', slug, error.message)
    return null
  }
  const prices = Array.isArray(data.prices)
    ? (data.prices as PriceOption[]).filter(
        (p) => p && typeof p.key === 'string' && typeof p.label === 'string' && Number(p.price) > 0
      ).map((p) => ({ key: p.key, label: p.label, price: Number(p.price) }))
    : []
  const url = data.whatsapp_group_url?.trim() || null
  return {
    slug: data.slug,
    title: data.title,
    whatsapp_group_url: url && WHATSAPP_GROUP_URL.test(url) ? url : null,
    prices,
  }
}

export const priceOf = (ev: PaidEvent, key: string) => ev.prices.find((p) => p.key === key) ?? null

export const inviteText = (title: string) =>
  `אנא הצטרפו לקבוצת הוואטסאפ של ${title}, כדי לקבל את העדכונים האחרונים לפני הנסיעה עם כל הפרטים המדויקים.`

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

const button = (href: string, text: string, bg: string) =>
  `<a href="${esc(href)}" style="display:inline-block;background:${bg};color:#ffffff;text-decoration:none;font-weight:700;font-size:16px;padding:14px 26px;border-radius:10px">${esc(text)}</a>`

/**
 * Confirmation email to the rider. Call only after iCredit verified the
 * payment and a document number exists. Order: bold group invite, join
 * button, then the invoice, then the registration summary.
 * Returns true when Resend accepted the email.
 */
export async function sendPaidConfirmation(p: {
  to: string
  firstName: string
  event: PaidEvent
  dates: string
  documentNumber: string
  documentUrl: string | null
  amount: number
  summary: [string, string][]
  isTest: boolean
}): Promise<boolean> {
  const key = process.env.RESEND_API_KEY
  if (!key) {
    console.error('[paid-events] RESEND_API_KEY missing, confirmation not sent')
    return false
  }
  const group = p.event.whatsapp_group_url
  const html = `<div dir="rtl" style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#1a1a1a;line-height:1.6">
  <h2 style="margin:0 0 8px">${esc(p.firstName)}, ההרשמה ל${esc(p.event.title)} אושרה 🎉</h2>
  <p style="margin:0 0 20px;color:#555">${esc(p.dates)} · התשלום התקבל והמקום שלך שמור.</p>
  ${group ? `<div style="background:#E9F8EF;border:2px solid #25D366;border-radius:12px;padding:20px;text-align:center;margin:0 0 24px">
    <p style="margin:0 0 16px;font-size:17px"><strong>${esc(inviteText(p.event.title))}</strong></p>
    ${button(group, 'להצטרפות לקבוצת הוואטסאפ', '#1FA855')}
  </div>` : ''}
  <div style="border:1px solid #ddd;border-radius:12px;padding:18px;margin:0 0 24px">
    <p style="margin:0 0 6px;font-weight:700">חשבונית מס קבלה מס' ${esc(p.documentNumber)} · ${esc(p.amount.toLocaleString('he-IL'))} ₪</p>
    ${p.documentUrl ? `<p style="margin:10px 0 0">${button(p.documentUrl, 'לצפייה בחשבונית', '#333333')}</p>` : '<p style="margin:0;color:#555">החשבונית נשלחת אליך גם במייל נפרד.</p>'}
  </div>
  <table style="border-collapse:collapse;font-size:14px;margin:0 0 20px">
    ${p.summary.map(([k, v]) => `<tr><td style="padding:4px 0 4px 14px;font-weight:700;vertical-align:top">${esc(k)}</td><td style="padding:4px 0">${esc(v)}</td></tr>`).join('')}
  </table>
  <p style="margin:0;color:#555;font-size:14px">שאלות? בני, 052-5708084 · טבע בייק</p>
</div>`
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: 'Teva Bike <leads@mail.tevabike.com>',
        to: [p.to],
        subject: `${p.isTest ? '[בדיקה] ' : ''}ההרשמה ל${p.event.title} אושרה`,
        html,
      }),
    })
    if (!res.ok) console.error('[paid-events] Resend refused:', res.status, await res.text())
    return res.ok
  } catch (e) {
    console.error('[paid-events] confirmation failed:', e)
    return false
  }
}

export type RegistrationState =
  | { state: 'unknown' }                      // no such token
  | { state: 'pending' }                      // not verified yet (IPN not in, or not paid)
  | { state: 'paid'; documentNumber: string; documentUrl: string | null }

const TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Looks a registration up by iCredit's public sale token (the ?Token= that
 * iCredit appends to the thank-you URL). 'paid' only when the IPN verified the
 * payment AND an invoice number was recorded — the condition for showing the
 * WhatsApp group link. `table` must have status, document_number, document_url
 * and icredit_public_sale_token.
 */
export async function registrationStateByToken(table: string, token: string | null | undefined): Promise<RegistrationState> {
  if (!token || !TOKEN.test(token)) return { state: 'unknown' }
  const { data, error } = await admin()
    .from(table)
    .select('status, document_number, document_url')
    .eq('icredit_public_sale_token', token)
    .maybeSingle()
  if (error) console.error('[paid-events] token lookup failed:', table, error.message)
  if (!data) return { state: error ? 'pending' : 'unknown' }
  if (data.status === 'paid' && data.document_number) {
    return { state: 'paid', documentNumber: data.document_number, documentUrl: data.document_url ?? null }
  }
  return { state: 'pending' }
}

/**
 * One-time ₪1 test link: /<event>?test=<code>, where <code> is paid_events.test_code.
 * The coordinator turns it on by setting a code and off by clearing it; with
 * no code set, no test payment is possible. A test row is flagged is_test.
 */
export async function isValidTestCode(slug: string, code: unknown): Promise<boolean> {
  if (typeof code !== 'string' || !/^[a-f0-9]{32}$/.test(code)) return false
  const { data } = await admin().from('paid_events').select('test_code').eq('slug', slug).maybeSingle()
  return !!data?.test_code && data.test_code === code
}
