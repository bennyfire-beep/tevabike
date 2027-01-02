// Signing up for a special activity inside the talk, one question at a time.
//
// Each form here asks what the activity's own page asks (same fields, same
// declarations word for word) and is sent to that page's own API, which checks
// it again and sets the price. A new date of an activity that is listed here
// needs nothing. A new activity with a page of its own needs a form here, or a
// reason in STAYS: scripts/check-bot-forms.mjs stops the build otherwise.
//
// Pure code, runs on the visitor's phone. No answer goes to the AI.
import * as darom from '@/lib/darom-2027'
import * as shuttles from '@/lib/hakpatzot'
import * as open from '@/lib/open-session'
import * as sleep from '@/lib/sleep-ride-2027'
import { LEVELS, MEMBER_PRICE, RENTAL_PRICE, SUBSCRIPTION_PRICE } from '@/lib/ride-sessions'
import { FULL_NAME_ERROR, splitFullName } from '@/lib/full-name'
import { WHATSAPP_CONSENT_LABEL } from '@/lib/whatsapp-consent'
import { WHATSAPP_OPTIN_LABEL } from '@/lib/whatsapp-optin'
import { detail, nameOnly, tidy, type Hints } from '@/lib/bot/signup'
import { numbers } from '@/lib/bot/spoken'
import type { Option, Step } from '@/lib/register-bot'

export type Got = Record<string, string>
type Kind = 'name' | 'age' | 'phone' | 'email' | 'text' | 'pick' | 'yesno' | 'many' | 'health' | 'agree' | 'confirm'
export type Field = {
  key: string
  kind: Kind
  ask: string | ((a: Got) => string)
  /** What it is called in the summary. Without it the answer is not listed. */
  label?: string
  options?: Option[]
  /** Asked only when this holds. */
  when?: (a: Got) => boolean
  /** Answered with nothing: the text of the button. */
  skip?: string
  link?: Step['link']
  /** What was said before the form began and answers this. */
  hint?: 'child_name' | 'child_age'
  /** A list where people may also write something of their own. It is kept as written. */
  free?: boolean
  /** Other ways people say an option, in order: the first that fits. */
  hear?: [string, RegExp][]
}
export type Prices = Record<string, number>
export type Form = {
  /** The start of the activity's link in the calendar. */
  path: string
  api: string
  /** Its row in the public price list. */
  slug?: string
  fields: Field[]
  /** The price key that the answers add up to, or the price itself. */
  price: (a: Got) => string | number
  body: (a: Got, activity: { link: string }) => Record<string, unknown>
}
/** One question, in the shape the chat already knows. */
export type FormStep = Step & { field: Field }

const YES_NO: Option[] = [{ value: 'yes', label: 'כן' }, { value: 'no', label: 'לא' }]
const NONE = 'אין'
const first = (v = '') => v.split(' ')[0]
const adult = (a: Got) => Number(a.age) >= 18
const two = (v: string) => splitFullName(v) ?? { first: v, last: '' }
const options = (o: Record<string, { label: string } | string>): Option[] => Object.entries(o).map(([value, x]) => ({ value, label: typeof x === 'string' ? x : x.label }))

const rider: Field = { key: 'rider', kind: 'name', ask: 'מי רוכב/ת? כתבו שם מלא.', label: 'רוכב/ת', hint: 'child_name' }
const age: Field = { key: 'age', kind: 'age', ask: (a) => `בן או בת כמה ${first(a.rider)}?`, label: 'גיל', hint: 'child_age' }
/** The names the groups go by on the site. Another name is kept as it was written. */
const GROUPS = ['מיני גרביטי', 'גרביטי', 'גרביטי מתחילים', 'ביריה', 'מטה אשר']
const group: Field = { key: 'group', kind: 'text', ask: 'באיזו קבוצה בטבע בייק?', label: 'קבוצה', skip: 'לא בקבוצה', options: [...GROUPS.map((x) => ({ value: x, label: x })), { value: '', label: 'לא בקבוצה' }] }

/** How many letters to change to get from one word to the other. */
function letters(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    row = next
  }
  return row[b.length]
}
/** "מיני גרוויטי", "מני גרבטי": the group that was meant, when one is clearly nearest. */
export function groupMeant(raw: string): string | null {
  // "מיני גרביטי, קבוצת משגב": the first part is the group.
  const part = raw.split(/\s*[,.]\s*/)[0]
  if (part && part !== raw) { const g = groupMeant(part); if (g) return g }
  if (/^(ה|ב)?(קבוצת )?(ה)?מתחילים$/.test(raw.trim())) return 'גרביטי מתחילים'
  const bare = (s: string) => s.toLowerCase().replace(/mini/g, 'מיני').replace(/gravity/g, 'גרביטי').replace(/[^א-ת]/g, '').replace(/וו/g, 'ב').replace(/יי/g, 'י')
  const v = bare(raw.replace(/^(הוא |היא |אני |זה )?(ב)?(קבוצת |קבוצה של |קבוצה )?/, ''))
  if (v.length < 4) return null
  const near = GROUPS.map((g) => { const b = bare(g); return { g, d: Math.min(letters(v, b), v.startsWith('ב') ? letters(v.slice(1), b) : 99) / Math.max(v.length, b.length) } }).sort((x, y) => x.d - y.d)
  return near[0].d <= 0.34 && near[1].d - near[0].d > 0.08 ? near[0].g : null
}
/** A rider over 18 is their own contact, so nobody is asked for a parent. */
const parent: Field = { key: 'parent', kind: 'name', ask: 'ומה השם המלא שלך, כהורה?', label: 'הורה', when: (a) => !adult(a) }
const phone: Field = { key: 'phone', kind: 'phone', ask: 'מה מספר הנייד?', label: 'נייד' }
const email: Field = { key: 'email', kind: 'email', ask: 'מה כתובת המייל? לשם יישלחו האישור והחשבונית.', label: 'מייל' }
const medical: Field = { key: 'medical', kind: 'health', ask: 'יש צרכים רפואיים, תרופות או מגבלות? אם אין, לחצו "אין".', label: 'רפואי', skip: NONE }
const allergies: Field = { key: 'allergies', kind: 'health', ask: 'יש אלרגיות או רגישויות למזון? אם אין, לחצו "אין".', label: 'אלרגיות', skip: NONE }
const photo: Field = { key: 'photo', kind: 'pick', ask: 'מאשרים צילום ופרסום ברשתות של טבע בייק?', label: 'צילום', options: [{ value: 'yes', label: open.PHOTO.yes }, { value: 'no', label: open.PHOTO.no }] }
const optin: Field = { key: 'optin', kind: 'yesno', ask: `${WHATSAPP_OPTIN_LABEL}? זה לא חובה.` }
const updates = (text: string): Field => ({ key: 'updates', kind: 'yesno', ask: `${text}\n\nמאשרים?` })
/** The name of the adult who is talking, never a child's: a form that only asks who rides gives none. */
export function ownName(f: Form, a: Got): string {
  if (a.parent) return a.parent
  const self = f.fields.some((x) => x.key === 'rider' && /השם המלא שלך/.test(String(x.ask)))
  return (self && !(Number(a.age) < 18)) || adult(a) ? a.rider ?? '' : ''
}
const contact = (a: Got) => (adult(a) ? a.rider : a.parent)
const declaration = (lines: readonly string[]): Field => ({
  key: 'declaration', kind: 'agree', ask: `הצהרת הורה:\n${lines.join('\n')}`,
  options: [{ value: 'yes', label: 'קראתי, הבנתי ואני מאשר/ת' }],
})
const firstLast = (v: string) => ({ first_name: two(v).first, last_name: two(v).last })
const riderNames = (a: Got) => ({ rider_first_name: two(a.rider).first, rider_last_name: two(a.rider).last, rider_age: a.age, rider_group: a.group })
const parentNames = (a: Got) => ({ parent_name: contact(a), parent_phone: a.phone, parent_email: a.email, consent_parent_name: contact(a) })
const split = (v = '') => v.split('|').filter(Boolean)

export const FORMS: Form[] = [
  {
    path: open.PAGE_PATH, api: '/api/open-session', slug: open.EVENT_SLUG, price: () => open.PRICE_KEY,
    fields: [
      rider, age, group, parent, phone, email,
      { key: 'food', kind: 'many', ask: 'אלרגיות, רגישויות והעדפות אוכל לארוחת ההמבורגרים? סמנו מה שמתאים, או כתבו, ואז "סיימתי".', label: 'אוכל', skip: 'אין אלרגיות', free: true, options: [...open.FOOD_ALLERGENS, ...open.FOOD_DIETS].map((x) => ({ value: x, label: x })) },
      medical, photo,
      { key: 'volunteer', kind: 'yesno', ask: 'רוצים להתנדב במפגש? עזרה במנגל, בהתארגנות או בשטח. זה לא חובה.' },
      declaration(open.PARENT_DECLARATION),
      { key: 'reminder', kind: 'agree', ask: open.WHATSAPP_REQUIRED_LABEL.replace(/\s*\*$/, ''), options: [{ value: 'yes', label: 'מאשר/ת' }] },
      optin,
    ],
    body: (a) => {
      const picked = split(a.food)
      const diets = picked.filter((x) => (open.FOOD_DIETS as readonly string[]).includes(x))
      const allergens = picked.filter((x) => (open.FOOD_ALLERGENS as readonly string[]).includes(x))
      const own = picked.filter((x) => !diets.includes(x) && !allergens.includes(x))
      return {
        ...riderNames(a), ...parentNames(a), photo: a.photo, medical_notes: a.medical || NONE,
        allergies: [allergens.join(', ') || (own.length ? '' : 'אין אלרגיות'), diets.join(', '), own.join(', ')].filter(Boolean).join(' · '),
        volunteer: a.volunteer === 'yes', consent: a.declaration === 'yes', whatsapp_consent: a.reminder === 'yes', whatsapp_optin: a.optin === 'yes',
      }
    },
  },
  {
    path: sleep.PAGE_PATH, api: '/api/sleep-and-ride-2027', slug: sleep.EVENT_SLUG, price: (a) => a.tier,
    fields: [
      { ...rider, ask: 'מי מגיע/ה למחנה? כתבו שם מלא.' }, age,
      { key: 'tier', kind: 'pick', ask: 'חבר/ת מועדון טבע בייק, או לא?', label: 'תעריף', options: options(sleep.TIERS), hear: [['guest', /(^|\s)(לא|אינו|אינה|אורח|אורחת|אורחים|מבחוץ)(\s|$)/], ['member', /חבר|מועדון|טבע בייק/]] },
      group, { ...parent, when: undefined }, phone, email,
      { key: 'city', kind: 'text', ask: 'באיזה יישוב אתם גרים?', label: 'יישוב' },
      { key: 'emergency', kind: 'name', ask: 'מי איש הקשר הנוסף לחירום? כתבו שם מלא.', label: 'חירום' },
      { key: 'emergency_phone', kind: 'phone', ask: (a) => `ומה מספר הטלפון של ${first(a.emergency)}?`, label: 'טלפון לחירום' },
      allergies, medical, photo, declaration(sleep.PARENT_DECLARATION),
      updates(WHATSAPP_CONSENT_LABEL.replace('על הטיול', 'על המחנה')), optin,
    ],
    body: (a) => ({
      ...riderNames(a), parent_name: a.parent, parent_phone: a.phone, parent_email: a.email, consent_parent_name: a.parent,
      tier: a.tier, city: a.city, emergency_name: a.emergency, emergency_phone: a.emergency_phone, photo: a.photo,
      allergies: a.allergies || NONE, medical_notes: a.medical || NONE,
      consent: a.declaration === 'yes', whatsapp_consent: a.updates === 'yes', whatsapp_optin: a.optin === 'yes',
    }),
  },
  {
    path: '/darom-2027', api: '/api/darom-2027', slug: darom.EVENT_SLUG, price: (a) => a.room,
    fields: [
      { key: 'rider', kind: 'name', ask: 'מה השם המלא שלך?', label: 'שם' }, phone, email,
      { key: 'bike', kind: 'pick', ask: 'עם איזה אופניים רוכבים?', label: 'אופניים', options: options(darom.BIKES), hear: [['regular', /רגיל|בלי מנוע|לא חשמלי|אקוסטי/], ['electric', /חשמל|אי[ -]?בייק|e-?bike|עם מנוע/i]] },
      { key: 'transport', kind: 'pick', ask: 'איך מגיעים? ההסעה שלנו יוצאת ממשגב, הלוך וחזור, והמקום בה נשמר רק אחרי התשלום.', label: 'הגעה', options: options(darom.TRANSPORT), hear: [['self', /(לא|בלי) (\S+ )?(ב|ל)?ה?הסעה|לבד|עצמאי|עצמי|(ב|עם )(ה?רכב|ה?אוטו)/], ['van', /הסעה|אתכם|איתכם/]] },
      { key: 'pickup', kind: 'text', ask: 'מאיפה מצטרפים להסעה? ממשגב, או נקודה בכביש 6 או בדרך.', label: 'איסוף', when: (a) => a.transport === 'van' },
      { key: 'room', kind: 'pick', ask: 'איזה חדר?', label: 'חדר', options: options(darom.ROOMS), hear: [['single', /לבד|יחיד|לעצמי/], ['double', /זוגי|שותפ|עם מישהו|עם עוד/]] },
      { key: 'double_with', kind: 'pick', ask: 'עם מי בחדר? כל אחד נרשם ומשלם בנפרד.', label: 'שותפים', options: options(darom.DOUBLE_WITH), hear: [['open', /שבצ|תשבצ|לא אכפת|לא משנה|פתוח|אין לי/], ['known', /חבר|אשתי|בעלי|יש לי|בת הזוג|בן הזוג|אח שלי|שותפ|שותף/]], when: (a) => a.room === 'double' },
      { key: 'roommate', kind: 'text', ask: 'מה שם השותף או השותפה לחדר? גם הם צריכים להירשם ולשלם.', label: 'שותף/ה', when: (a) => a.room === 'double' && a.double_with === 'known' },
      { key: 'food', kind: 'many', ask: 'מה העדפות האוכל? סמנו מה שמתאים, ואז "סיימתי".', label: 'אוכל', options: darom.FOOD_OPTIONS.map((x) => ({ value: x, label: x })) },
      allergies,
      { key: 'health', kind: 'agree', ask: 'הצהרת בריאות. מה נכון לגביך?', options: options(darom.HEALTH) },
      medical, { ...photo, ask: 'מאשרים צילום ופרסום בפייסבוק ובאינסטגרם?' },
      { key: 'terms', kind: 'agree', ask: 'לפני התשלום צריך לקרוא את תנאי הביטול והאחריות בעמוד הטיול.', link: { href: '/darom-2027', label: 'לקריאת התנאים' }, options: [{ value: 'yes', label: 'קראתי והבנתי את תנאי הביטול והאחריות' }] },
      updates(WHATSAPP_CONSENT_LABEL), optin,
    ],
    body: (a) => ({
      ...firstLast(a.rider), phone: a.phone, email: a.email, bike: a.bike, transport: a.transport, pickup: a.pickup ?? '',
      room: a.room, double_with: a.double_with ?? '', roommate: a.roommate ?? '', food: split(a.food), allergies: a.allergies || NONE,
      health: a.health, medical_notes: a.medical || NONE, photo: a.photo, terms: a.terms === 'yes',
      whatsapp_consent: a.updates === 'yes', whatsapp_optin: a.optin === 'yes',
    }),
  },
  {
    path: '/rides/', api: '/api/rides', price: (a) => (a.type === 'member' ? MEMBER_PRICE : SUBSCRIPTION_PRICE),
    fields: [
      { key: 'type', kind: 'pick', ask: 'איך מצטרפים? מנוי חודשי פתוח לכולם. טיול בודד הוא לרוכבי טבע בייק.', label: 'סוג', options: [{ value: 'subscriber', label: 'מנוי חודשי', hint: `₪${SUBSCRIPTION_PRICE} לחודש` }, { value: 'member', label: 'טיול בודד, רוכבי טבע בייק', hint: `₪${MEMBER_PRICE}` }], hear: [['member', /בודד|חד[ -]?פעמי|פעם אחת|טיול אחד/], ['subscriber', /מנוי|חודשי|קבוע/]] },
      { key: 'rider', kind: 'name', ask: 'מה השם המלא של מי שרוכב/ת?', label: 'שם' }, phone, email,
      { key: 'level', kind: 'pick', ask: 'מה רמת הרכיבה?', label: 'רמה', options: LEVELS.map((l) => ({ value: l.value, label: l.label })), hear: [['beginner', /^\S*( \S+)? ?מתחיל/], ['intermediate', /^\S*( \S+)? ?(בינוני|באמצע|ממוצע)/], ['advanced', /^\S*( \S+)? ?(מתקדמ|מתקדם|מקצוע)/]] },
      { key: 'rental', kind: 'yesno', ask: `צריך אופניים חשמליים בהשכרה? ₪${RENTAL_PRICE} לטיול, בתשלום נפרד.`, label: 'השכרה' },
      { key: 'height', kind: 'text', ask: 'מה הגובה בסנטימטרים? להתאמת מידת האופניים.', label: 'גובה', when: (a) => a.rental === 'yes' },
      { ...medical, key: 'notes', ask: 'יש רגישויות או משהו שחשוב שנדע? אם אין, לחצו "אין".', label: 'הערות' },
      { key: 'declaration', kind: 'agree', ask: 'אני מצהיר/ה שמצבי הבריאותי מאפשר השתתפות ברכיבת שטח, ידוע לי על הסיכונים הכרוכים בפעילות ואני נושא/ת באחריות המלאה לכך (לקטינים — באישור הורה).', options: [{ value: 'yes', label: 'קראתי ואני מצהיר/ה' }] },
      optin,
    ],
    body: (a, act) => ({
      slug: act.link.replace(/^\/rides\//, '').replace(/[#?].*$/, ''), ...firstLast(a.rider), phone: a.phone, email: a.email, level: a.level, rider_type: a.type,
      notes: a.notes, consent: a.declaration === 'yes', wants_rental: a.rental === 'yes', rental_height_cm: a.rental === 'yes' ? Number(a.height?.replace(/\D/g, '')) : null, whatsapp_optin: a.optin === 'yes',
    }),
  },
  {
    path: '/hakpatzot', api: '/api/hakpatzot', price: (a) => shuttles.PRICE * Math.max(1, split(a.dates).length),
    fields: [
      { key: 'rider', kind: 'name', ask: 'מי רוכב/ת? כתבו שם מלא.', label: 'רוכב/ת', hint: 'child_name' }, phone, email,
      { key: 'dates', kind: 'many', ask: 'לאיזה תאריך? סמנו, ואז "סיימתי".', label: 'תאריך', options: shuttles.DATES.map((d) => ({ value: d.value, label: d.label, hint: `₪${shuttles.PRICE}` })) },
      { key: 'group_type', kind: 'pick', ask: 'איזו קבוצה?', label: 'קבוצה', options: options(shuttles.GROUP_LABEL), hear: [['mini', /מיני|mini/i], ['full', /גר[בפוק]+[א-ת]*טי|gravity/i]] },
      { key: 'area', kind: 'pick', ask: 'מאיזה אזור?', label: 'אזור', options: options(shuttles.AREA_LABEL), hear: [['misgav', /משג[בהו]|מיסגב/], ['mata_asher', /מט[הא]? ?אשר|מתאשר|מתה אשר/], ['biriya', /ביר[יי]+[הא]/]] },
      { key: 'declaration', kind: 'agree', ask: 'אני מאשר/ת לבן/בת שלי להשתתף בימי ההקפצות, מצהיר/ה כי ידוע לי על הסיכונים הכרוכים בפעילות ונושא/ת באחריות המלאה לכך.', options: [{ value: 'yes', label: 'קראתי ואני מאשר/ת' }] },
      { key: 'optin', kind: 'yesno', ask: shuttles.WHATSAPP_UPDATES_LABEL },
    ],
    body: (a) => ({
      ...firstLast(a.rider), phone: a.phone, email: a.email, dates: split(a.dates), group_type: a.group_type, area: a.area,
      consent: a.declaration === 'yes', whatsapp_optin: a.optin === 'yes',
    }),
  },
]

/** Activities that cannot be signed up for in the talk, and why. */
export const STAYS: Record<string, string> = {
  '/instructors-course': 'הטופס של הקורס דורש תעודת זהות, והבוט לא מבקש אותה',
  '/morzine-2027': 'הטופס דורש צילום דרכון ותמונה, והמקדמה בהעברה בנקאית',
  '/morzine-adults': 'ההצטרפות מתחילה בסרטון רכיבה בוואטסאפ',
}

export const formFor = (link: string): Form | null => FORMS.find((f) => link === f.path || (link.startsWith(f.path) && (f.path.endsWith('/') || /^[#?/]/.test(link.slice(f.path.length))))) ?? null

const amountOf = (f: Form, a: Got, prices: Prices | null): number | null => {
  const p = f.price(a)
  return typeof p === 'number' ? p : prices?.[p] ?? null
}
export { amountOf }

/** Price, date and place of the activity someone is signing up for: known here, so nothing is guessed. */
export function aboutActivity(f: Form, x: { title: string; when: string; note?: string }, a: Got, prices: Prices | null, raw: string): string | null {
  if (/ביטול|לבטל|החזר/.test(raw)) return null
  if (/כמה (זה |ה\S+ )?(עולה|יעלה|עולים|כסף)|מה המחיר|מחיר/.test(raw)) {
    const one = amountOf(f, a, prices)
    if (one !== null) return `המחיר ₪${one}.`
    const each = f.fields.filter((y) => y.key === 'tier' || y.key === 'room').flatMap((y) => priced(f, y, prices) ?? []).filter((o) => o.hint)
    return each.length ? `המחיר: ${each.map((o) => `${o.label.replace(/\/ה|\/ת/g, '')} ${o.hint}`).join(', ')}.` : null
  }
  if (/^(ו|אז )?(מתי|באיזה (יום|תאריך)|איפה|היכן|באיזו שעה|באיזה שעה|מה השעות)/.test(raw)) return `${x.title}: ${[x.when, x.note].filter(Boolean).join('. ')}.`
  return null
}

/** The price goes on the button of the choice that sets it. */
function priced(f: Form, x: Field, prices: Prices | null): Option[] | undefined {
  if (!prices || (x.key !== 'tier' && x.key !== 'room')) return x.options
  return x.options?.map((o) => (prices[o.value] ? { ...o, hint: `₪${prices[o.value]}` } : o))
}

const show = (x: Field, v: string): string => {
  if (!v) return x.skip ?? 'אין'
  if (x.kind === 'many') return split(v).map((s) => x.options?.find((o) => o.value === s)?.label ?? s).join(', ')
  if (x.kind === 'yesno') return v === 'yes' ? 'כן' : 'לא'
  return x.options?.find((o) => o.value === v)?.label ?? v
}

/** The next question of a form. null: everything was answered and confirmed. */
export function formStep(f: Form, title: string, a: Got, prices: Prices | null): FormStep | null {
  const step = (field: Field, extra: Partial<Step> = {}): FormStep => ({
    // The ids tell the voice code how to hear the answer and what is never spoken.
    id: ({ name: 'full_name', age: 'child_age', phone: 'phone', email: 'email', text: 'city', pick: 'branch', yesno: 'optin', many: 'notes', health: 'notes', agree: 'terms', confirm: 'confirm' } as const)[field.kind],
    prompt: typeof field.ask === 'function' ? field.ask(a) : field.ask,
    options: field.kind === 'yesno' ? YES_NO : priced(f, field, prices) ?? (field.skip ? [{ value: '', label: field.skip }] : undefined),
    input: ({ name: 'text', text: 'text', health: 'text', age: 'number', phone: 'tel', email: 'email' } as Partial<Record<Kind, Step['input']>>)[field.kind],
    link: field.link, field, ...extra,
  })
  const asked = f.fields.filter((x) => !x.when || x.when(a))
  const missing = asked.find((x) => a[x.key] === undefined)
  if (missing) return step(missing)
  if (a.confirm) return null
  const amount = amountOf(f, a, prices)
  const lines = asked.filter((x) => x.label).map((x) => `${x.label}: ${show(x, a[x.key])}`)
  return step({ key: 'confirm', kind: 'confirm', ask: `זה מה שרשמתי. ${title}:\n${lines.join('\n')}\n${amount !== null ? `מחיר: ₪${amount}` : 'המחיר יופיע בעמוד התשלום'}\n\nהכול נכון?`, options: [{ value: 'yes', label: 'הכול נכון, לתשלום' }] })
}

const flat = (s: string) => s.replace(/[\u200e\u200f"'׳״.,!?]/g, '').replace(/\/(ה|ת|י)(?=\s|$)/g, '').replace(/[-–־/]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase()
const stem = (w: string) => w.replace(/^[בלהומש](?=.{3})/, '')

/** "בינונית" and "בינוני" are the same word. */
const like = (a: string, b: string) => a === b || (Math.min(a.length, b.length) >= 4 && Math.abs(a.length - b.length) === 1 && (a.startsWith(b) || b.startsWith(a)))

/** The option that free words mean. null when none fits, or more than one does. */
export function meant(list: Option[], raw: string): string | null {
  const exact = list.find((o) => o.value === raw || flat(o.label) === flat(raw))
  if (exact) return exact.value
  const said = flat(raw).split(' ').map(stem).filter((w) => w.length > 1)
  const own = list.map((o) => flat(o.label).split(' ').map(stem).filter((w) => w.length > 1))
  const has = (words: string[], w: string) => words.some((x) => like(x, w))
  // Only words that tell one option from the others count.
  const score = own.map((s, i) => said.filter((w) => has(s, w) && !own.some((t, j) => j !== i && has(t, w))).length)
  const top = Math.max(...score)
  if (top > 0) return score.filter((s) => s === top).length === 1 ? list[score.indexOf(top)].value : null
  const n = /^\d$/.test(raw.trim()) ? Number(raw) : 0
  return list[n - 1]?.value ?? null
}

/** "מטר שבעים ושתיים", "1.75", "מאה שבעים ושתיים" in centimetres. */
function heightOf(v: string): number {
  const t = numbers(v.replace(/^(אני |הוא |היא )/, '').replace(/מטר\s+ו?(?=\S)/, 'מאה ו').replace(/מאה ו?(?=\d)/, '100 '))
  const n = (t.match(/\d+/g) ?? []).map(Number)
  if (/^1[.,]\d{2}(\D|$)/.test(t)) return 100 + n[1]
  return n.length === 2 && n[0] === 100 && n[1] < 100 ? 100 + n[1] : n.length === 1 ? n[0] : 0
}

type Read = { ok: true; value: string } | { ok: false; error: string }
const ok = (value: string): Read => ({ ok: true, value })
const bad = (error: string): Read => ({ ok: false, error })
const YES = /^(כן|בטח|ברור|סבבה|מאשר|מאשרת|מאשרים|יאללה|בסדר|אשמח|נשמח|בשמחה|אין בעיה|למה לא|חיובי|אוקיי|אוקי)([ ,.!]|$)/
const NO = /^(לא|עדיף שלא|ממש לא|אין צורך|אין לי עניין|שלילי|בלי)([ ,.!]|$)/
const NOTHING = /^(אין|לא|אין לי|אין לו|אין לה|כלום|שום דבר|דלג|דילוג|אף אחת|לא בקבוצה|אין אלרגיות|אין כלום)( תודה)?[.!]?$/

/** Reads one answer of a form. */
export function readField(x: Field, raw: string): Read {
  const v = raw.replace(/\s+/g, ' ').trim()
  if (x.skip !== undefined && (v === '' || NOTHING.test(v) || v === x.skip)) return ok('')
  switch (x.kind) {
    case 'name': {
      const name = nameOnly(v)
      const count = numbers(name.replace(/בת[- ]שבע/, ''))
      return !/\d/.test(count) && splitFullName(name) ? ok(name) : bad(/\d/.test(count) ? 'כתבו שם מלא, בלי מספרים.' : FULL_NAME_ERROR.replace('יש למלא', 'צריך').replace(' של מי שמשלם/ת', ''))
    }
    case 'age': {
      const n = Number(/^\D*(\d{1,2})\D*$/.exec(v)?.[1] ?? 0)
      return n >= 4 && n <= 90 ? ok(String(n)) : bad('כתבו גיל במספר.')
    }
    case 'phone': {
      const d = v.replace(/\D/g, '').replace(/^(00)?972/, '0')
      return /^(05\d{8}|07\d{8}|0[2-489]\d{7})$/.test(d) ? ok(d) : bad('המספר לא נראה תקין. דוגמה: 052-1234567')
    }
    case 'email':
      return /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(v) && v.length <= 120 ? ok(v.toLowerCase()) : bad('כתובת המייל לא תקינה. בדקו ונסו שוב.')
    case 'text': {
      if (x.key === 'height') { const h = heightOf(v); return h >= 100 && h <= 220 ? ok(String(h)) : bad('כתבו גובה בסנטימטרים, למשל 172.') }
      const t = x.key === 'city' ? tidy({ id: 'city', prompt: '' }, v) : x.key === 'pickup' ? v.replace(/^ממשגב[.!]?$/, 'משגב') : v.replace(/^(בקבוצת|בקבוצה של)\s+/, '').replace(/[.!,]+$/, '')
      if (x.key === 'group' && /(^|\s)(לא|אין|אף|בלי|עוד לא|עדיין לא)(\s+\S+){0,2}\s*(ב?קבוצה|רוכבת?|רשו?מ?ה?ים?|אצלכם|שייכת?)/.test(t)) return ok('')
      if (x.key === 'group') { const g = groupMeant(t); if (g) return ok(g) }
      return t.length >= 2 ? ok(t.slice(0, 80)) : bad('לא הבנתי. כתבו שוב.')
    }
    case 'health':
      return ok(v.slice(0, 500))
    case 'many': {
      if (x.free) {
        // Someone's own words about an allergy are never shortened to the nearest item.
        const all = split(v).map((s) => s.trim()).filter(Boolean)
        return all.length ? ok([...new Set(all.map((s) => x.options?.find((o) => flat(o.label) === flat(s))?.value ?? s.slice(0, 300)))].join('|')) : bad('סמנו או כתבו, ואז לחצו "סיימתי".')
      }
      const chosen = split(v).every((s) => x.options?.some((o) => o.value === s)) ? split(v) : v.split(/,|\sו(?=[א-ת]{3})| וגם /).map((s) => meant(x.options ?? [], s)).filter((s): s is string => !!s)
      return chosen.length ? ok([...new Set(chosen)].join('|')) : bad('סמנו מהרשימה, ואז לחצו "סיימתי".')
    }
    case 'yesno':
      return v === 'yes' || YES.test(v) ? ok('yes') : v === 'no' || NO.test(v) ? ok('no') : bad('כן או לא?')
    case 'pick': case 'agree': case 'confirm': {
      if (x.key === 'photo' && (NO.test(v) || /^(בלי|אסור)(\s|$)/.test(v))) return ok('no')
      if (x.key === 'photo' && (YES.test(v) || /^(אפשר|מותר)( לצלם| לפרסם)?[.!]?$/.test(v))) return ok('yes')
      if (x.key === 'tier' && /^(כן|לא)([ ,.!]|$)/.test(v)) return ok(/^כן/.test(v) ? 'member' : 'guest')
      if (x.kind === 'confirm' && /^(yes|כן|נכון|מאשר|מאשרת|הכל נכון|הכול נכון|מעולה|סבבה|יאללה)([ ,.!]|$)/.test(v)) return ok('yes')
      const m = x.kind === 'pick' ? meant(x.options ?? [], v) : x.options?.find((o) => o.value === v || flat(o.label) === flat(v))?.value ?? null
      if (m === 'unfit') return bad('מי שאינו כשיר לטיול לא יכול להירשם. לשאלות: טל ברקן, 050-5358071')
      const heard = m === null && x.kind === 'pick' ? x.hear?.filter(([, r]) => r.test(v)).map(([o]) => o) ?? [] : []
      if (heard.length && (heard.length === 1 || !/^(level|area)$/.test(x.key))) return ok(heard[0])
      return m !== null ? ok(m) : bad(x.kind === 'pick' ? 'איזו מהאפשרויות?' : 'כדי להמשיך צריך לקרוא וללחוץ על הכפתור.')
    }
  }
}

/** "בעצם חדר יחיד", "בעצם בן 12": an answer already given is changed, and what hung on it is asked again. */
export function fixField(f: Form, a: Got, raw: string): Got | null {
  const d = detail(raw)
  if (d) {
    const same = f.fields.filter((x) => x.kind === d.kind && a[x.key] !== undefined)
    const x = same.find((x) => /emergency/.test(x.key) === d.emergency && (d.kind !== 'name' || same.length < 2 || /parent/.test(x.key) === d.parent || d.emergency))
    const r = x && readField(x, d.value)
    if (x && r?.ok && r.value !== a[x.key]) return { ...a, [x.key]: r.value }
  }
  if (!/בעצם|תתקן|תתקני|תשנה|טעות|לא נכון|התכוונתי|סליחה/.test(raw)) return null
  const v = raw.replace(/^(לא[, ]+)?(בעצם|סליחה|טעות|תתקן ל|תתקן|תשנה ל|תשנה|התכוונתי ל?)[, ]*/, '').trim()
  for (const x of f.fields) {
    if (a[x.key] === undefined) continue
    const value = x.kind === 'pick' ? meant(x.options ?? [], v) : x.kind === 'age' ? /(?:^|\s)(?:בן|בת|גיל)\s+(\d{1,2})/.exec(v)?.[1] ?? null : null
    if (!value || value === a[x.key] || (x.kind === 'pick' && /^\d$/.test(v))) continue
    const out = { ...a, [x.key]: value }
    for (const y of f.fields) if (y.when && !y.when(out)) delete out[y.key]
    return out
  }
  return null
}

/** Kinds where a clear answer is an answer even when it starts like a question: "אפשר לצלם". */
export const plainly = (x: Field, raw: string) => !/[?؟]\s*$/.test(raw) && (x.kind === 'pick' || x.kind === 'yesno') && /^אפשר( לצלם| לפרסם)[.!]?$/.test(raw.trim()) && readField(x, raw).ok

/** "לא, 16" right after "רשמתי: גיל 15": the last answer said again. null when the words are about something else. */
export function saidAgain(f: Form, a: Got, last: string | undefined, raw: string): Got | null {
  const x = f.fields.find((y) => y.key === last)
  // The age said once more, with no "no": the same one changes nothing, another one replaces it.
  const age = x?.kind === 'age' ? /^(?:אמרתי )?(?:הוא |היא )?(?:בן |בת |גיל )?(\d{1,2})[.!]?$/.exec(numbers(raw).trim())?.[1] : undefined
  const rest = age ?? /^(?:לא נכון|לא|טעות|בעצם|סליחה)[,. ]+(?:אמרתי |זה |הוא |היא )?(.+)$/.exec(raw.trim())?.[1]
  if (!x || !rest || a[x.key] === undefined || !['age', 'name', 'text'].includes(x.kind)) return null
  if (x.kind === 'text' && (x.key !== 'group' || !groupMeant(rest))) return null
  if (x.kind === 'name' && /^(צריך|רוצה|יודע|הבנתי|נכון|תודה|אין|יש|עכשיו|בקבוצ|חייב)/.test(rest)) return null
  const r = readField(x, x.kind === 'age' ? numbers(rest) : rest)
  if (!r.ok || !r.value || (r.value === a[x.key] && !age)) return null
  const out = { ...a, [x.key]: r.value }
  for (const y of f.fields) if (y.when && !y.when(out)) delete out[y.key]
  return out
}

/** What was already said fills its questions. */
export function startForm(f: Form, h: Hints): { answers: Got; filled: string[] } {
  const answers: Got = {}
  const filled: string[] = []
  for (const x of f.fields) {
    const said = x.hint && h[x.hint]
    const r = said ? readField(x, said) : null
    if (r?.ok) { answers[x.key] = r.value; filled.push(x.key) }
  }
  return { answers, filled }
}

/** The question as it is read aloud. */
export function aloudForm(s: FormStep, text: string): string {
  switch (s.field.kind) {
    case 'confirm': return 'עברו רגע על הפרטים שכתבתי. הכול נכון? אפשר להגיד כן, או לומר מה לתקן.'
    case 'agree': return s.field.key === 'reminder' ? 'את התזכורת והפרטים שולחים בוואטסאפ. אם זה בסדר, לחצו על הכפתור.' : 'את זה צריך לקרוא. קראו רגע, ולחצו על הכפתור אם אתם מאשרים.'
    case 'health': return `${text.split(' אם אין')[0]} את זה כותבים, כדי שיישאר פרטי. אם אין, לחצו אין.`
    case 'name': return text.replace(/\/ה|\/ת/g, '').replace(/כתבו שם מלא/g, 'תגידו שם מלא')
    case 'text': return s.field.key === 'group' ? `${text} מיני גרביטי, גרביטי, או אחרת?` : text.replace(/\/ת/g, '')
    case 'many': return `${text.split('?')[0]}? סמנו על המסך, ואז סיימתי.`
    case 'email': return 'מה כתובת המייל? אפשר להגיד אותה לאט, או לכתוב כאן.'
    case 'pick': {
      const o = (s.options ?? []).map((x) => x.label.replace(/\/ה/g, '').replace(/\/ת/g, ''))
      return s.field.key === 'photo' ? text : `${text} ${o.slice(0, -1).join(', ')} או ${o[o.length - 1]}?`
    }
    case 'phone': return `${text} אפשר להגיד, או להקיש כאן.`
    default: return text.replace(/\/ת/g, '').replace(/כתבו שם מלא/g, 'תגידו שם מלא')
  }
}
