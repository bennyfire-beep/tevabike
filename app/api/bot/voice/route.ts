import { NextRequest, NextResponse } from 'next/server'
import { transcribe } from '@/lib/bot/ai'
import { clientIp, throttle } from '@/lib/throttle'

// ============================================================
// נתיב: app/api/bot/voice/route.ts
// הופך הקלטה קצרה לטקסט. ההקלטה לא נשמרת ולא נרשמת אצלנו.
// ============================================================

export const dynamic = 'force-dynamic'
export const maxDuration = 30

/** 16 seconds of 16 kHz mono 16 bit sound. */
const MAX_BYTES = 44 + 16 * 32_000
const tooMany = throttle(30, 10 * 60_000) // a whole registration is about ten answers
const dayIsFull = throttle(90, 24 * 60 * 60_000)
const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

export async function POST(req: NextRequest) {
  // Voice goes to the AI provider, so it is for adults and parents only.
  if (req.headers.get('x-bot-adult') !== '1') return fail('הדיבור פתוח להורים ולרוכבים מבוגרים.', 403)
  if (Number(req.headers.get('content-length') ?? 0) > MAX_BYTES) return fail('ההקלטה ארוכה מדי.', 413)
  if (tooMany(clientIp(req)) || dayIsFull('all')) return fail('דיברנו הרבה בזמן קצר. אפשר להמשיך בהקלדה.', 429)
  const wav = await req.arrayBuffer()
  const tag = (at: number) => String.fromCharCode(...new Uint8Array(wav.slice(at, at + 4)))
  if (wav.byteLength < 8_000 || wav.byteLength > MAX_BYTES || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') return fail('לא שמעתי. נסו שוב.', 400)
  // Only numbers, only on a preview: how often the phone opened the microphone and how long the answer was.
  const sound = req.headers.get('x-bot-sound') ?? ''
  if (process.env.VERCEL_ENV === 'preview' && /^[a-z]{1,6}=\d{1,6}(,[a-z]{1,6}=\d{1,6}){0,7}$/.test(sound)) console.log('[bot/voice]', sound)
  const began = Date.now()
  const t = await transcribe(wav, req.headers.get('x-bot-hint') ?? undefined)
  if (process.env.VERCEL_ENV === 'preview') console.log('[bot/voice] words took', Date.now() - began)
  if (!t.ok) return fail(t.reason === 'busy' ? 'יש עומס על הדיבור. אפשר להמשיך בהקלדה.' : 'הדיבור לא זמין כרגע. אפשר להמשיך בהקלדה.', 503)
  return t.text ? NextResponse.json({ text: t.text, ...(t.sure === false ? { sure: false } : {}) }) : fail('לא שמעתי. נסו שוב.', 422)
}

/** Called when someone opens the microphone, so the server is awake when the first words arrive. */
export async function GET() {
  if (process.env.VERCEL_ENV === 'preview' && !process.env.GROQ_API_KEY) await fetch('https://www.tevabike.com/api/bot/voice', { signal: AbortSignal.timeout(4000) }).catch(() => null)
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } })
}
