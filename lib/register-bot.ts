// The registration bot's conversation: which question comes next, how an answer
// is read, and what the registration costs. Pure code with no network and no
// AI, so a price or a day can never be invented. Used by the chat window
// (components/RegisterBot.tsx) and re-run on the server over the same answers
// (app/api/register-bot), which never trusts a price from the browser.
//
// Channel-agnostic on purpose: every choice can be picked by button, by its
// number or by typing it, so the WhatsApp bot can run the same steps.

import {
  ADULT_BRANCHES, ADULT_PRICE, BIRIYA_BRANCH, BRANCHES, GILON_BRANCH, GILON_DAY_INDEX, GILON_INSTRUCTOR, GILON_PRICE,
  MATNAS_URL, MISGAV_ADULT_SESSIONS, PAROD_BRANCH, PAROD_DAY_INDEX, PAROD_PRICE, TRACKS, trackDays,
} from '@/lib/club-catalog'
import { HAIFA_BRANCH, HAIFA_DAY_INDEX, HAIFA_OPENING, HAIFA_PRICE } from '@/lib/haifa'
import { MAX_EMAIL, MAX_FIRST_NAME, MAX_LAST_NAME } from '@/lib/payment-links'
import { WHATSAPP_OPTIN_LABEL } from '@/lib/whatsapp-optin'

/** Fired on window to open the chat, e.g. from the /register page. */
export const OPEN_BOT_EVENT = 'tb:open-register-bot'

export const HELP_CONTACT = 'טל ברקן, 050-5358071'

export type Answers = Partial<Record<StepId, string>>
export type StepId =
  | 'type' | 'child_name' | 'child_age' | 'branch' | 'track' | 'day' | 'session' | 'city'
  | 'full_name' | 'phone' | 'email' | 'notes' | 'optin' | 'terms' | 'confirm'

export type Option = { value: string; label: string; hint?: string }
export type Step = {
  id: StepId
  prompt: string
  options?: Option[]
  input?: 'text' | 'tel' | 'email' | 'number'
  link?: { href: string; label: string }
}
export type Next =
  | { kind: 'ask'; step: Step }
  | { kind: 'external'; text: string; link: { href: string; label: string } }
  | { kind: 'done' }

const MISGAV = 'משגב'
const YES_NO: Option[] = [{ value: 'yes', label: 'כן' }, { value: 'no', label: 'לא' }]

const isKids = (a: Answers) => a.type === 'kids'
/** Kids branches where you choose once or twice a week. */
const hasTracks = (a: Answers) => isKids(a) && (a.branch === MISGAV || a.branch === BIRIYA_BRANCH)

/** Haifa is for ages 8–11 only, so it is offered only to them. */
function kidsBranches(age: number): Option[] {
  return BRANCHES
    .filter((b) => b.value !== HAIFA_BRANCH || (age >= 8 && age <= 11))
    .map((b) => ({ value: b.value, label: b.label, hint: b.day || undefined }))
}

export type Plan = {
  track: 'once_weekly' | 'twice_weekly' | null
  chosenDay: number | null
  classType: string | null
  /** ₪ per month. null = the staff will confirm it. */
  amount: number | null
  /** The first month is charged by card at the end of the chat. */
  payNow: boolean
  label: string
}

/**
 * What the answers add up to. Only classes whose price and day are certain are
 * charged in the chat. חיפה opens only once 8 kids sign up, so it registers
 * without a charge. To start charging it, set payNow: true here.
 */
export function planFor(a: Answers): Plan {
  const none: Plan = { track: null, chosenDay: null, classType: null, amount: null, payNow: false, label: `חוג ${a.branch ?? ''}`.trim() }
  if (!isKids(a)) {
    const s = a.branch === MISGAV ? MISGAV_ADULT_SESSIONS.find((x) => String(x.dayIndex) === a.session) : undefined
    return s
      ? { track: null, chosenDay: s.dayIndex, classType: s.type, amount: ADULT_PRICE, payNow: true, label: `מבוגרים משגב, ${s.type}, ${s.day} ${s.time}` }
      : none
  }
  if (hasTracks(a)) {
    const t = TRACKS.find((x) => x.value === a.track)
    if (!t) return none
    const day = t.value === 'once_weekly' ? trackDays(a.branch).find((d) => d.value === a.day) : undefined
    return {
      track: t.value as Plan['track'], chosenDay: day ? Number(day.value) : null, classType: null,
      amount: t.price, payNow: true, label: `ילדים ${a.branch}, ${t.title}${day ? `, ${day.label}` : ''}`,
    }
  }
  if (a.branch === GILON_BRANCH)
    return { track: 'once_weekly', chosenDay: Number(GILON_DAY_INDEX), classType: GILON_INSTRUCTOR, amount: GILON_PRICE, payNow: true, label: `ילדים ${GILON_BRANCH}, יום שלישי` }
  if (a.branch === PAROD_BRANCH)
    return { track: 'once_weekly', chosenDay: Number(PAROD_DAY_INDEX), classType: null, amount: PAROD_PRICE, payNow: true, label: `ילדים ${PAROD_BRANCH}, יום רביעי` }
  if (a.branch === HAIFA_BRANCH)
    return { track: 'once_weekly', chosenDay: Number(HAIFA_DAY_INDEX), classType: null, amount: HAIFA_PRICE, payNow: false, label: `ילדים ${HAIFA_BRANCH}, יום שני` }
  return { ...none, label: `ילדים ${a.branch}` }
}

function summary(a: Answers): string {
  const p = planFor(a)
  const lines = [
    isKids(a) ? `הרוכב/ת: ${a.child_name}, גיל ${a.child_age}` : null,
    `חוג: ${p.label}`,
    `${isKids(a) ? 'הורה' : 'שם'}: ${a.full_name}`,
    `טלפון: ${a.phone}`,
    `מייל: ${a.email}`,
    `יישוב: ${a.city}`,
    a.notes ? `הערות: ${a.notes}` : null,
    p.amount !== null ? `מחיר: ₪${p.amount} לחודש` : 'מחיר: הצוות יאשר איתכם לפני התשלום',
  ].filter(Boolean)
  const tail = p.payNow
    ? `\n\nאחרי האישור תעברו לתשלום ₪${p.amount} באשראי עבור החודש הראשון.`
    : a.branch === HAIFA_BRANCH
      ? `\n\nהקבוצה נפתחת ${HAIFA_OPENING}. עכשיו לא מחייבים אתכם.`
      : '\n\nעכשיו לא מחייבים אתכם. ניצור קשר לתיאום יום, מחיר ותשלום.'
  return `זה מה שרשמתי:\n${lines.join('\n')}${tail}\n\nהכול נכון?`
}

/** The next question for these answers. Unanswered means undefined; '' is "skipped". */
export function nextStep(a: Answers): Next {
  const kids = isKids(a)
  const ask = (step: Step): Next => ({ kind: 'ask', step })
  const missing = (id: StepId) => a[id] === undefined

  if (missing('type'))
    return ask({ id: 'type', prompt: 'היי! אני הבוט של טבע בייק 🚵\nארשום אתכם לחוג בכמה שאלות קצרות. אפשר גם לשאול אותי שאלות באמצע.\n\nאת מי רושמים?', options: [
      { value: 'kids', label: 'ילד/ה או נוער' }, { value: 'adults', label: 'מבוגר/ת, אותי' },
    ] })
  if (kids) {
    if (missing('child_name')) return ask({ id: 'child_name', prompt: 'מה השם המלא של הילד/ה?', input: 'text' })
    if (missing('child_age')) return ask({ id: 'child_age', prompt: 'בן/בת כמה?', input: 'number' })
  }
  if (missing('branch'))
    return ask({ id: 'branch', prompt: 'באיזה סניף נוח לכם?', options: kids ? kidsBranches(Number(a.child_age)) : ADULT_BRANCHES.map(({ value, label }) => ({ value, label })) })
  if (kids && a.branch === 'מטה אשר')
    return { kind: 'external', text: 'ההרשמה למטה אשר נעשית באתר המתנ"ס, לא אצלנו.', link: { href: MATNAS_URL, label: 'להרשמה באתר המתנ"ס' } }
  if (hasTracks(a)) {
    if (missing('track'))
      return ask({ id: 'track', prompt: 'כמה פעמים בשבוע?', options: TRACKS.map((t) => ({ value: t.value, label: t.title, hint: `₪${t.price} לחודש` })) })
    if (a.track === 'once_weekly' && missing('day'))
      return ask({ id: 'day', prompt: 'באיזה יום קבוע?', options: trackDays(a.branch).map((d) => ({ ...d, hint: a.branch === MISGAV ? '15:30–17:00' : '16:00–17:15' })) })
  }
  if (!kids && a.branch === MISGAV && missing('session'))
    return ask({ id: 'session', prompt: `באיזה אימון תרצו להשתתף? ₪${ADULT_PRICE} לחודש.`, options: MISGAV_ADULT_SESSIONS.map((s) => ({ value: String(s.dayIndex), label: `${s.day} · ${s.type}`, hint: s.time })) })
  if (missing('city')) return ask({ id: 'city', prompt: 'באיזה יישוב אתם גרים?', input: 'text' })
  if (missing('full_name')) return ask({ id: 'full_name', prompt: kids ? 'מה השם המלא של ההורה?' : 'מה השם המלא שלך?', input: 'text' })
  if (missing('phone')) return ask({ id: 'phone', prompt: 'מה מספר הנייד?', input: 'tel' })
  if (missing('email')) return ask({ id: 'email', prompt: 'מה כתובת המייל? לשם נשלח אישור וחשבונית.', input: 'email' })
  if (missing('notes'))
    return ask({ id: 'notes', prompt: 'יש משהו שכדאי שנדע? בריאות, אלרגיות, ניסיון ברכיבה. אם לא, אפשר לדלג.', input: 'text', options: [{ value: '', label: 'דילוג' }] })
  if (missing('optin')) return ask({ id: 'optin', prompt: `${WHATSAPP_OPTIN_LABEL}? זה לא חובה.`, options: YES_NO })
  if (missing('terms'))
    return ask({ id: 'terms', prompt: 'כדי להירשם צריך לאשר את תקנון ההשתתפות במועדון.', link: { href: '/terms', label: 'לקריאת התקנון' }, options: [{ value: 'yes', label: 'קראתי ואני מסכים/ה' }] })
  if (missing('confirm')) return ask({ id: 'confirm', prompt: summary(a), options: [{ value: 'yes', label: 'הכול נכון' }] })
  return { kind: 'done' }
}

type Parsed = { ok: true; value: string } | { ok: false; error: string }
const ok = (value: string): Parsed => ({ ok: true, value })
const bad = (error: string): Parsed => ({ ok: false, error })

const norm = (s: string) => s.replace(/[\u200e\u200f]/g, '').replace(/["'׳״.,!]/g, '').replace(/[-–־]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase()

/** "05X-XXXXXXX" or "+9725…" → "05XXXXXXXX". null when not an Israeli mobile. */
export function parseMobile(v: string): string | null {
  const d = v.replace(/\D/g, '').replace(/^(00)?972/, '0').replace(/^00/, '0')
  return /^05\d{8}$/.test(d) ? d : null
}

/** First word is the first name, the rest is the last name (iCredit needs both). */
export function splitName(full: string): { first: string; last: string } {
  const [first = '', ...rest] = full.trim().split(/\s+/)
  return { first, last: rest.join(' ') }
}

function matchOption(options: Option[], raw: string): string | null {
  const exact = options.find((o) => o.value === raw)
  if (exact) return exact.value
  const t = norm(raw)
  if (!t) return null
  const same = options.filter((o) => norm(o.label) === t || norm(o.value) === t)
  if (same.length === 1) return same[0].value
  // Free typing: "יום חמישי בבקשה" or just "חמישי". Only when one option fits.
  const near = options.filter((o) => {
    const l = norm(o.label)
    return t.length >= 3 && (` ${t} `.includes(` ${l} `) || l.split(' ').includes(t))
  })
  if (near.length === 1) return near[0].value
  const n = /^\d$/.test(t) ? Number(t) : 0
  return options[n - 1]?.value ?? null
}

/** Reads one answer. The value it returns is what is stored. */
export function parseAnswer(step: Step, raw: string): Parsed {
  const v = raw.replace(/\s+/g, ' ').trim()
  switch (step.id) {
    case 'child_name':
      return v.length >= 2 && v.length <= 60 && !/\d/.test(v) ? ok(v) : bad('כתבו שם מלא, בלי מספרים.')
    case 'city':
      return v.length >= 2 && v.length <= 60 ? ok(v) : bad('כתבו שם של יישוב.')
    case 'child_age': {
      const n = /^\D*(\d{1,2})\D*$/.exec(v)
      const age = n ? Number(n[1]) : 0
      return age >= 4 && age <= 18 ? ok(String(age)) : bad('כתבו גיל במספר, בין 4 ל-18.')
    }
    case 'full_name': {
      const { first, last } = splitName(v)
      if (!first || !last || /\d/.test(v)) return bad('צריך שם פרטי ושם משפחה.')
      return first.length <= MAX_FIRST_NAME && last.length <= MAX_LAST_NAME ? ok(v) : bad('השם ארוך מדי. כתבו גרסה קצרה יותר.')
    }
    case 'phone': {
      const p = parseMobile(v)
      return p ? ok(p) : bad('המספר לא נראה תקין. דוגמה: 052-1234567')
    }
    case 'email':
      return /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(v) && v.length <= MAX_EMAIL ? ok(v.toLowerCase()) : bad('כתובת המייל לא תקינה. בדקו ונסו שוב.')
    case 'notes':
      return ok(/^(אין|לא|דילוג|דלג)$/.test(norm(v)) ? '' : v.slice(0, 1000))
    default: {
      const m = matchOption(step.options ?? [], v)
      return m !== null ? ok(m) : bad('לא זיהיתי את התשובה. בחרו אחת מהאפשרויות.')
    }
  }
}

const QUESTION_START = /^(כמה|מתי|איפה|היכן|האם|מה|מהו|מהי|איך|למה|מי|אילו|איזה|אפשר|יש לכם|יש)\s/

/** Is this a question for the bot, not an answer? Notes may hold a question for the staff, so never there. */
export function isQuestion(step: Step, raw: string): boolean {
  if (step.id === 'notes') return false
  const v = raw.trim()
  if (/[?؟]\s*$/.test(v)) return true
  return QUESTION_START.test(v) && !(step.options && matchOption(step.options, v) !== null)
}

export type Replayed = { ok: true; answers: Answers } | { ok: false; field: StepId | 'branch'; error: string }

/** Re-runs the whole conversation over raw answers, and names the first one that is missing or invalid. */
export function replay(raw: Record<string, unknown>): Replayed {
  const a: Answers = {}
  for (;;) {
    const n = nextStep(a) // every pass answers one more step, so this ends
    if (n.kind === 'done') return { ok: true, answers: a }
    if (n.kind === 'external') return { ok: false, field: 'branch', error: `${n.text} ${n.link.href}` }
    const v = raw[n.step.id]
    if (typeof v !== 'string') return { ok: false, field: n.step.id, error: 'חסר' }
    // Stored answers are option values. Reading "1" as "the first option" is for
    // typing only: here it would turn a wrong day into another day.
    if (n.step.options && !n.step.input && !n.step.options.some((o) => o.value === v))
      return { ok: false, field: n.step.id, error: `אפשרויות: ${n.step.options.map((o) => `${o.value}=${o.label}`).join(', ')}` }
    const p = parseAnswer(n.step, v)
    if (!p.ok) return { ok: false, field: n.step.id, error: p.error }
    a[n.step.id] = p.value
  }
}
