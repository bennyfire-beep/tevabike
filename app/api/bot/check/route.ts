import { NextRequest, NextResponse } from 'next/server'
import { transcribe, type Turn } from '@/lib/bot/ai'
import { answerQuestion } from '@/lib/bot/answer'
import { EXAM } from '@/lib/bot/exam'
import { smartKey } from '@/lib/bot/smart'
import { throttle } from '@/lib/throttle'

// ============================================================
// נתיב: app/api/bot/check/route.ts
// בדיקה עצמית של התשובות החופשיות באתר החי: שיחות קבועות מראש, שום טקסט
// מבחוץ. כך אפשר לדעת שהבינה המלאכותית מחוברת ועונה, בלי להעמיד פני לקוח.
// ============================================================

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const TALKS: string[][] = [
  ['בוקר טוב', 'מה נשמע?', 'אני רוצה להירשם'],
  ['היי, הבת שלי בת 9 ומפחדת מירידות, מה כדאי לה?', 'ומה עם הבן שלי, הוא בן 14 וכבר קופץ'],
  ['כמה עולה חוג במשגב?', 'ומה בביריה?', 'כן'],
  ['איזה אופניים כדאי לקנות לילד בן 8?', 'היה לי יום ארוך בעבודה', 'מה ההבדל בין דאונהיל לאנדורו?'],
  ['מה כולל הטיול לדרום?', 'ומה המחיר לחדר זוגי?'],
]
const tooMany = throttle(20, 24 * 60 * 60_000)
const tooManyExams = throttle(80, 24 * 60 * 60_000)

/** One question of the smart brain's test. It costs money, so it is not open on the live site. */
async function exam(n: number) {
  const e = EXAM[n]
  if (!e || process.env.VERCEL_ENV === 'production') return NextResponse.json({ error: 'not found' }, { status: 404 })
  if (tooManyExams('all')) return NextResponse.json({ error: 'enough for today' }, { status: 429 })
  const history: Turn[] = []
  let offer, last, usd = 0
  const started = Date.now()
  for (const q of e.talk) {
    last = await answerQuestion(q, { ai: true, history, offer, visitor: 'exam', aiAllowed: () => true })
    offer = last.offer
    usd += last.usd ?? 0
    history.push({ who: 'user', text: q }, { who: 'bot', text: last.text })
  }
  const text = last?.text ?? ''
  return NextResponse.json({
    n, of: EXAM.length, smartIsOn: smartKey() !== null, about: e.about, talk: e.talk, good: e.good, by: last?.by, offer: last?.offer, text,
    pass: (!e.must || e.must.test(text)) && !e.not?.test(text), usd, ms: Date.now() - started,
  }, { headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } })
}

/** Does the bot understand speech? For a test clip, on previews only. */
export async function POST(req: NextRequest) {
  if (process.env.VERCEL_ENV === 'production') return NextResponse.json({ error: 'not found' }, { status: 404 })
  if (Number(req.headers.get('content-length') ?? 0) > 520_000 || tooManyExams('all')) return NextResponse.json({ error: 'too much' }, { status: 429 })
  const started = Date.now()
  const t = await transcribe(await req.arrayBuffer())
  return NextResponse.json({ ...t, ms: Date.now() - started }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function GET(req: NextRequest) {
  if (process.env.VERCEL_ENV !== 'production' && req.nextUrl.searchParams.get('hear')) {
    const { CLIP } = await import('@/lib/bot/clip')
    const b = Buffer.from(CLIP, 'base64'), t0 = Date.now()
    const t = await transcribe(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer)
    return NextResponse.json({ ...t, ms: Date.now() - t0 })
  }
  const e = req.nextUrl.searchParams.get('exam')
  if (e !== null) return exam(Number(e))
  const talk = TALKS[Number(req.nextUrl.searchParams.get('n') ?? 0)]
  if (!talk) return NextResponse.json({ error: 'not found' }, { status: 404 })
  if (tooMany('all')) return NextResponse.json({ error: 'enough for today' }, { status: 429 })
  const history: Turn[] = []
  const out = []
  let offer
  for (const q of talk) {
    const a = await answerQuestion(q, { ai: true, history: history.slice(-6), offer, aiAllowed: () => true })
    offer = a.offer
    history.push({ who: 'user', text: q }, { who: 'bot', text: a.text })
    out.push({ q, by: a.by, go: a.go, text: a.text })
  }
  return NextResponse.json(out, { headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } })
}
