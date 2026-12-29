import { NextRequest, NextResponse } from 'next/server'
import { answerQuestion } from '@/lib/bot/answer'
import { readResults } from '@/lib/bot/results'
import { clientIp, throttle } from '@/lib/throttle'

// ============================================================
// נתיב: app/api/bot/ask/route.ts
// שאלה חופשית לבוט של הלקוחות. לא מחובר למסד הנתונים ולא למסכי הצוות:
// scripts/check-bot-isolation.mjs עוצר את הבנייה אם מישהו יחבר אותו.
// The question is not saved and not logged.
// ============================================================

export const dynamic = 'force-dynamic'
export const maxDuration = 30

const tooMany = throttle(30, 10 * 60_000)
const tooManyAi = throttle(8, 10 * 60_000)
/** The free quota is 100 a day for this model; the rest stays for a retry. */
const dayIsFull = throttle(90, 24 * 60 * 60_000)

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null)
  const question = String(body?.question ?? '').replace(/\s+/g, ' ').trim().slice(0, 300)
  if (!question) return NextResponse.json({ error: 'חסרה שאלה' }, { status: 400 })
  const ip = clientIp(req)
  if (tooMany(ip)) return NextResponse.json({ text: 'שאלתם הרבה בזמן קצר 🙂 חכו כמה דקות ונמשיך.', by: 'unsure' }, { status: 429 })
  const before = Array.isArray(body?.before) ? body.before.filter((x: unknown): x is string => typeof x === 'string').map((x: string) => x.slice(0, 200)) : []

  // Free AI answers are for adults and parents only (the provider's terms).
  const a = await answerQuestion(question, { ai: body?.adult === true, before, aiAllowed: () => !tooManyAi(ip) && !dayIsFull('all') })
  return NextResponse.json(a.results ? { ...a, resultsData: await readResults(a.results) } : a)
}
