import { mailHeard } from '@/lib/bot/mail'
import { NextRequest, NextResponse } from 'next/server'
import { hearInStudio, type Turn } from '@/lib/bot/ai'
import { answerQuestion } from '@/lib/bot/answer'
import { EXAM } from '@/lib/bot/exam'
import { smartKey } from '@/lib/bot/smart'
import { sayInStudio, studioKey } from '@/lib/bot/studio'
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
const tooManyVoice = throttle(4, 24 * 60 * 60_000)
const tooManySmart = throttle(4, 24 * 60 * 60_000)
const tooManyExams = throttle(80, 24 * 60 * 60_000)

/** One question of the smart brain's test. It costs money, so it is not open on the live site. */
async function exam(n: number) {
  const e = EXAM[n]
  if (!e || process.env.VERCEL_ENV === 'production') return NextResponse.json({ error: 'not found' }, { status: 404 })
  if (tooManyExams('all')) return NextResponse.json({ error: 'enough for today' }, { status: 429 })
  const history: Turn[] = []
  let offer, last, usd = 0, first = 0
  const started = Date.now()
  for (const q of e.talk) {
    last = await answerQuestion(q, { ai: true, history, offer, spoken: e.spoken, doing: e.doing, before: e.before, visitor: 'exam', aiAllowed: () => true, onPart: () => { first ||= Date.now() - started } })
    offer = last.offer
    usd += last.usd ?? 0
    history.push({ who: 'user', text: q }, { who: 'bot', text: last.text })
  }
  const text = last?.text ?? ''
  return NextResponse.json({
    n, of: EXAM.length, smartIsOn: smartKey() !== null, about: e.about, talk: e.talk, good: e.good, by: last?.by, offer: last?.offer, start: last?.start, text,
    pass: (!e.must || e.must.test(text)) && !e.not?.test(text) && (!e.start || !!last?.start), usd, ms: Date.now() - started, first,
  }, { headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } })
}

/** Words in Nimrod's voice, as a phone would record them. */
async function spokenWav(said: string, key: string): Promise<ArrayBuffer | null> {
  const pcm = await sayInStudio(said, key, undefined, 'pcm_16000')
  if (!pcm) return null
  const quiet = Buffer.alloc(8_000), sound = Buffer.concat([quiet, pcm.subarray(0, pcm.length - (pcm.length % 2)), quiet])
  const head = Buffer.alloc(44)
  head.write('RIFF', 0); head.writeUInt32LE(36 + sound.length, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22)
  head.writeUInt32LE(16_000, 24); head.writeUInt32LE(32_000, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write('data', 36); head.writeUInt32LE(sound.length, 40)
  return new Uint8Array(Buffer.concat([head, sound])).buffer
}

/** What is said, as which answer, and what has to come out. */
const SAID: [hint: string, said: string, ok: (t: string) => boolean][] = [
  ['child_name', 'אמיר כהן', (t) => /^אמיר כהן/.test(t)],
  ['child_age', 'שתים עשרה', (t) => /12|שתי?ים[- ]עשרה/.test(t)],
  ['email', 'דנה נקודה לוי שטרודל ג\'ימייל נקודה קום', (t) => { const m = mailHeard(t); return !!m && 'mail' in m && m.mail === 'dana.levi@gmail.com' }],
]
/** Three fixed made-up answers, said by the bot's own voice and heard back: does the hearing work here? */
async function hears() {
  if (tooManyVoice('hears')) return NextResponse.json({ error: 'enough for today' }, { status: 429 })
  const key = studioKey()
  const out = await Promise.all(SAID.map(async ([hint, said, ok]) => {
    const wav = key && await spokenWav(said, key), began = Date.now()
    const a = wav ? await hearInStudio(wav, hint) : null
    return { said, heard: a?.text ?? null, ok: !!a && ok(a.text), ms: Date.now() - began }
  }))
  return NextResponse.json({ keyIsHere: key !== null, out }, { headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } })
}

export async function GET(req: NextRequest) {
  if (req.nextUrl.searchParams.has('hears')) return hears()
  const e = req.nextUrl.searchParams.get('exam')
  if (e !== null) return exam(Number(e))
  // One fixed question for the smart brain, through the same meter and limits as a visitor: does it answer here?
  if (req.nextUrl.searchParams.has('smart')) {
    if (tooManySmart('all')) return NextResponse.json({ error: 'enough for today' }, { status: 429 })
    const a = await answerQuestion('הבן שלי בן 12 רוכב שנה, ומפחד לקפוץ. איך עוזרים לו בלי ללחוץ?', { ai: true, history: [], visitor: 'self-check', aiAllowed: () => true })
    return NextResponse.json({ keyIsHere: smartKey() !== null, by: a.by, usd: a.usd, text: a.text }, { headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } })
  }
  // One fixed sentence in the chosen voice: does the key work here?
  if (req.nextUrl.searchParams.has('voice')) {
    if (tooManyVoice('all')) return NextResponse.json({ error: 'enough for today' }, { status: 429 })
    const key = studioKey(), started = Date.now()
    const sound = key ? await sayInStudio('היי, אני הבוט של טבע בייק.', key) : null
    return NextResponse.json({ keyIsHere: key !== null, spoke: sound !== null, bytes: sound?.length ?? 0, ms: Date.now() - started }, { headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } })
  }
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
