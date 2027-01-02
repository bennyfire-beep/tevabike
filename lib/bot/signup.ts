// Signing up as a conversation: "אני אמא, רוצה לרשום את הבן שלי, בן 9, לחוג
// במשגב". Reads who, how old, where and which activity out of free words, on
// the visitor's own phone, with no AI: names and phone numbers are never sent
// anywhere until the person confirms the registration. Nothing is guessed: what
// is unclear is asked, and an activity that does not exist is never offered.
import type { Activity } from '@/lib/bot/activities'
import { CANCEL } from '@/lib/bot/cancel-terms'
import { nextStep, parseAnswer, type Answers, type Step, type StepId } from '@/lib/register-bot'

/** What was understood before it was asked. */
export type Hints = Partial<Record<'type' | 'child_name' | 'child_age' | 'branch', string>> & { kid?: 'boy' | 'girl' }

const clean = (s: string) => s.replace(/[\u0591-\u05C7\u200e\u200f]/g, '').replace(/\s+/g, ' ').trim()

const BOY = /(^|[\s,])(ו|ל|ש)?(את )?(הבן|הילד|הנכד|בני|האחיין)( |,|\.|$)|קוראים לו|השם שלו|(^|[\s,])שמו /
const GIRL = /(^|[\s,])(ו|ל|ש)?(את )?(הבת|הילדה|הנכדה|בתי|האחיינית)( |,|\.|$)|קוראים לה|השם שלה|(^|[\s,])שמה /
const PARENT = /(^|[\s,])אני (ה)?(אמא|אימא|אבא|הורה|סבא|סבתא)( |,|\.|$)|(^|[\s,])(הילדים|הבנים|הבנות) שלי/
const ME = /(^|\s)(אותי|לעצמי|בשבילי|עבורי|אני מבוגר(ת)?|למבוגרים|חוג מבוגרים|חוג נשים)( |,|\.|$)/
const BRANCH: [RegExp, string][] = [
  [/משגב/, 'משגב'], [/ביריה|בירייה/, 'ביריה'], [/מטה.?אשר/, 'מטה אשר'], [/פרוד|אמירים/, 'פרוד-אמירים'], [/גילון|צורית/, 'צורית-גילון'],
]
const DAYS = [/ראשון|יום א('|׳| |$)/, /שני|יום ב('|׳| |$)/, /שלישי|יום ג('|׳| |$)/, /רביעי|יום ד('|׳| |$)/, /חמישי|יום ה('|׳| |$)/]
const AGE = /(?:^|[\s,])(?:בן|בת|גיל|בגיל)\s+(\d{1,2})(?!\d)/
/** A name only where the words say that it is one, up to a comma, an age or the end. */
const NAME = /(?:קוראים ל[והה]|השם של[וה]|שמ[וה])\s+([\u0590-\u05FF'"׳-]+(?:\s+[\u0590-\u05FF'"׳-]+){1,2}?)(?=\s*(?:,|\.|$|\s(?:ו?הוא|ו?היא|בן|בת|גיל|מ)\b|\s(?:בן|בת|גיל)\s))/

export function readHints(raw: string): Hints {
  const q = clean(raw)
  const h: Hints = {}
  const boy = BOY.test(q), girl = GIRL.test(q)
  if (boy !== girl) h.kid = boy ? 'boy' : 'girl'
  if (boy || girl || PARENT.test(q)) h.type = 'kids'
  else if (ME.test(q)) h.type = 'adults'
  const age = AGE.exec(q)
  // "אותי, אני בן 40" is about the speaker; a child's age only once a child is meant.
  if (age && h.type !== 'adults') h.child_age = age[1]
  if (h.type === 'kids') { const n = NAME.exec(q); if (n) h.child_name = n[1].trim() }
  const at = BRANCH.filter(([r]) => r.test(q))
  if (at.length === 1) h.branch = at[0][1]
  return h
}

const WANTS = /(^|[\s,])(ש?(ת|נ|ל)?רשום|תרשמי|תרשמו|לרשום|להירשם|להרשם|נרשם|נרשמת|נרשמים|הרשמה|רשום אותי|להצטרף|תצרף|תצרפו)( |,|\.|!|$)/
const CLASS = /חוג|קבוצה שבועית|אימון שבועי|פעם בשבוע|פעמיים בשבוע/
const FILLER = new Set('אני אנחנו רוצה רוצים בבקשה אותי אותנו את של שלי שלנו עם על גם או לי לנו זה הזה הזאת טבע בייק פעילות הפעילות לפעילות לפעילויות פעילויות אירוע האירוע לאירוע הרשמה להרשמה להירשם להרשם לרשום תרשום תרשמי תרשמו נרשם נרשמת נרשמים להצטרף אפשר איך בוא היי שלום הבן הבת הילד הילדה בן בת גיל אמא אימא אבא אז כן יופי טוב מעולה עכשיו היום בוקר ערב מה למשהו משהו'.split(' '))
/** What people call an activity when they do not use its title. */
const ALSO: [RegExp, string][] = [
  [/open.?session|אופן.?סשן/i, 'open session אופן סשן אופן-סשן המבורגר המבורגרים בורגר שישי פתיחת שנה'],
  [/דרום/, 'דרום רמון מצפה ערבה'],
  [/מורזין|morzine/i, 'מורזין morzine צרפת אלפים'],
  [/sleep|סליפ/i, 'sleep ride סליפ סליפן סליפנד סליפינג לינה לישון'],
  [/vip/i, 'vip מבוגרים פרימיום'],
  [/נוער/, 'ילדים נערים'],
  [/מדריכ/, 'מדריך הדרכה'],
  [/הקפצ/, 'הקפצות הקפצה שאטל שאטלים'],
]
const words = (s: string) => clean(s).toLowerCase().replace(/["'׳״`]/g, '').split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1)
const forms = (w: string) => (w.length > 3 && /^[ולבהמש]/.test(w) ? [w, w.slice(1), ...(w.length > 4 && /^[ולבהמש]{2}/.test(w) ? [w.slice(2)] : [])] : [w])

/** One or two letters apart, as speech is often written: "אמבורגר", "המבורגיר", "מורזן". Long words only. */
export function near(a: string, b: string): boolean {
  const max = Math.min(a.length, b.length) >= 6 ? 2 : Math.min(a.length, b.length) >= 5 ? 1 : 0
  if (!max || Math.abs(a.length - b.length) > max) return a === b
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    row = next
  }
  return row[b.length] <= max
}

export type SignUp =
  | { kind: 'class'; hints: Hints }
  /** The open activities that the words fit. More than one: ask which. */
  | { kind: 'activity'; ids: string[] }
  /** They named something that is not open here. */
  | { kind: 'missing' }
  | { kind: 'open'; hints: Hints }

/** What someone who asks to register means. null when they did not ask to register. */
export function readSignUp(raw: string, activities: Pick<Activity, 'id' | 'title'>[]): SignUp | null {
  const q = clean(raw).replace(/ו?וי[\s.-]*(?:איי|אי|אייי)[\s.-]*פי+(?![א-ת])/g, 'vip').replace(/v\.?i\.?p\.?/gi, 'vip')
  if (CANCEL.test(q) || !WANTS.test(q) || /^(איך|כמה|מתי|האם|למה|מה|עד מתי)\b/.test(q) || /^(איך|כמה|מתי|האם|למה|עד מתי) /.test(q)) return null
  const hints = readHints(q)
  if (CLASS.test(q)) return { kind: 'class', hints }
  const said = words(q).filter((w) => !FILLER.has(w) && !forms(w).some((f) => FILLER.has(f)))
  const scored = activities.map((a) => {
    const t = new Set(words([a.title, ...ALSO.filter(([r]) => r.test(a.title)).map(([, w]) => w)].join(' ')).flatMap(forms))
    return { id: a.id, s: said.filter((w) => forms(w).some((f) => t.has(f))).length }
  })
  let top = Math.max(0, ...scored.map((x) => x.s))
  if (!top) {
    // Nothing matches as written: try the way it sounds.
    for (const [i, a] of activities.entries()) {
      const t = [...new Set(words([a.title, ...ALSO.filter(([r]) => r.test(a.title)).map(([, w]) => w)].join(' ')))].filter((w) => !['קורס', 'טיול', 'מחנה', 'רכיבה', 'שישי', 'פתיחת'].includes(w))
      scored[i].s = said.filter((w) => forms(w).some((f) => t.some((x) => near(f, x)))).length
    }
    top = Math.max(0, ...scored.map((x) => x.s))
  }
  if (top) return { kind: 'activity', ids: scored.filter((x) => x.s === top).map((x) => x.id) }
  if (hints.branch) return { kind: 'class', hints }
  // "תרשום אותי לפעילות של ההמבורגר": a name was given, and nothing open has it.
  if (/(פעילות|אירוע|מחנה|טיול|קורס|סדנה|סדנת|מסיבה|מסיבת)\S*\s+(של |ה|עם )?\S+/.test(q) && said.some((w) => !/^\d+$/.test(w))) return { kind: 'missing' }
  // "לשיעור גלישה": something specific that is not a person and not open here.
  if (/(^| )ל(שיעור|אימון|סדנת|קייטנת|קייטנה|מסלול|תחרות|מרוץ) ?\S*/.test(q)) return { kind: 'missing' }
  return { kind: 'open', hints }
}

/** Only the name, out of the way people say it: "אה, השם שלו זה נועם לוי", "שם פרטי נועם, שם משפחה לוי". */
export function nameOnly(raw: string): string {
  let v = raw.replace(/[.!]+(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim()
  const parts = /^(?:ה?שם )?(?:ה?פרטי|פרטי)(?: הוא| זה)?[ ,:]+(.+?)[ ,]+(?:ו?ב?ה?שם )?ה?משפחה(?: הוא| זה)?[ ,:]+(.+)$/.exec(v)
  if (parts) v = `${parts[1]} ${parts[2]}`
  v = v.replace(/^([א-ת'׳-]+)[ ,]+(?:ו?ה?שם )?(?:ה?משפחה)(?: הוא| זה)?[ ,:]+(?=[א-ת])/, '$1 ')
  for (let before = ''; before !== v;) {
    before = v
    v = v
      .replace(/^(היי|הי|שלום|אה+|אממ*|אמ+|אוקיי|אוקי|טוב|אז|כן|בסדר|סבבה|יופי)[, ]+(?=\S+ \S)/, '')
      .replace(/^(תרשום|תרשמי|תכתוב|תכתבי|רשום|לרשום)( את| לך)? (?=\S+ \S)/, '')
      .replace(/^ה?שם( המלא)?( של (הילד|הילדה|הבן|הבת|ההורה)( שלי)?| שלי| שלו| שלה| שלך)?( הוא| היא| זה)?[ ,:]+(?=\S+ \S)/, '')
      .replace(/^(השם של[והי]|קוראים ל[ויהם]+|שמ[ויה]|זה בשביל|בשביל|זה עבור|עבור|אני|זה|זאת|הוא|היא)( הוא| היא| זה)?[ ,]+(?=\S+ \S)/, '')
      .replace(/^(את )?(הבן|הבת|הילד|הילדה)( שלי| שלנו)[ ,]+(?=\S+ \S)/, '')
  }
  v = v.replace(/^((סבא|סבתא|אמא|אבא)( שלו| שלה| שלי| שלנו)?|(דודה?|אחות|אח|השכנה?|חברה?) (שלו|שלה|שלי|שלנו)|אחיו|אחותו)[ ,]+(?=\S+ \S)/, '')
  v = v.replace(/\s*,?\s*(ו?הוא |ו?היא )?(בן|בת|גיל)\s+\d{1,2}.*$/, '').replace(/,?\s+(תודה( רבה)?|בבקשה)$/, '').replace(/[.!,]+$/, '')
  const half = v.split(/\s*,\s*/)
  if (half.length === 2 && half[0] === half[1]) v = half[0]
  const w = v.split(' ')
  if (w.length === 4 && w[0] === w[2] && w[1] === w[3]) v = `${w[0]} ${w[1]}`
  return v.replace(/,\s*/g, ' ').trim()
}

/** Takes the words around an answer off: "השם שלי דנה לוי" → "דנה לוי", "במשגב" → "משגב". */
export function tidy(step: Step, raw: string): string {
  const v = clean(raw)
  switch (step.id) {
    case 'full_name':
      return nameOnly(v)
    case 'child_name':
      return nameOnly(v)
    case 'city':
      return v.replace(/^(אנחנו |אני )?(גרים|גר|גרה)\s+/, '').replace(/^(אנחנו |אני )/, '').replace(/[.!,]+$/, '').replace(/^ב(?=(משגב|כרמיאל|צפת|עכו|נהריה|חיפה|יעד|יובלים|שכניה|מנוף|כפר|קיבוץ|מושב|ראש|מעלות)( |$))/, '')
    case 'phone': case 'email': case 'notes':
      return v
    case 'type': case 'branch': {
      const h = readHints(v)[step.id]
      return h && step.options?.some((o) => o.value === h) ? h : v
    }
    case 'session': case 'day': {
      const d = DAYS.findIndex((r) => r.test(v))
      return (d >= 0 && step.options?.find((o) => o.value === String(d))?.value) || v
    }
    case 'track':
      return /פעמיים/.test(v) ? 'twice_weekly' : /פעם|אחת/.test(v) ? 'once_weekly' : v
    default:
      return step.options?.length === 1 && /^(כן|מאשר|מאשרת|נכון|הכל נכון|הכול נכון)[.!]?$/.test(v) && step.id === 'confirm' ? 'yes' : v
  }
}

/** "עזוב, לא רוצה להירשם" in the middle: nothing was saved, so it simply stops. */
export const wantsOut = (raw: string) => /^(ביטול|בטל|תבטל|עצור|עצרי|די|עזוב|עזבי|תעזוב|לא משנה|יציאה)([ ,.!]|$)|לא (רוצה|רוצים) (יותר )?להירשם|תפסיק את ההרשמה|לבטל את ההרשמה/.test(clean(raw))

const without = (a: Answers, ...ids: StepId[]): Answers =>
  Object.fromEntries(Object.entries(a).filter(([k]) => !ids.includes(k as StepId)))

/** "בעצם משגב": takes back an answer that was already given. null when nothing in the words differs from it. */
/** "הטלפון הוא 054...", "השם של ההורה דנה כהן": a detail said again, to correct it. */
export function detail(raw: string): { kind: 'phone' | 'email' | 'name'; value: string; parent: boolean; emergency: boolean } | null {
  const parent = /הורה|אמא|אבא|שלי/.test(raw), emergency = /חירום/.test(raw)
  const email = /[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+[^\s@<>".,]/.exec(raw)?.[0]
  if (email) return { kind: 'email', value: email, parent, emergency }
  const phone = /(?:\+?972|0)[\d -]{8,13}\d/.exec(raw)?.[0].replace(/\D/g, '').replace(/^972/, '0')
  if (phone && /^0\d{8,9}$/.test(phone)) return { kind: 'phone', value: phone, parent, emergency }
  const name = /(?:^|\s)ה?שם(?: המלא)?(?: של (?:הילדה|הילד|ההורה|הבן|הבת|אמא|אבא|הרוכבת|הרוכב)| שלי| שלו| שלה)?(?: הוא| זה)?[ :]+([א-תa-z'"׳״-]+(?: [א-תa-z'"׳״-]+){1,3})[.!]?$/i.exec(raw)?.[1]
  return name ? { kind: 'name', value: name, parent, emergency } : null
}

export function changed(a: Answers, h: Hints, raw = ''): { answers: Answers; what: string } | null {
  if (h.branch && a.branch && h.branch !== a.branch) {
    return { answers: without(a, 'branch', 'track', 'day', 'session'), what: `סבבה, משנים ל${h.branch}.` }
  }
  if (h.child_age && a.child_age && h.child_age !== a.child_age) {
    return { answers: without(a, 'child_age'), what: `תיקנתי, גיל ${h.child_age}.` }
  }
  // In place, so everything after it stays.
  const d = detail(raw)
  const id: StepId | null = !d || d.emergency ? null : d.kind === 'name' ? (a.child_name && !d.parent ? 'child_name' : 'full_name') : d.kind
  if (d && id && a[id]) {
    const p = parseAnswer({ id, prompt: '' }, d.value)
    if (p.ok && p.value !== a[id]) return { answers: { ...a, [id]: p.value }, what: 'תיקנתי.' }
  }
  return null
}

/** Fills in what was already said, through the same checks as a typed answer. */
export function applyHints(start: Answers, hints: Hints): { answers: Answers; filled: StepId[] } {
  const answers = { ...start }
  const filled: StepId[] = []
  for (;;) {
    const n = nextStep(answers)
    if (n.kind !== 'ask') break
    const said = hints[n.step.id as keyof Hints]
    if (said === undefined) break
    const p = parseAnswer(n.step, said)
    if (!p.ok) break
    answers[n.step.id] = p.value
    filled.push(n.step.id)
  }
  return { answers, filled }
}

/** The next question, in the words of this conversation. */
export function promptOf(step: Step, a: Answers, h: Hints): string {
  const first = (v?: string) => v?.split(' ')[0] ?? ''
  const girl = h.kid === 'girl', boy = h.kid === 'boy'
  switch (step.id) {
    case 'type': return 'בשמחה! את מי רושמים, אותך או ילד/ה?'
    case 'child_name': return boy ? 'איזה כיף. מה השם המלא שלו?' : girl ? 'איזה כיף. מה השם המלא שלה?' : step.prompt
    case 'child_age': return boy ? `ובן כמה ${first(a.child_name)}?` : girl ? `ובת כמה ${first(a.child_name)}?` : `ובן או בת כמה ${first(a.child_name)}?`
    case 'full_name': return a.type === 'kids' ? 'ומה השם המלא שלך, כהורה?' : step.prompt
    case 'notes': return 'יש רגישויות, אלרגיות או משהו בריאותי שחשוב שנדע? אם אין, כתבו "אין".'
    case 'phone': return a.full_name ? `נעים מאוד, ${first(a.full_name)}. מה מספר הנייד?` : step.prompt
    case 'branch': return h.branch && !step.options?.some((o) => o.value === h.branch)
      ? `ב${h.branch} אין לנו חוג ${a.type === 'kids' ? 'ילדים שנרשמים אליו כאן' : 'מבוגרים'}. ${step.prompt}` : step.prompt
    default: return step.prompt
  }
}
