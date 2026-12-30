import { NextRequest, NextResponse } from 'next/server'
import { adminDb } from '@/lib/admin-api'
import { HELP_CONTACT, planFor, replay, splitName } from '@/lib/register-bot'
import { remindToPay } from '@/lib/payment-reminder'
import { payPath } from '@/lib/payment-links'
import { registerFromAnswers } from '@/lib/register-bot-server'
import { clientIp, throttle } from '@/lib/throttle'

// ============================================================
// נתיב: app/api/register-bot/route.ts
// סוף השיחה עם בוט ההרשמה. הדפדפן שולח תשובות בלבד, והן נבדקות כאן שוב.
// ============================================================

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const fail = (error: string, status: number) => NextResponse.json({ error }, { status })
const BUSY = `יש עכשיו עומס בהרשמה. נסו שוב מאוחר יותר, או הירשמו אצל ${HELP_CONTACT}.`

// Brakes against floods. The first counts per visitor and per server instance;
// the other two count saved rows, so they hold across instances.
// Both are far above a busy day.
const tooMany = throttle(8, 10 * 60_000)
const MAX_IN_10_MINUTES = 20
const MAX_PER_PHONE_A_DAY = 5

type Db = NonNullable<ReturnType<typeof adminDb>>
async function flooded(db: Db, id: string, phone: string): Promise<boolean> {
  const since = (ms: number) => new Date(Date.now() - ms).toISOString()
  const count = () => db.from('registrations').select('id', { count: 'exact', head: true }).neq('id', id)
  const [all, mine] = await Promise.all([
    count().gte('created_at', since(10 * 60_000)),
    count().eq('phone', phone).gte('created_at', since(24 * 60 * 60_000)),
  ])
  // A failed count never blocks a customer.
  return (all.count ?? 0) >= MAX_IN_10_MINUTES || (mine.count ?? 0) >= MAX_PER_PHONE_A_DAY
}

export async function POST(req: NextRequest) {
  const db = process.env.VERCEL_ENV === 'preview' ? null : adminDb()
  if (!db && process.env.VERCEL_ENV !== 'preview') {
    console.error('[register-bot] Supabase keys are not set')
    return fail(`ההרשמה לא זמינה כרגע. אפשר להירשם אצל ${HELP_CONTACT}`, 503)
  }
  const body = await req.json().catch(() => null)
  const id = String(body?.id ?? '').toLowerCase()
  const r = body?.answers && typeof body.answers === 'object' ? replay(body.answers) : null
  if (!UUID.test(id) || !r?.ok) return fail('חסרים פרטים בהרשמה. התחילו שיחה חדשה.', 400)

  if (tooMany(clientIp(req))) return fail(BUSY, 429)

  // A preview of the site checks the answers and stops here: nothing is saved
  // and nobody gets a message.
  if (!db) {
    const plan = planFor(r.answers)
    return NextResponse.json({ ok: true, test: true, payCode: null, payExpected: plan.payNow, amount: plan.amount, label: plan.label })
  }
  if (await flooded(db, id, r.answers.phone!)) return fail(BUSY, 429)

  const saved = await registerFromAnswers(db, id, r.answers, { source: 'bot', utm: body })
  if (!saved.ok) return fail(saved.error, saved.status)
  // Registered in the customers' app: whoever does not get to pay receives the link by email.
  const reminder = body?.utm_source === 'app' && !!saved.payCode && saved.amount !== null && await remindToPay(db, {
    ref: `pay:${saved.payCode}`, to: r.answers.email!, firstName: splitName(r.answers.full_name!).first,
    activity: saved.label, amount: saved.amount, payUrl: `https://www.tevabike.com${payPath(saved.payCode)}`,
  })
  return NextResponse.json({ ...saved, reminder })
}
