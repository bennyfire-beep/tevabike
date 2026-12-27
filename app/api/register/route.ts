import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { whatsappOptinFields } from '@/lib/whatsapp-optin'
import { notifyRegistration } from '@/lib/registration-notify'
import { sendRegistrationConfirmation } from '@/lib/whatsapp-templates'

export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const isKids = body.registration_type === 'kids'

    if (!body.full_name || !body.phone || !body.branch || (isKids && !body.child_name)) {
      return NextResponse.json({ error: 'חסרים שדות חובה' }, { status: 400 })
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!url || !serviceKey) {
      // Booleans only — never log the secret itself, just whether it's present,
      // so a missing-env-var report says exactly which var to go add.
      console.error(
        `[register] missing env var(s), cannot save registration: NEXT_PUBLIC_SUPABASE_URL=${!!url} SUPABASE_SERVICE_ROLE_KEY=${!!serviceKey}`
      )
      return NextResponse.json({ error: 'השרת לא מוגדר נכון' }, { status: 500 })
    }
    const supabase = createClient(url, serviceKey)

    // Campaign attribution — optional, capped, and never allowed to block a
    // registration. `source` is the coarse channel used for grouping.
    const utm = (v: unknown) =>
      typeof v === 'string' && v.trim() ? v.trim().slice(0, 120) : null
    const utm_source   = utm(body.utm_source)
    const utm_medium   = utm(body.utm_medium)
    const utm_campaign = utm(body.utm_campaign)

    const { data: inserted, error } = await supabase
      .from('registrations')
      .insert({
        full_name: body.full_name,
        phone: body.phone,
        email: body.email || null,
        branch: body.branch,
        city: body.city || null,
        class_type: body.class_type || null,
        registration_type: body.registration_type === 'adults' ? 'annual_adults' : 'annual_kids',
        membership_plan: body.membership_plan || null,
        track: body.track || null,
        chosen_day:
          body.chosen_day === '' || body.chosen_day === null || body.chosen_day === undefined
            ? null
            : parseInt(String(body.chosen_day), 10),
        amount_monthly: body.amount_monthly ?? null,
        promo_code: body.promo_code || null,
        child_name: body.child_name || null,
        child_age: body.child_age ? parseInt(body.child_age, 10) : null,
        notes: body.notes || null,
        status: 'pending',
        source: (utm_source ?? 'website').toLowerCase(),
        utm_source,
        utm_medium,
        utm_campaign,
        ...whatsappOptinFields(body.whatsapp_optin === true, 'youth_registration'),
      })
      .select('id')
      .single()

    if (error) {
      console.error('registration insert failed:', error)
      return NextResponse.json({ error: 'שמירת ההרשמה נכשלה' }, { status: 500 })
    }

    // WhatsApp confirmation template — opt-in only, and never allowed to block
    // or slow down the response to the parent. Safe no-op until
    // WHATSAPP_REGISTRATION_TEMPLATE_NAME is configured (see lib/whatsapp-templates).
    if (body.whatsapp_optin === true && inserted) {
      const firstName = (body.full_name || '').trim().split(/\s+/)[0] || body.full_name
      const activityName = body.branch ? `חוג ${body.branch}` : 'ההרשמה השנתית'
      const dateLabel = new Date().toLocaleDateString('he-IL')
      sendRegistrationConfirmation(body.phone, firstName, activityName, dateLabel)
        .then(async (result) => {
          if ('ok' in result && result.ok) {
            await supabase
              .from('registrations')
              .update({ whatsapp_confirmation_sent_at: new Date().toISOString() })
              .eq('id', inserted.id)
          }
        })
        .catch((e) => console.error('[register] whatsapp confirmation failed (registration was still saved):', e))
    }

    // Best-effort alert — the registration is already stored either way.
    await notifyRegistration({
      full_name: body.full_name,
      phone: body.phone,
      branch: body.branch,
      registration_type: body.registration_type === 'adults' ? 'annual_adults' : 'annual_kids',
      child_name: body.child_name || null,
      child_age: body.child_age || null,
      city: body.city || null,
      membership_plan: body.membership_plan || null,
      track: body.track || null,
      chosen_day:
        body.chosen_day === '' || body.chosen_day === null || body.chosen_day === undefined
          ? null
          : parseInt(String(body.chosen_day), 10),
      promo_code: body.promo_code || null,
      source: (utm_source ?? 'website').toLowerCase(),
      utm_campaign,
    })

    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error(e)
    return NextResponse.json({ error: 'שגיאת שרת' }, { status: 500 })
  }
}
