import { NextRequest, NextResponse } from 'next/server'
import type { Turn } from '@/lib/bot/ai'
import { answerQuestion } from '@/lib/bot/answer'
import { throttle } from '@/lib/throttle'

// ============================================================
// נתיב: app/api/bot/check/route.ts
// בדיקה עצמית של התשובות החופשיות באתר החי: שיחות קבועות מראש, שום טקסט
// מבחוץ. כך אפשר לדעת שהבינה המלאכותית מחוברת ועונה, בלי להעמיד פני לקוח.
// ============================================================

export const dynamic = 'force-dynamic'
export const maxDuration = 30

const TALKS: string[][] = [
  ['בוקר טוב', 'מה נשמע?', 'אני רוצה להירשם'],
  ['היי, הבת שלי בת 9 ומפחדת מירידות, מה כדאי לה?', 'ומה עם הבן שלי, הוא בן 14 וכבר קופץ'],
  ['כמה עולה חוג במשגב?', 'ומה בביריה?', 'כן'],
  ['איזה אופניים כדאי לקנות לילד בן 8?', 'היה לי יום ארוך בעבודה', 'מה ההבדל בין דאונהיל לאנדורו?'],
  ['מה כולל הטיול לדרום?', 'ומה המחיר לחדר זוגי?'],
]
const tooMany = throttle(20, 24 * 60 * 60_000)

export async function GET(req: NextRequest) {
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
