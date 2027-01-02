import { mailHeard } from '@/lib/bot/mail'
import { NextRequest, NextResponse } from 'next/server'
import { hearInStudio, transcribe, type Turn } from '@/lib/bot/ai'
import { answerQuestion } from '@/lib/bot/answer'
import { CLIP } from '@/lib/bot/sound-clip'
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

/** Names and ages said by Nimrod, clean or as a phone hears them outdoors, and what each hearing wrote. Previews only. */
const EAR: [hint: string, said: string, want: RegExp][] = [
  ['child_name', 'אמיר', /^אמיר/], ['child_name', 'אמיר כהן', /^אמיר כהן/], ['child_name', 'נועה לוי', /^נועה לוי/], ['child_name', 'איתמר ברק', /^איתמר ברק/], ['child_name', 'ליבי אזולאי', /^ליבי אזולאי/],
  ['child_name', 'עומרי', /^עומרי|^עמרי/], ['child_name', 'טליה', /^טליה/], ['child_name', 'קוראים לו יואב', /יואב/], ['child_name', 'הראל שגב', /^הראל שגב/], ['child_name', 'מיה', /^מיה|^מייה/],
  ['child_age', 'שבע', /^\D*(7|שבע)\D*$/], ['child_age', 'תשע', /^\D*(9|תשע)\D*$/], ['child_age', 'בן אחת עשרה', /11|אחת[- ]עשרה/], ['child_age', 'שתים עשרה', /12|שתי?ים[- ]עשרה/], ['child_age', 'בת שמונה וחצי', /8|שמונה/],
  ['child_age', 'שש עשרה', /16|שש[- ]עשרה/], ['child_age', 'הוא בן עשר', /10|עשר/], ['child_age', 'שלוש עשרה', /13|שלוש[- ]עשרה/], ['child_age', 'ארבע עשרה', /14|ארבע[- ]עשרה/], ['child_age', 'שש', /^\D*(6|שש)\D*$/],
]
const SET = 5
/** Words in Nimrod's voice, as a phone would record them. */
async function spokenWav(said: string, key: string, rough: boolean): Promise<ArrayBuffer | null> {
  const pcm = await sayInStudio(said, key, undefined, 'pcm_16000')
  if (!pcm) return null
  const quiet = Buffer.alloc(8_000), sound = Buffer.concat([quiet, pcm.subarray(0, pcm.length - (pcm.length % 2)), quiet])
  // Far from the phone, with wind: a quarter of the volume, noise, and no high tones.
  if (rough) for (let i = 0, low = 0; i + 1 < sound.length; i += 2) { low += 0.45 * (sound.readInt16LE(i) * 0.25 + (Math.random() - 0.5) * 900 - low); sound.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(low))), i) }
  const head = Buffer.alloc(44)
  head.write('RIFF', 0); head.writeUInt32LE(36 + sound.length, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22)
  head.writeUInt32LE(16_000, 24); head.writeUInt32LE(32_000, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write('data', 36); head.writeUInt32LE(sound.length, 40)
  return new Uint8Array(Buffer.concat([head, sound])).buffer
}

async function ear(n: number, rough: boolean, free: boolean) {
  const key = studioKey()
  if (process.env.VERCEL_ENV === 'production' || !key) return NextResponse.json({ error: 'not found' }, { status: 404 })
  if (tooManyExams('all')) return NextResponse.json({ error: 'enough for today' }, { status: 429 })
  const out = await Promise.all(EAR.slice(n * SET, (n + 1) * SET).map(async ([hint, said, want]) => {
    const wav = await spokenWav(said, key, rough)
    if (!wav) return { said, error: 'no sound' }
    const t0 = Date.now()
    const a = await hearInStudio(wav, hint), ms = Date.now() - t0
    const b = free ? await transcribe(wav, hint, 'free') : null
    const ok = (t?: string) => (t === undefined ? null : want.test(t.replace(/["'׳״.]/g, '').trim()))
    return { said, studio: a?.text ?? null, sure: a?.sure, studioOk: ok(a?.text), ms, free: b ? (b.ok ? b.text : b.reason) : undefined, freeOk: b?.ok ? ok(b.text) : undefined }
  }))
  return NextResponse.json({ n, of: EAR.length / SET, rough, out }, { headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } })
}

/** Made-up addresses, said the way people here say them. */
const MAILS: [said: string, want: string][] = [
  ['דנה נקודה לוי שטרודל ג\'ימייל נקודה קום', 'dana.levi@gmail.com'], ['rider twenty seven שטרודל gmail נקודה com', 'rider27@gmail.com'], ['yossi קו תחתון cohen שטרודל וואלה נקודה קו נקודה איי אל', 'yossi_cohen@walla.co.il'], ['B, I, K, E, R, שטרודל ג\'ימייל נקודה קום', 'biker@gmail.com'],
  ['המייל שלי הוא mountain goat שטרודל gmail נקודה com', 'mountaingoat@gmail.com'], ['אמיר שמונים וחמש שטרודל הוטמייל נקודה קום', 'amir85@hotmail.com'], ['info שטרודל green hills נקודה קו נקודה איי אל', 'info@greenhills.co.il'], ['D, A, N, N, Y, sky, שטרודל gmail נקודה com', 'dannysky@gmail.com'],
  ['noa מקף barak שטרודל outlook נקודה com', 'noa-barak@outlook.com'], ['happy trails at gmail dot com', 'happytrails@gmail.com'], ['מאיה כהן כרוכית ג\'ימייל', 'mayacohen@gmail.com'], ['sunny, hill, שטרודל gmail נקודה com', 'sunnyhill@gmail.com'],
  ['S, H, I, R, שתיים אפס אפס תשע שטרודל ג\'ימייל נקודה קום', 'shir2009@gmail.com'], ['tom נקודה rider שטרודל yahoo נקודה com', 'tom.rider@yahoo.com'], ['עומר נקודה גולן שטרודל ג\'ימייל נקודה קום', 'omer.golan@gmail.com'], ['office שטרודל blue river נקודה com', 'office@blueriver.com'],
]
/** Those addresses in Nimrod's voice, what the hearing wrote and what the bot made of it. Previews only. */
async function mails(n: number, rough: boolean) {
  const key = studioKey()
  if (process.env.VERCEL_ENV === 'production' || !key) return NextResponse.json({ error: 'not found' }, { status: 404 })
  if (tooManyExams('all')) return NextResponse.json({ error: 'enough for today' }, { status: 429 })
  const out = await Promise.all(MAILS.slice(n * 4, n * 4 + 4).map(async ([said, want]) => {
    const wav = await spokenWav(said, key, rough)
    const a = wav && await hearInStudio(wav, 'email')
    const m = a && mailHeard(a.text)
    return { want, heard: a?.text ?? null, got: m && 'mail' in m ? m.mail : m?.say ?? null, ok: !!m && 'mail' in m && m.mail === want }
  }))
  return NextResponse.json({ n, rough, out }, { headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } })
}

/** How long turning speech into words takes, with a made-up sound of so many seconds. Previews only. */
async function pace(seconds: number) {
  if (process.env.VERCEL_ENV === 'production') return NextResponse.json({ error: 'not found' }, { status: 404 })
  if (tooManyExams('all')) return NextResponse.json({ error: 'enough for today' }, { status: 429 })
  const n = Math.round(seconds * 16_000), b = Buffer.alloc(44 + n * 2)
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22)
  b.writeUInt32LE(16_000, 24); b.writeUInt32LE(32_000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40)
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(6000 * Math.sin(i * 0.06) * Math.max(0, Math.sin(i / 2500))), 44 + i * 2)
  const started = Date.now()
  const t = await transcribe(new Uint8Array(b).buffer)
  return NextResponse.json({ ok: t.ok, why: t.ok ? undefined : t.reason, seconds, ms: Date.now() - started }, { headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } })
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
  const preview = process.env.VERCEL_ENV !== 'production'
  if (req.nextUrl.searchParams.has('clip')) return preview ? new Response(new Uint8Array(Buffer.from(CLIP, 'base64')), { headers: { 'Content-Type': 'audio/mpeg' } }) : NextResponse.json({ error: 'not found' }, { status: 404 })
  // Three digits from the sound test: which way, is the microphone alive after it, does the phone know the setting.
  const heard = req.nextUrl.searchParams.get('sound')
  if (heard) { if (preview && /^[0-3][01][01]$/.test(heard)) console.log('[bot/sound]', heard); return new Response(null, { status: 204 }) }
  const hear = req.nextUrl.searchParams.get('hear')
  if (hear !== null) return pace(Math.min(10, Math.max(1, Number(hear) || 2)))
  const names = req.nextUrl.searchParams.get('ear')
  if (names !== null) return ear(Math.min(3, Math.max(0, Number(names) || 0)), req.nextUrl.searchParams.has('rough'), req.nextUrl.searchParams.has('free'))
  const post = req.nextUrl.searchParams.get('mail')
  if (post !== null) return mails(Math.min(3, Math.max(0, Number(post) || 0)), req.nextUrl.searchParams.has('rough'))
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
