// What the customer bot knows about Teva Bike: the text the site already
// publishes for everyone at /llms.txt (classes, prices, open activities,
// links). It is read over the web, the way any visitor reads it, so the bot
// needs no database access and cannot know more than a visitor.
import { publicOnly } from '@/lib/not-public'
import { SITE_URL } from '@/lib/site-public-url'

const REFRESH_SECONDS = 10 * 60
/** The free AI quota is counted in tokens a minute, so an answer gets a few paragraphs and not the whole site. */
const MAX_CHARS = 3600

const STOP = new Set(['מה', 'יש', 'לכם', 'אני', 'של', 'על', 'עם', 'זה', 'כמה', 'איך', 'מתי', 'איפה', 'האם', 'רוצה', 'אפשר', 'לי', 'לא', 'כן', 'או', 'גם', 'את', 'אתם', 'עולה', 'טבע', 'בייק'])

export async function readPublicInfo(): Promise<string> {
  try {
    const res = await fetch(`${SITE_URL}/llms.txt`, { next: { revalidate: REFRESH_SECONDS }, signal: AbortSignal.timeout(6000) })
    return res.ok ? publicOnly(await res.text()) : ''
  } catch (e) {
    console.error('[bot/public-info] site read failed:', (e as Error).message)
    return ''
  }
}

/** The paragraphs that fit the question. The weekly classes always come along: most questions are about them. */
export function pickInfo(info: string, question: string): string {
  const words = question.toLowerCase().replace(/["'׳״`]/g, '').split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 2 && !STOP.has(w))
    .flatMap((w) => (w.length > 4 && 'והבלמשכ'.includes(w[0]) ? [w, w.slice(1)] : [w]))
  const blocks = info.split(/\n(?=## )|\n\n+/).map((b) => b.trim()).filter((b) => b && !b.startsWith('## הרשמה דרך עוזר'))
  const ranked = blocks
    .map((b, i) => ({ b, i, s: (b.startsWith('## חוגים') ? 1 : 0) + words.filter((w) => b.toLowerCase().includes(w)).length * 2 }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
  let out = ''
  for (const { b } of ranked) if (out.length + b.length < MAX_CHARS) out += `${b}\n\n`
  return out.trim()
}

/** Days and prices of the weekly classes, word for word from the site. No AI, so no mistakes in a price. */
export function classLines(info: string, question: string): string[] {
  const block = info.split(/\n(?=## )/).find((b) => b.startsWith('## חוגים')) ?? ''
  let lines = block.split('\n').filter((l) => l.startsWith('- ')).map((l) => l.slice(2).replace(/₪(\d[\d,]*)/g, '$1 ₪'))
  const branch = ['משגב', 'גילון', 'צורית', 'ביריה', 'פרוד', 'אמירים', 'מטה אשר'].filter((b) => question.includes(b))
  if (branch.length) lines = lines.filter((l) => branch.some((b) => l.includes(b)))
  const adults = /מבוגר|נשים|גברים|בשבילי|חשמלי/.test(question), kids = /ילד|נוער|נער|(^|\s)ה?(בן|בת|בני) /.test(question)
  if (adults !== kids) {
    const some = lines.filter((l) => (adults ? l.includes('מבוגרים') : !l.includes('מבוגרים')))
    if (some.length) lines = some
  }
  return lines
}

/** The site's own lines that hold the question's words, for when the AI is not there to phrase an answer. */
export function quoteLines(info: string, question: string): string[] {
  const topics = ['מורזין', 'דרום', 'יהל', 'סשן', 'open session', 'sleep', 'סליפ', 'קורס', 'מחנה', 'הקפצות', 'סדנ', 'השכר', 'חנות'].filter((t) => question.toLowerCase().includes(t))
  if (!topics.length) return []
  return info.split('\n').map((l) => l.replace(/^[-#\s]+/, '').trim())
    .filter((l) => l.length > 20 && l.length < 260 && !l.startsWith('[') && topics.some((t) => l.toLowerCase().includes(t))).slice(0, 3)
}
