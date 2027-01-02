// "You signed up, only the payment is left": one email with the payment link,
// for whoever registered through the bot and did not pay within WAIT_MINUTES.
//
// The email is handed to Resend right away with a later sending time, and is
// called off when the payment is verified (the IPN routes). Without the table
// (supabase/migrations/20261230b_payment_reminders.sql) nothing is ever
// scheduled, because then it could not be called off. Never from a preview.
import { createHash } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'

const WAIT_MINUTES = 20
/** Resend's free plan sends 100 a day for the whole site. */
const MAX_A_DAY = 40
const MAX_FOR_ONE = 3
const TABLE = 'payment_reminders'

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

const resend = (path: string, body?: unknown) =>
  fetch(`https://api.resend.com/emails${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(8000),
  })

export type Reminder = {
  /** What is paid, for example "open-session:<registration id>". */
  ref: string
  to: string
  firstName: string
  activity: string
  amount: number
  payUrl: string
}

export function reminderHtml(r: Pick<Reminder, 'firstName' | 'activity' | 'amount' | 'payUrl'>) {
  return `<div dir="rtl" style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#1a1a1a;line-height:1.6">
  <h2 style="margin:0 0 8px">${esc(r.firstName)}, נשאר רק לסגור את התשלום</h2>
  <p style="margin:0 0 6px">ההרשמה ל<strong>${esc(r.activity)}</strong> נקלטה, והתשלום עוד לא הושלם.</p>
  <p style="margin:0 0 20px">לתשלום: ${esc(r.amount.toLocaleString('he-IL'))} ₪. המקום נשמר רק אחרי התשלום.</p>
  <p style="margin:0 0 20px"><a href="${esc(r.payUrl)}" style="display:inline-block;background:#D4288A;color:#ffffff;text-decoration:none;font-weight:700;font-size:16px;padding:14px 26px;border-radius:10px">לתשלום מאובטח באשראי</a></p>
  <p style="margin:0;color:#555;font-size:14px">כבר שילמתם, או שהתחרטתם? אפשר להתעלם מהמייל הזה. טבע בייק</p>
</div>`
}

/** true: the email is waiting to be sent. Never throws, and never fails a registration. */
export async function remindToPay(db: SupabaseClient, r: Reminder): Promise<boolean> {
  if (process.env.VERCEL_ENV !== 'production' || !process.env.RESEND_API_KEY || !/^https:\/\//.test(r.payUrl)) return false
  try {
    const who = createHash('sha256').update(r.to.toLowerCase()).digest('hex').slice(0, 24)
    const since = new Date(Date.now() - 24 * 60 * 60_000).toISOString()
    const count = () => db.from(TABLE).select('ref', { count: 'exact', head: true }).gte('created_at', since)
    const [all, mine] = await Promise.all([count(), count().eq('who', who)])
    if (all.error || mine.error || (all.count ?? 0) >= MAX_A_DAY || (mine.count ?? 0) >= MAX_FOR_ONE) return false

    // The row first: an email that is not written down could not be called off.
    const { error } = await db.from(TABLE).insert({ ref: r.ref, who })
    if (error) return error.code === '23505'
    const res = await resend('', {
      from: 'Teva Bike <leads@mail.tevabike.com>',
      to: [r.to],
      subject: `נשאר רק לשלם: ${r.activity}`,
      html: reminderHtml(r),
      scheduled_at: new Date(Date.now() + WAIT_MINUTES * 60_000).toISOString(),
    })
    const id = res.ok ? (await res.json())?.id : null
    if (!id) { console.error('[payment-reminder] not scheduled:', res.status); return false }
    const saved = await db.from(TABLE).update({ email_id: id }).eq('ref', r.ref).select('ref')
    if (saved.error || !saved.data?.length) { await resend(`/${id}/cancel`); return false }
    return true
  } catch (e) {
    console.error('[payment-reminder] failed:', (e as Error).name)
    return false
  }
}

/** The payment was verified. Never throws. */
export async function paidSoNoReminder(db: SupabaseClient, ref: string): Promise<void> {
  try {
    const { data } = await db.from(TABLE).select('email_id').eq('ref', ref).maybeSingle()
    if (data?.email_id) await resend(`/${data.email_id}/cancel`)
  } catch (e) {
    console.error('[payment-reminder] not called off:', (e as Error).name)
  }
}
