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

export const AGE_GROUPS = ['8-10', '11-13', '14-16'] as const
export type AgeGroup = (typeof AGE_GROUPS)[number]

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
  username: string
  age: AgeGroup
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

/** רוכבים לדוגמה בטבלה. לא ילדים אמיתיים — מסומנים במסך כ"לדוגמה". */
export const DEMO: { username: string; age: AgeGroup; by: Partial<Record<TrickId, number>> }[] = [
  { username: 'ברק_על_גלגל', age: '11-13', by: { bunnyhop: 6, manual: 4, trackstand: 8 } },
  { username: 'שועל_השביל', age: '11-13', by: { wheelie: 7, endo: 2 } },
  { username: 'סלע22', age: '11-13', by: { bunnyhop: 4, trackstand: 2 } },
  { username: 'רוח_צפונית', age: '14-16', by: { bunnyhop: 9, manual: 8, wheelie: 10, endo: 4 } },
  { username: 'חרמון', age: '14-16', by: { trackstand: 14, manual: 5 } },
  { username: 'טורבו', age: '14-16', by: { bunnyhop: 7 } },
  { username: 'צבי_קטן', age: '8-10', by: { trackstand: 5, bunnyhop: 2 } },
  { username: 'לביאה', age: '8-10', by: { trackstand: 3, manual: 2, wheelie: 2 } },
  { username: 'דרקון_ירוק', age: '8-10', by: { bunnyhop: 1 } },
]

export interface BoardRow { username: string; points: number; me: boolean; demo: boolean }

export function board(riders: Rider[], clips: Clip[], meId: string, age: AgeGroup, trick: TrickId | 'all'): BoardRow[] {
  const real = riders.filter(r => r.age === age).map(r => ({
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
