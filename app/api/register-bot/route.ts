import { NextRequest, NextResponse } from 'next/server'
import { adminDb } from '@/lib/admin-api'
import { HELP_CONTACT, replay } from '@/lib/register-bot'
import { registerFromAnswers } from '@/lib/register-bot-server'

// ============================================================
// נתיב: app/api/register-bot/route.ts
// סוף השיחה עם בוט ההרשמה. הדפדפן שולח תשובות בלבד, והן נבדקות כאן שוב.
// ============================================================

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

export async function POST(req: NextRequest) {
  const db = adminDb()
  if (!db) {
    console.error('[register-bot] Supabase keys are not set')
    return fail(`ההרשמה לא זמינה כרגע. אפשר להירשם אצל ${HELP_CONTACT}`, 503)
  }
  const body = await req.json().catch(() => null)
  const id = String(body?.id ?? '').toLowerCase()
  const r = body?.answers && typeof body.answers === 'object' ? replay(body.answers) : null
  if (!UUID.test(id) || !r?.ok) return fail('חסרים פרטים בהרשמה. התחילו שיחה חדשה.', 400)

  const saved = await registerFromAnswers(db, id, r.answers, { source: 'bot', utm: body })
  return saved.ok ? NextResponse.json(saved) : fail(saved.error, saved.status)
}
