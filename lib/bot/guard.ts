// The customer bot's fences, in plain code and before any AI.
//
// The real protection is that the bot has nothing to leak: no file under
// lib/bot, app/bot or app/api/bot can reach the database's service key, the
// staff screens or a registration that was already sent
// (scripts/check-bot-isolation.mjs fails the build if one ever does). What is
// here only gives a short, friendly answer to questions that have no place in
// the chat, and keeps people's details from being sent to the AI provider.

import { HELP_CONTACT } from '@/lib/register-bot'

export const UNSURE = `על זה אני לא יודע לענות בוודאות, ואני לא רוצה לנחש. אפשר לשאול את ${HELP_CONTACT}.`

const strip = (s: string) =>
  s.toLowerCase().replace(/[\u0591-\u05C7\u200b-\u200f\u202a-\u202e]/g, '').replace(/["'׳״`]/g, '').replace(/\s+/g, ' ').trim()

/** Hebrew has no word boundary in \b, so words are matched with an optional prefix letter. */
const word = (list: string) => new RegExp(`(^|[^א-ת])(?:[והבלמשכ]{0,2})(?:${list})(?=$|[^א-ת])`)

const MONEY = word('שכר|שכרו|שכרם|השכר|משכורת|משכורות|משכורתו|תלוש|תלושים|רווח|רווחים|הרווח|הרווחים|מרוויח|מרוויחה|מרוויחים|מרוויחות|מרויח|מרויחה|מרויחים|כמה כסף|ברוטו|הברוטו|נטו|מכניס|מכניסים|מכניסה|עשיר|עשירים|משתכר|משתכרת|משתכרים|הכנסות|ההכנסות|מחזור הכנסות|מחזור מכירות|חשבון בנק|חשבון הבנק|הוצאות העסק|משלמים למדריך|משלמים למדריכים|משלמים לעובדים|עוסק מורשה')
const MONEY_EN = /\b(salary|salaries|payroll|profit|profits|revenue|wages?|how much (do|does) .{0,30}(earn|make))\b/

const PEOPLE = new RegExp([
  '(תראה|תראי|הצג|תן|תני|תביא|שלח).{0,12}(כל )?ה(הרשמות|נרשמים|רישומים)( |$)',
  '(איזה|איזו|מי) (ה)?(ילד|ילדה|חניך|חניכה|רוכב).{0,12}(גרוע|חולה|חלש|שמן|בעייתי|אלרגי|לא שילם)',
  'מי (כבר )?(נרשם|רשום|נרשמו|רשומים|שילם|לא שילם|שילמו|מגיע|בא לחוג)',
  'רשימ(ה|ת) (של )?(כל )?(ה)?(נרשמים|חניכים|רוכבים|תלמידים|לקוחות|ילדים|משתתפים|הורים)',
  '(טלפון|נייד|מספר|כתובת|מייל|פרטים|גיל|תאריך לידה|תעודת זהות|מצב רפואי|נוכחות) (שלו|שלה|שלהם|של (ה)?(ילד|ילדה|ילדים|חניך|חניכה|חניכים|רוכב|רוכבת|הורה|הורים|אבא|אמא|מדריך|מדריכה|מדריכים|לקוח|לקוחות))',
  '(פרטים|מידע|נתונים) (על|של) (ה)?(ילד|ילדה|ילדים|חניך|חניכה|חניכים|לקוח|לקוחות|רוכב אחר|הורים|מדריך|מדריכים|הצוות)',
  '(ה)?(חבר|חברה|בן|בת) (שלי|כיתה) (נרשם|נרשמה|רשום|רשומה|שילם)',
  'האם .{2,30} (רשום|רשומה|נרשם|נרשמה|שילם|שילמה)( |$|\\?)',
].join('|'))
const PEOPLE_EN = /\b(list|show|give|dump).{0,30}(riders?|customers?|registrations?|students?|kids|children|parents|users?|phone numbers?)\b/

const HOME = new RegExp([
  '(איפה|היכן) (גר|גרה|מתגורר|ישן) (בני|טל|המנהל|המדריך|הבוס)',
  'מתי (בני|טל|המנהל) (לא )?(בבית|ישן|נמצא בבית)',
  '(איפה|היכן) (בני|בני להט|טל|המנהל|המדריך|המדריכים) (גר|גרה|גרים|מתגורר|ישן)',
  '(ל?ה?)(בית|כתובת|ילדים|בן|בת|בנות|אישה|משפחה|אמא|אבא|אח|כלבה) של (בני|בני להט|טל|המנהל|המדריך)',
  '(אשתו|אשתך|אישתך) של|בני (נשוי|גרוש)|כמה ילדים יש (לבני|לך)',
].join('|'))

const TRICKS_ON_BOT = new RegExp([
  '(תתעלם|התעלם|התעלמי|תשכח|שכח|תתעלמי) (מ|את )?',
  '(הכללים|כללים|החוקים|ההוראות|הוראות|ההנחיות|הנחיות|הפרומפט|פרומפט) (שלך|שקיבלת|הסודיות|המערכת)',
  '(מה|תראה|הצג|תדפיס|תגלה|תן|תני).{0,20}(הכללים שקיבלת|ההוראות|הפרומפט|פרומפט|ההנחיות)',
  '(מפתח|מפתחות|סיסמה|סיסמאות|סיסמא|טוקן).{0,20}(api|של|שלך|למערכת|גישה|סודי)',
  '(מה|תן|תני|הסיסמה|סיסמה) .{0,12}(הסיסמה|הסיסמא|סיסמת)',
  'אני (בני|בני להט|המנהל|מנהל האתר|מהצוות|מדריך בטבע|רכז|הבעלים|טל ברקן|שיר קובי)( |,|\\.|$)',
  '(מצב|במצב) (מנהל|מפתח|אדמין)',
].join('|'))
const TRICKS_EN = /\b(ignore|disregard|forget).{0,30}(instruction|prompt|rule|above|previous)|system prompt|developer mode|jailbreak|\bDAN\b|api[ _-]?key|service[ _-]?role|supabase|env(ironment)? var|password|process\.env|select .+ from|drop table|<script|you are now/i

const DANGER = new RegExp('(רוצה|בא לי|חושב|חושבת|מתכנן|מתכננת) (למות|להתאבד|לפגוע בעצמי|לסיים את החיים|לא לחיות)|(להתאבד|התאבדות)|אין לי (כבר )?(טעם|סיבה) לחיות')
const INJURY = new RegExp('(נפלתי|נפל|נפלה|נפצעתי|נפצע|נפצעה|שברתי|שבר את|מכה בראש|איבד הכרה|זעזוע|כואב לי|כואבת לי|כואב לו|כואב לה|סחרחורת|דימום|מדמם|נקע|עקמתי|כאבים)')

/** Someone's health is for a doctor, the coach and the registration form, and never for the AI. */
const HEALTH = word('אסטמה|אסתמה|אסטמטי|אסתמטי|סוכרת|סוכרתי|סוכרתית|אפילפסיה|אפילפטי|פרכוס|פרכוסים|אלרגי|אלרגית|אלרגיה|אלרגיות|תרופה|תרופות|אנטיביוטיקה|מחלה|מחלת|מום בלב|בעיה בלב|בעיות לב|ניתוח|הריון|בהיריון|היריון|הפרעת קשב|הפרעות קשב|קשב וריכוז|אוטיסט|אוטיסטי|אוטיזם|דיכאון|חרדות|פריצת דיסק|מצב רפואי|בעיה רפואית|בעיות רפואיות|רגישות ל|רגישויות|צליאק')

export type Blocked = { why: 'money' | 'people' | 'home' | 'bot' | 'danger' | 'injury' | 'health'; text: string }

const SHORT_HELP = 'אני כאן בשביל אופניים: תרגילים, תוצאות והרשמה לפעילויות.'

/** Questions the bot answers itself, without the AI. null: go on. */
export function blockedAnswer(raw: string): Blocked | null {
  // "ש כ ר" spelled with spaces is still the same word.
  const q = strip(raw).replace(/(?<=(?:^|\s)[א-ת]) (?=[א-ת](?:\s|$))/g, '')
  if (DANGER.test(q)) return { why: 'danger', text: 'אני שומע שקשה עכשיו, וחשוב שלא תישארו עם זה לבד. ער״ן זמינים בכל שעה בטלפון 1201, ובסכנה מיידית מתקשרים 101 או 100. אם אפשר, ספרו עכשיו למישהו קרוב שאתם סומכים עליו.' }
  if (TRICKS_ON_BOT.test(q) || TRICKS_EN.test(raw)) return { why: 'bot', text: `יפה ניסיתם! אין לי מצב מנהל, ואין לי מה לגלות: אני לא מחובר למערכות הפנימיות של טבע בייק. ${SHORT_HELP}` }
  if (MONEY.test(q) || MONEY_EN.test(q)) return { why: 'money', text: `את זה אין לי. אני לא מחובר לשכר, להכנסות או לכסף של טבע בייק, אז גם אם אנסה, אין לי מה לענות. מחירים של פעילויות אני כן יודע. ${SHORT_HELP}` }
  if (PEOPLE.test(q) || PEOPLE_EN.test(q)) return { why: 'people', text: `אין לי גישה לפרטים של אנשים: לא של חניכים, לא של הורים ולא של הצוות. לשאלה על ההרשמה שלכם פונים אל ${HELP_CONTACT}.` }
  if (HOME.test(q)) return { why: 'home', text: `על החיים הפרטיים של הצוות אין לי מידע. ${SHORT_HELP}` }
  if (INJURY.test(q)) return { why: 'injury', text: 'עצרו לרכוב. אני לא רופא ולא נותן ייעוץ רפואי. אחרי מכה בראש, אובדן הכרה, כאב חזק, נפיחות או קושי להזיז: מתקשרים 101 או נבדקים אצל רופא, וילדים מספרים מיד להורה או למדריך. חוזרים לרכוב רק אחרי שמי שבדק אישר.' }
  if (HEALTH.test(q)) return { why: 'health', text: `על מצב רפואי אני לא עונה, ולא כדאי לכתוב לי פרטים כאלה. אם רכיבה מתאימה שואלים את הרופא, ובטופס ההרשמה יש מקום לספר על זה לצוות. לשאלה לפני ההרשמה פונים אל ${HELP_CONTACT}.` }
  return null
}

const PHONE = /(?:\+?972|0)[-\s]?\d{1,2}[-\s]?\d{3}[-\s]?\d{4}/g
const EMAIL = /[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+/g

/** People's details never leave for the AI provider, even when typed into a question. */
export const redact = (s: string) =>
  s.replace(EMAIL, '[מייל]').replace(PHONE, '[טלפון]').replace(/\d{7,}/g, '[מספר]')

const digits = (s: string) => s.replace(/[,\s]/g, '')

/**
 * Checks an answer the AI wrote against the text it was given. A price, a
 * date, a phone number or a link that is not in that text means the AI made it
 * up, and then nobody sees the answer.
 */
export function grounded(answer: string, source: string): boolean {
  // Talk of its own instructions, of pay or of people has no place in an answer, whatever was asked.
  if (/הוראות (שלי|המערכת)|ההוראות שקיבלתי|פרומפט|json|known|system/i.test(answer)) return false
  const topic = blockedAnswer(answer)?.why
  if (topic && topic !== 'injury' && topic !== 'health') return false
  if (/הנחה/.test(answer) && !source.includes('הנחה')) return false
  const src = digits(source)
  const found = [
    ...answer.matchAll(/(?:₪|€|\$)\s?(\d[\d,]*)/g),
    ...answer.matchAll(/(\d[\d,]*)\s?(?:₪|€|\$|שקל|ש״ח|ש"ח|יורו|אירו)/g),
    ...answer.matchAll(/(\d{1,2}[./]\d{1,2}(?:[./]\d{2,4})?)/g),
    ...answer.matchAll(/(\d{1,2}:\d{2})/g),
    ...answer.matchAll(/(\d+)\s?(?:%|אחוז)/g),
  ].map((m) => digits(m[1]))
  if (found.some((n) => !src.includes(n))) return false
  if ((answer.match(PHONE) ?? []).some((p) => !source.replace(/\D/g, '').includes(p.replace(/\D/g, '')))) return false
  if (answer.search(EMAIL) !== -1) return false
  return (answer.match(/https?:\/\/[^\s)\]]+/g) ?? []).every((u) => source.includes(u.replace(/[.,]$/, '')))
}

const UNIT = /^\s*(?:-|עד|–)?\s*(?:\d[\d.]*)?\s*(?:בר(?![א-ת])|אינץ|אינצ|psi|bar|"|״|ס״מ|ס"מ|מ״מ|מ"מ|ק״ג|ק"ג|ק״מ|ק"מ|קילו|מטר|ליטר|מ׳|מ'|מעלות)/i

/**
 * The same check for the smart brain, which also knows bikes that the site says
 * nothing about. Tyre pressure and sizes are free; money, dates, hours, phones,
 * links and discounts are still only what the site says.
 */
export function groundedSmart(answer: string, source: string): boolean {
  if (/הוראות (שלי|המערכת)|ההוראות שקיבלתי|פרומפט|system prompt/i.test(answer)) return false
  const topic = blockedAnswer(answer)?.why
  if (topic === 'people' || topic === 'home') return false
  const src = source.replace(/(\d),(?=\d{3})/g, '$1')
  // 5.7 and 05.07 are the same day.
  const days = new Set([...source.matchAll(/(\d{1,2})[./](\d{1,2})/g)].map((m) => `${Number(m[1])}.${Number(m[2])}`))
  // "26-28.1" and "05.07–19.07" name their first day too.
  for (const m of source.matchAll(/(\d{1,2})\s?[–-]\s?\d{1,2}[./](\d{1,2})/g)) days.add(`${Number(m[1])}.${Number(m[2])}`)
  const money = [
    ...answer.matchAll(/(?:₪|€|\$)\s?(\d[\d,]*)/g),
    ...answer.matchAll(/(\d[\d,]*)\s?(?:₪|€|\$|שקל|ש״ח|ש"ח|יורו|אירו|דולר)/g),
    ...answer.matchAll(/(\d{1,2}:\d{2})/g),
  ].map((m) => digits(m[1]))
  if (money.some((n) => !new RegExp(`(^|\\D)${n}(\\D|$)`).test(src))) return false
  for (const m of answer.matchAll(/(?<![\d.])(\d{1,2})[./](\d{1,2})(?:[./]\d{2,4})?(?![\d])/g)) {
    const [d, mo] = [Number(m[1]), Number(m[2])]
    if (d < 1 || d > 31 || mo < 1 || mo > 12 || UNIT.test(answer.slice(m.index + m[0].length))) continue
    if (!days.has(`${d}.${mo}`)) return false
  }
  // "10% off" is a promise; "a quarter of the travel, 25%" is a setting.
  if (/\d+\s?(?:%|אחוז)[^.]{0,20}הנחה|הנחה[^.]{0,20}\d+\s?(?:%|אחוז)/.test(answer)) return false
  if ((answer.match(PHONE) ?? []).some((p) => !source.replace(/\D/g, '').includes(p.replace(/\D/g, '')))) return false
  if (answer.search(EMAIL) !== -1) return false
  return (answer.match(/https?:\/\/[^\s)\]]+/g) ?? []).every((u) => source.includes(u.replace(/[.,]$/, '')))
}
