import { NextRequest, NextResponse } from 'next/server'
import type { Turn } from '@/lib/bot/ai'
import { answerQuestion } from '@/lib/bot/answer'
import { readActivities } from '@/lib/bot/activities'
import { readPublicInfo } from '@/lib/bot/public-info'
import { readResults } from '@/lib/bot/results'
import { clientIp, throttle } from '@/lib/throttle'

// ============================================================
// נתיב: app/api/bot/ask/route.ts
// שאלה חופשית לבוט של הלקוחות. לא מחובר למסד הנתונים ולא למסכי הצוות:
// scripts/check-bot-isolation.mjs עוצר את הבנייה אם מישהו יחבר אותו.
// The question is not saved and not logged.
// ============================================================

export const dynamic = 'force-dynamic'
export const maxDuration = 45

const tooMany = throttle(30, 10 * 60_000)
const tooManyAi = throttle(8, 10 * 60_000)
/** The free quota is 100 a day for this model; the rest stays for a retry. */
const dayIsFull = throttle(90, 24 * 60 * 60_000)

const OFFERS = ['register', 'tricks', 'results', 'cancel'] as const

/** This whole conversation, as the visitor's own phone keeps it. Nothing is kept here. */
function readHistory(raw: unknown): Turn[] {
  if (!Array.isArray(raw)) return []
  return raw.slice(-60).flatMap((t): Turn[] =>
    (t?.who === 'user' || t?.who === 'bot') && typeof t.text === 'string' ? [{ who: t.who, text: t.text.slice(0, 700) }] : [])
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null)
  const question = String(body?.question ?? '').replace(/\s+/g, ' ').trim().slice(0, 300)
  if (!question) return NextResponse.json({ error: 'חסרה שאלה' }, { status: 400 })
  const ip = clientIp(req)
  if (tooMany(ip)) return NextResponse.json({ text: 'שאלתם הרבה בזמן קצר! חכו כמה דקות ונמשיך.', by: 'unsure' }, { status: 429 })
  const history = readHistory(body?.history)
  // What the app is in the middle of, and what was talked about last time: ids and short subjects, no one's details.
  const doing = typeof body?.doing === 'string' ? body.doing.slice(0, 60) : undefined
  const before = Array.isArray(body?.before) ? body.before.filter((x: unknown) => typeof x === 'string').slice(0, 4).map((x: string) => x.slice(0, 60)) : undefined
  const offer = OFFERS.find((x) => x === body?.offer)

  // Free AI answers are for adults and parents only (the provider's terms).
  const options = { ai: body?.adult === true, history, offer, doing, before, visitor: ip, spoken: body?.spoken === true, aiAllowed: () => !tooManyAi(ip) && !dayIsFull('all') }
  const full = async (onPart?: (t: string) => void) => {
    const a = await answerQuestion(question, { ...options, onPart })
    delete a.usd
    return a.results ? { ...a, resultsData: await readResults(a.results) } : a
  }
  if (body?.parts !== true) return NextResponse.json(await full())
  // A spoken answer goes out sentence by sentence, a line for each, and the whole answer last.
  const text = new TextEncoder()
  return new Response(new ReadableStream({
    async start(c) {
      const line = (x: unknown) => { try { c.enqueue(text.encode(`${JSON.stringify(x)}\n`)) } catch { /* the visitor left */ } }
      try { line({ done: await full((part) => line({ part })) }) } catch (e) { console.error('[bot/ask] failed:', (e as Error).name) }
      try { c.close() } catch { /* already closed */ }
    },
  }), { headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' } })
}

/** Called when someone opens the microphone: wakes the server and reads the public pages, so the first answer does not wait for them. */
export async function GET() {
  await Promise.allSettled([readPublicInfo(), readActivities()])
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } })
}
