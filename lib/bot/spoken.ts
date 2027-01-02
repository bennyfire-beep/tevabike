// Answers that were said aloud. Speech comes back as words ("בן תשע", "אפס
// חמישים ושתיים"), with full stops, and sometimes as text that nobody said.
// Pure code, runs on the visitor's phone.
import type { Step, StepId } from '@/lib/register-bot'

const UNITS: Record<string, number> = {
  אפס: 0, אחת: 1, אחד: 1, שתיים: 2, שניים: 2, שתים: 2, שלוש: 3, שלושה: 3, ארבע: 4, ארבעה: 4, חמש: 5, חמישה: 5,
  שש: 6, שישה: 6, שבע: 7, שבעה: 7, שמונה: 8, תשע: 9, תשעה: 9, עשר: 10, עשרה: 10,
}
const TENS: Record<string, number> = { עשרים: 20, שלושים: 30, ארבעים: 40, חמישים: 50, שישים: 60, שבעים: 70, שמונים: 80, תשעים: 90 }

/** Number words to digits: "בן שתים עשרה" → "בן 12", "אפס חמישים ושתיים" → "0 52". Other words stay. */
export function numbers(raw: string): string {
  const out: string[] = []
  // "חמש-עשרה", "חמשעשרה" and the ways speech recognition misspells the "teen".
  const w = raw
    .replace(/(^|\s)(?:חמשה|המישה|המש|חמיש)(?=\s?[-־–]?\s?(?:עשרה|עשר)(?![א-ת]))/g, '$1חמש')
    .replace(/(^|\s)ששה(?=\s?[-־–]?\s?(?:עשרה|עשר)(?![א-ת]))/g, '$1שש')
    .replace(/(^|\s)(?:שנים|שניים)(?=\s?[-־–]?\s?(?:עשרה|עשר)(?![א-ת]))/g, '$1שתים')
    .replace(/([א-ת])[-־–]ו?(?=(?:עשרה|עשר)(?![א-ת]))/g, '$1 ')
    .replace(/(^|\s)(אחת|שתים|שתיים|שנים|שלוש|שלושה|ארבע|ארבעה|חמש|חמישה|שש|שישה|שבע|שבעה|שמונה|תשע|תשעה)\s?(?:עשרה|אסרה|עסרה|אשרה|אסרא|עשרא|אסרה)(?![א-ת])/g, '$1$2 עשרה')
    .split(/\s+/).filter(Boolean)
  const bare = (x = '') => x.replace(/[.,!?;:־-]+$/, '')
  const unit = (x?: string) => { const k = bare(x); return k in UNITS ? UNITS[k] : null }
  for (let i = 0; i < w.length; i++) {
    const k = bare(w[i])
    let n: number | null = null
    let hundreds = 0
    let j = i
    if (k === 'מאה') { hundreds = 100; j = i + 1 }
    else if (k === 'מאתיים') { hundreds = 200; j = i + 1 }
    else if (unit(k) !== null && bare(w[i + 1]) === 'מאות') { hundreds = unit(k)! * 100; j = i + 2 }
    if (hundreds && /[,.;:]$/.test(w[j - 1])) { out.push(String(hundreds)); i = j - 1; continue }
    const at = (x?: string) => (hundreds && x ? bare(x).replace(/^ו(?=.{2})/, '') : bare(x))
    const first = at(w[j])
    if (first in TENS) {
      n = TENS[first]; j++
      const u = /^ו/.test(w[j] ?? '') ? unit((w[j] ?? '').slice(1)) : null
      if (u !== null && u > 0 && u < 10) { n += u; j++ }
    } else if (first in UNITS) {
      n = UNITS[first]; j++
      if (n > 0 && n < 10 && /^(עשרה|עשר)$/.test(bare(w[j]))) { n += 10; j++ }
    }
    if (n === null && !hundreds) { out.push(w[i]); continue }
    out.push(String(hundreds + (n ?? 0)))
    i = j - 1
  }
  return out.join(' ')
}

/** "ארבעים שמונה" for forty-eight: in an age the "and" is often lost. */
const lostAnd = (v: string) => v.replace(/(^|\s)(עשרים|שלושים|ארבעים|חמישים|שישים|שבעים)\s+(?=(?:אחת|אחד|שתיים|שניים|שלוש|ארבע|חמש|שש|שבע|שמונה|תשע)(?![א-ת]|\s+עשר))/g, '$1$2 ו')
/** "something-teen" whose first word was not caught. Read as ten it would be a wrong age, so it is asked again. */
const lostTeen = (v: string) => {
  const m = /([א-ת]+)[\s-]+(?:עשרה|עשר)(?![א-ת])/.exec(numbers(v))
  return !!m && !/^(בן|בת|גיל|בגיל|כמעט|הוא|היא|אני|עוד|מעט|רק|כבר|אמרתי|זה|אה|אז|לא|כן)$/.test(m[1])
}

const named = (s: Step) => s.id === 'full_name' || s.id === 'child_name'

/** Only ages: "הבן שלי בן תשע, פעם אחת בשבוע" → "הבן שלי בן 9, פעם אחת בשבוע". */
const ages = (v: string) => v.replace(/((?:^|[\s,])(?:בן|בת|גיל|בגיל)\s+)([^\s,.]+(?:\s+(?:עשרה|עשר))?)/g, (_, a: string, b: string) => a + numbers(b))

/** Steps that are typed or tapped: health never goes through speech recognition, and terms are agreed to by hand. */
const BY_HAND: StepId[] = ['notes', 'terms']
export const canSay = (step: Step | null) => !step || !BY_HAND.includes(step.id)

/** How long a silence means "I finished". Short answers are answered fast; between the parts of a phone number people pause. */
export function pauseAfter(step: Step | null): number {
  if (!step) return 0.9
  if (step.id === 'phone' || step.id === 'email') return 1.5
  if (step.id === 'child_age') return 0.9 // "חמש... עשרה"
  if (step.id === 'full_name' || step.id === 'child_name') return 1
  return step.id === 'city' ? 0.85 : 0.7
}

/** What speech recognition tends to write when nobody spoke. */
const NOBODY = /^(תודה( רבה)?( על הצפייה| לכם| שצפיתם)?|כתוביות.*|תורגם.*|.*(הירשמו לערוץ|קהילת אופנסאבטייטלס).*|you|thank you|bye|[^\p{L}\p{N}]*)[.!\s]*$/iu
/** Said nothing that answers this question. "תודה" is fine in a chat, not as a name. */
export const nobodySpoke = (text: string, step: Step | null) => (step ? NOBODY.test(text.trim()) : !/[\p{L}\p{N}]/u.test(text) || /^(כתוביות|תורגם)|על הצפייה/.test(text.trim()))

/** "15, 15", "אמרתי 15!": an age said twice is one age. Two different ones stay as they are and are asked again. */
const oneAge = (v: string) => { const all = [...new Set(v.match(/\d+/g) ?? [])]; return all.length === 1 && /\d\D+\d/.test(v) ? all[0] : v }

/** A spoken answer, as it would have been typed. */
export function said(raw: string, step: Step | null): string {
  const v = raw.replace(/\s+/g, ' ').trim()
  if (!step) return ages(v)
  if (step.id === 'phone') {
    const d = numbers(v).replace(/\D/g, '')
    return d || v
  }
  const t = step.id === 'child_age' ? (lostTeen(v) ? v.replace(/\d+/g, '') : oneAge(numbers(lostAnd(v)))) : named(step) && /(^|\s)בת שבע [א-ת'׳-]{2,}[.!]?$/.test(v) ? v : ages(v)
  if (step.id === 'optin' || step.id === 'confirm') {
    if (/^(לא|ממש לא|עדיף שלא|אין צורך|לא צריך)([ ,.!]|$)/.test(t)) return 'לא'
    if (/^(כן|בטח|ברור|יאללה|סבבה|בסדר|אוקיי|מאשר|מאשרת|מסכים|מסכימה|נכון|מעולה|הכל|הכול)([ ,.!]|$)/.test(t)) return step.id === 'confirm' ? 'yes' : 'כן'
  }
  return t.replace(/[.!,]+$/, '')
}

/** The bot's question as it is read aloud: short, with the choices in words. */
export function aloud(text: string, step: Step | null): string {
  if (!step) return text
  if (step.id === 'confirm') return 'עברו רגע על הפרטים שכתבתי. הכול נכון? אפשר להגיד כן, או לומר מה לתקן.'
  if (step.id === 'terms') return 'כדי להירשם צריך לאשר את התקנון. קראו ולחצו על הכפתור.'
  if (step.id === 'notes') return 'יש רגישויות או משהו בריאותי שחשוב שנדע? את זה כותבים בכתב, כדי שיישאר פרטי. אם אין, לחצו אין.'
  if (step.id === 'email') return 'מה כתובת המייל? אפשר להגיד אותה לאט, או לכתוב כאן.'
  if (step.id === 'phone') return `${text} אפשר להגיד, או להקיש כאן.`
  const o = step.options?.map((x) => x.label.replace(/ · /g, ', ').replace(/\//g, ' או ')) ?? []
  return o.length > 1 && step.id !== 'type' && step.id !== 'optin' ? `${text} ${o.slice(0, -1).join(', ')} או ${o[o.length - 1]}?` : text
}

const dashed = (d: string) => (d.length > 3 ? `${d.slice(0, 3)}-${d.slice(3)}` : d)
const MOBILE = /^05\d{8}$/
/**
 * A phone number said aloud, whole or in parts. `have` is what was already
 * heard of it. The number is complete, or there is something to say and to go on from.
 */
export function phoneHeard(raw: string, have: string, times: number): { number: string } | { have: string; say: string } {
  let d = numbers(raw).replace(/\D/g, '').replace(/^(00)?972/, '0')
  if (/^5\d{8}$/.test(d)) d = `0${d}`
  if (/^0[2-9]\d{7,8}$/.test(d) && !/^05\d{7}$/.test(d)) return { number: d }
  // Said again from the beginning: the last whole number counts.
  const again = /05\d{8}$/.exec(d)?.[0]
  if (again) return { number: again }
  if (have && d && !/^05/.test(d) && MOBILE.test(have + d)) return { number: have + d }
  const type = 'הכי בטוח להקיש אותו כאן למטה.'
  if (times >= 2) return { have: (/^05\d/.test(d) ? d : /^05\d/.test(have) ? have : '').slice(0, 3), say: `אני לא קולט את המספר טוב. ${type}` }
  if (have && d && !/^05/.test(d) && have.length + d.length < 10) { const now = have + d; return { have: now, say: `יש לי ${dashed(now)}. מה ההמשך?` } }
  if (/^0(5\d{0,5})?$/.test(d)) return { have: d, say: `יש לי ${dashed(d)}. מה ההמשך?` }
  // Nearly all of it, and no telling which digit was lost.
  if (/^05\d/.test(d)) return { have: d.slice(0, 3), say: `שמעתי ${dashed(d)}, וזה ${d.length < 10 ? 'חסר' : 'ארוך מדי'}. אמרו רק את שבע הספרות שאחרי ${d.slice(0, 3)}, או הקישו כאן למטה.` }
  return { have, say: have ? `לא קלטתי. אמרו את הספרות שאחרי ${dashed(have)}, או הקישו כאן למטה.` : 'לא קלטתי ספרות. אמרו את המספר לאט, או הקישו אותו כאן למטה.' }
}
export const showPhone = dashed

const bag = (s: string) => s.replace(/[\u0591-\u05C7"'׳״]/g, '').split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1)
/** Is this the bot's own sentence coming back through the microphone? Three words at least, nearly all of them the bot's, in its order. */
export function sameWords(heard: string, bot: string): boolean {
  const h = bag(heard), b = bag(bot)
  if (h.length < 3) return false
  let at = 0, same = 0
  for (const w of h) { const i = b.indexOf(w, at); if (i >= 0) { same++; at = i + 1 } }
  return same / h.length >= 0.8
}
