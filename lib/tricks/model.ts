// משחק הטריקים — הכללים: טריקים, ניקוד, קבוצות גיל ואתגרי צילום.
// קובץ טהור (בלי דפדפן ובלי רשת), כדי שאפשר יהיה להעביר אותו לשרת כמו שהוא.

export type TrickId = 'wheelie' | 'manual' | 'bunnyhop' | 'trackstand' | 'endo'

export interface Trick {
  id: TrickId
  name: string
  what: string
  unit: 'ס״מ' | 'שניות'
  /** כמה יחידות שוות נקודה אחת. באני הופ: 5 ס״מ = נקודה, כלומר 10 ס״מ = 2, 15 ס״מ = 3. */
  perPoint: number
  min: number
  max: number
  step: number
  steps: string[]
}

export const TRICKS: Trick[] = [
  {
    id: 'trackstand', name: 'עמידה במקום', what: 'עומדים על הפדלים בלי להתקדם', unit: 'שניות', perPoint: 5, min: 5, max: 120, step: 5,
    steps: ['בוחרים מקום שטוח ורחב, ומורידים את הכיסא.', 'נעמדים על הפדלים כשהם באותו גובה.', 'מסובבים מעט את הכידון ומחזיקים בלם בעדינות.', 'מסתכלים קדימה, לא על הגלגל.'],
  },
  {
    id: 'manual', name: 'מנואל', what: 'גלגל קדמי באוויר, בלי לדווש', unit: 'שניות', perPoint: 1, min: 1, max: 20, step: 1,
    steps: ['נוסעים לאט על משטח ישר, עם אצבע על הבלם האחורי.', 'יורדים נמוך עם הגוף, ואז מזיזים את הירכיים אחורה.', 'הידיים נשארות ישרות. הגוף מרים את הגלגל, לא הידיים.', 'אם נוטים יותר מדי אחורה, לוחצים בעדינות על הבלם האחורי.'],
  },
  {
    id: 'bunnyhop', name: 'באני הופ', what: 'שני הגלגלים באוויר', unit: 'ס״מ', perPoint: 5, min: 5, max: 100, step: 5,
    steps: ['מתחילים בלי מכשול, או עם קו מצויר על הרצפה.', 'מרימים את הגלגל הקדמי כמו במנואל.', 'קופצים למעלה ומביאים את הכידון אל המותניים.', 'דוחפים את הכידון קדימה, והגלגל האחורי עולה.'],
  },
  {
    id: 'wheelie', name: 'ווילי', what: 'גלגל קדמי באוויר, תוך כדי דיווש', unit: 'שניות', perPoint: 2, min: 2, max: 60, step: 1,
    steps: ['בוחרים הילוך קל ומקום ישר, עם אצבע על הבלם האחורי.', 'יושבים, מכופפים ידיים ומתכוננים.', 'נותנים דיווש חזק ומזיזים את הגוף אחורה.', 'ממשיכים לדווש חלק. הבלם האחורי מחזיר את הגלגל למטה.'],
  },
  {
    id: 'endo', name: 'אנדו', what: 'גלגל אחורי באוויר, על הבלם הקדמי', unit: 'שניות', perPoint: 1, min: 1, max: 10, step: 1,
    steps: ['את התרגיל הזה לומדים קודם עם מדריך.', 'נוסעים ממש לאט, בעמידה, על משטח ישר.', 'לוחצים על הבלם הקדמי בהדרגה, אף פעם לא בבת אחת.', 'הידיים חזקות והמבט קדימה. משחררים את הבלם כדי לרדת.'],
  },
]

export const trickById = (id: TrickId) => TRICKS.find(t => t.id === id)!

export function pointsFor(id: TrickId, amount: number): number {
  const t = trickById(id)
  if (!Number.isFinite(amount) || amount <= 0) return 0
  return Math.floor(Math.min(amount, t.max) / t.perPoint)
}

/** גבולות קבוצות הגיל. זה המקום היחיד שמשנים: ההרשמה, הטבלה והבוט נגזרים מכאן. */
export const AGE_BANDS = [
  { min: 8, max: 10 },
  { min: 11, max: 13 },
  { min: 14, max: 16 },
]
export type AgeGroup = string
const label = (b: { min: number; max: number }): AgeGroup => `${b.min}-${b.max}`
export const AGE_GROUPS: AgeGroup[] = AGE_BANDS.map(label)

/** גיל לפי שנתון: השנה הנוכחית פחות שנת הלידה. כל השנתון עולה יחד ב-1 בינואר. */
export const yearAge = (birthDate: string, now = new Date()) => now.getFullYear() - Number(birthDate.slice(0, 4))

/** קבוצת הגיל לפי תאריך לידה (YYYY-MM-DD), או null אם השנתון מחוץ לטווח המשחק. */
export function ageGroupOf(birthDate: string, now = new Date()): AgeGroup | null {
  const age = yearAge(birthDate, now)
  const band = AGE_BANDS.find(b => age >= b.min && age <= b.max)
  return band ? label(band) : null
}

/** תאריך תקין בפורמט YYYY-MM-DD, או null אם אין תאריך כזה (למשל 31 בפברואר) או שהוא בעתיד. */
export function toBirthDate(year: string, month: string, day: string, now = new Date()): string | null {
  if (!year || !month || !day) return null
  const d = new Date(Number(year), Number(month) - 1, Number(day))
  if (d.getMonth() !== Number(month) - 1 || d.getDate() !== Number(day) || d > now) return null
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
}

/** האתגר מוגרל רק כשהמצלמה כבר פתוחה, כדי שאי אפשר יהיה להכין סרטון מראש. */
export const CHALLENGES = [
  'הראו 3 אצבעות למצלמה', 'הראו 2 אצבעות למצלמה', 'הראו 4 אצבעות למצלמה',
  'געו בקסדה עם יד ימין', 'געו בקסדה עם יד שמאל', 'הרימו את שתי הידיים',
  'תנו אגודל למעלה', 'נופפו לשלום פעמיים',
]
export function pickChallenge(previous?: string, rnd: () => number = Math.random): string {
  const pool = CHALLENGES.filter(c => c !== previous)
  return pool[Math.floor(rnd() * pool.length)]
}

export type ClipStatus = 'pending' | 'approved' | 'rejected'
export interface Clip {
  id: string
  userId: string
  trick: TrickId
  claimed: number
  approved?: number
  points: number
  challenge: string
  seconds: number
  status: ClipStatus
  note?: string
  at: number
}

export interface Rider {
  id: string
  /** השם היחיד שילדים אחרים רואים. */
  username: string
  // פרטים אישיים: לא להציג בטבלה או בכל מסך שילדים אחרים רואים.
  // חסרים אצל מי שנרשם לפני שההרשמה ביקשה אותם.
  firstName?: string
  lastName?: string
  birthDate?: string
  parentEmail?: string
  /** רק ברישומים ישנים, שבהם הקבוצה נבחרה ביד. לקריאה משתמשים ב-riderGroup. */
  age?: AgeGroup
  color: string
  salt: string
  codeHash: string
  parentName: string
  voiceOk: boolean
  consentAt: number
  lives: number
  level: number
  best: number
}

/** הקבוצה של רוכב רשום, מחושבת מחדש בכל פעם. מי שמחוץ לטווח נשאר בקבוצה הקרובה, כדי לא להיעלם מהטבלה. */
export function riderGroup(r: Pick<Rider, 'birthDate' | 'age'>, now = new Date()): AgeGroup {
  const age = r.birthDate ? yearAge(r.birthDate, now) : parseInt(r.age ?? '', 10)
  const band = AGE_BANDS.find(b => age <= b.max) ?? (Number.isNaN(age) ? AGE_BANDS[0] : AGE_BANDS[AGE_BANDS.length - 1])
  return label(band)
}

/** רוכבים לדוגמה בטבלה. לא ילדים אמיתיים — מסומנים במסך כ"לדוגמה". */
export const DEMO: { username: string; age: AgeGroup; by: Partial<Record<TrickId, number>> }[] = [
  { username: 'ברק_על_גלגל', age: AGE_GROUPS[1], by: { bunnyhop: 6, manual: 4, trackstand: 8 } },
  { username: 'שועל_השביל', age: AGE_GROUPS[1], by: { wheelie: 7, endo: 2 } },
  { username: 'סלע22', age: AGE_GROUPS[1], by: { bunnyhop: 4, trackstand: 2 } },
  { username: 'רוח_צפונית', age: AGE_GROUPS[2], by: { bunnyhop: 9, manual: 8, wheelie: 10, endo: 4 } },
  { username: 'חרמון', age: AGE_GROUPS[2], by: { trackstand: 14, manual: 5 } },
  { username: 'טורבו', age: AGE_GROUPS[2], by: { bunnyhop: 7 } },
  { username: 'צבי_קטן', age: AGE_GROUPS[0], by: { trackstand: 5, bunnyhop: 2 } },
  { username: 'לביאה', age: AGE_GROUPS[0], by: { trackstand: 3, manual: 2, wheelie: 2 } },
  { username: 'דרקון_ירוק', age: AGE_GROUPS[0], by: { bunnyhop: 1 } },
]

export interface BoardRow { username: string; points: number; me: boolean; demo: boolean }

export function board(riders: Rider[], clips: Clip[], meId: string, age: AgeGroup, trick: TrickId | 'all'): BoardRow[] {
  const real = riders.filter(r => riderGroup(r) === age).map(r => ({
    username: r.username, me: r.id === meId, demo: false,
    points: clips.filter(c => c.userId === r.id && c.status === 'approved' && (trick === 'all' || c.trick === trick)).reduce((s, c) => s + c.points, 0),
  }))
  const demo = DEMO.filter(d => d.age === age).map(d => ({
    username: d.username, me: false, demo: true,
    points: trick === 'all' ? Object.values(d.by).reduce((a, b) => a + b, 0) : d.by[trick] ?? 0,
  }))
  return [...real, ...demo].filter(r => r.points > 0 || r.me).sort((a, b) => b.points - a.points)
}

/** האתגר היומי: אותו אתגר לכולם באותו יום. */
export function dailyTrick(d = new Date()): Trick {
  const day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000)
  return TRICKS[day % TRICKS.length]
}

export function usernameError(name: string, taken: string[]): string | null {
  const n = name.trim()
  if (n.length < 3 || n.length > 14) return 'שם משתמש צריך להיות באורך 3 עד 14 תווים.'
  if (!/^[\u05D0-\u05EAa-zA-Z0-9_]+$/.test(n)) return 'אפשר להשתמש באותיות, במספרים ובקו תחתון. בלי רווחים.'
  if (/\d{5,}/.test(n)) return 'אל תכתבו מספר טלפון בשם המשתמש.'
  if (taken.some(t => t.toLowerCase() === n.toLowerCase())) return 'השם הזה כבר תפוס. נסו שם אחר.'
  return null
}

export function personNameError(name: string, what: string): string | null {
  const n = name.trim()
  return n.length < 2 || !/^[\p{L}\p{M} '"׳״.-]+$/u.test(n) ? `צריך לכתוב ${what}, באותיות בלבד.` : null
}

/** שם המשתמש גלוי לכולם, ולכן אסור שיהיו בו גם השם הפרטי וגם שם המשפחה. */
export function revealsFullName(username: string, first: string, last: string): boolean {
  const u = username.toLowerCase()
  const has = (x: string) => u.includes(x.trim().toLowerCase().replace(/[^\p{L}]+/gu, '_')) || u.includes(x.trim().toLowerCase().replace(/[^\p{L}]+/gu, ''))
  return has(first) && has(last)
}

export const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(s.trim())
