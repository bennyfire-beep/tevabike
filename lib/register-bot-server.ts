// Server side of the registration bot: saves the registration and opens the
// first month's payment link. Shared by the chat (app/api/register-bot) and by
// AI assistants (app/api/mcp). The price comes from planFor, never from the
// caller.
//
// The caller picks the registration's id, so a resend after a lost response
// finds the same row instead of registering (and charging) twice.
import type { AdminDb } from '@/lib/admin-api'
import { TABLE as PAYMENT_LINKS, codeFromPayPath, payPath } from '@/lib/payment-links'
import { newCode } from '@/lib/payment-links-server'
import { planFor, splitName, type Answers } from '@/lib/register-bot'
import { notifyRegistration } from '@/lib/registration-notify'
import { whatsappOptinFields } from '@/lib/whatsapp-optin'
import { sendRegistrationConfirmation } from '@/lib/whatsapp-templates'

const utm = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 120) : null)

/** Creates the payment link of a registration unless it is already there. */
async function ensureLink(db: AdminDb, code: string, amount: number, label: string, name: string, phone: string, email: string) {
  const { error } = await db.from(PAYMENT_LINKS).upsert(
    {
      code, amount, description: `חודש ראשון: ${label}`.slice(0, 100),
      customer_name: name, customer_phone: phone, customer_email: email,
    },
    { onConflict: 'code', ignoreDuplicates: true },
  )
  if (error) console.error('[register-bot] payment link insert failed:', error.message)
  return !error
}

export type RegisterResult =
  | { ok: true; payCode: string | null; payExpected: boolean; amount: number | null; label: string }
  | { ok: false; error: string; status: number }

/** `a` must come from replay(): it is trusted to be complete and valid. */
export async function registerFromAnswers(
  db: AdminDb, id: string, a: Answers,
  o: { source: 'bot' | 'ai_assistant'; utm?: Record<string, unknown> },
): Promise<RegisterResult> {
  const kids = a.type === 'kids'
  const plan = planFor(a)
  const optin = a.optin === 'yes'
  const utm_source = utm(o.utm?.utm_source)
  const source = (utm_source ?? o.source).toLowerCase()
  let code = plan.payNow && plan.amount !== null ? newCode() : null

  const row = {
    id,
    full_name: a.full_name!, phone: a.phone!, email: a.email!, branch: a.branch!, city: a.city!,
    class_type: plan.classType,
    registration_type: kids ? 'annual_kids' : 'annual_adults',
    membership_plan: kids ? 'center' : null,
    track: plan.track, chosen_day: plan.chosenDay, amount_monthly: plan.amount,
    child_name: kids ? a.child_name! : null,
    child_age: kids ? Number(a.child_age) : null,
    notes: a.notes || null,
    status: 'pending', source,
    utm_source, utm_medium: utm(o.utm?.utm_medium), utm_campaign: utm(o.utm?.utm_campaign),
    payment_url: code ? payPath(code) : null,
  }

  const { error } = await db.from('registrations').insert({ ...row, ...whatsappOptinFields(optin, 'register_bot') })
  const resend = error?.code === '23505'
  if (error && !resend) {
    console.error('[register-bot] insert failed:', error.message)
    return { ok: false, error: 'שמירת ההרשמה נכשלה. נסו שוב בעוד רגע.', status: 500 }
  }
  if (resend) {
    const { data: prev, error: readErr } = await db
      .from('registrations').select('phone, payment_url').eq('id', id).maybeSingle()
    if (readErr) return { ok: false, error: 'שגיאת שרת. נסו שוב בעוד רגע.', status: 500 }
    if (!prev || prev.phone !== a.phone) return { ok: false, error: 'ההרשמה כבר קיימת. התחילו שיחה חדשה.', status: 409 }
    code = codeFromPayPath(prev.payment_url)
  }

  // A failed link does not lose the registration: the staff sees it as unpaid.
  const linked = code !== null && plan.amount !== null
    ? await ensureLink(db, code, plan.amount, plan.label, a.full_name!, a.phone!, a.email!)
    : false

  if (!resend) {
    await notifyRegistration({
      full_name: row.full_name, phone: row.phone, branch: row.branch, registration_type: row.registration_type,
      child_name: row.child_name, child_age: a.child_age ?? null, city: row.city,
      membership_plan: row.membership_plan, track: row.track, chosen_day: row.chosen_day,
      promo_code: null, source, utm_campaign: row.utm_campaign,
      payment: linked
        ? `חודש ראשון ₪${plan.amount}, ממתין לתשלום באשראי. מייל נוסף יגיע כשישולם`
        : 'ללא תשלום בבוט, צריך לתאם עם הלקוח',
    })
    if (optin) {
      // Never throws; a no-op until the template is configured.
      const sent = await sendRegistrationConfirmation(a.phone!, splitName(a.full_name!).first, `חוג ${a.branch}`, new Date().toLocaleDateString('he-IL', { timeZone: 'Asia/Jerusalem' }))
      if ('ok' in sent && sent.ok)
        await db.from('registrations').update({ whatsapp_confirmation_sent_at: new Date().toISOString() }).eq('id', id)
    }
  }

  return { ok: true, payCode: linked ? code : null, payExpected: plan.payNow, amount: plan.amount, label: plan.label }
}
