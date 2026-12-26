// ============================================================
// נתיב: lib/morzine-youth.ts
// מורזין נוער 2027 — מקום אחד לתאריכים, למחירים ולעלות הטיסה המשוערת.
// הדף, הטופס, ה-API, דף הבית, מסך הניהול והבוט קוראים מכאן.
// ============================================================

export const YOUTH_SLUG = 'morzine-2027-youth'

export type YouthOptionId = 'two_weeks' | 'nineteen_days'

export type YouthOption = {
  id: YouthOptionId
  title: string
  length: string
  ridingDays: number
  /** ISO, לחישובים */
  start: string
  end: string
  /** לתצוגה */
  dates: string
  flightBack: string
  /** מחיר לרוכב בש"ח, בלי כרטיס טיסה */
  price: number
  /** המחיר אחרי מכסת ההשקה. null = אין מחיר השקה באפשרות הזאת */
  regularPrice: number | null
}

export const YOUTH_OPTIONS: Record<YouthOptionId, YouthOption> = {
  two_weeks: {
    id: 'two_weeks',
    title: 'שבועיים',
    length: '15 ימים, 14 לילות',
    ridingDays: 13,
    start: '2027-07-05',
    end: '2027-07-19',
    dates: '05.07–19.07.2027',
    flightBack: 'שני 19.07.2027',
    price: 10900,
    regularPrice: 11200,
  },
  nineteen_days: {
    id: 'nineteen_days',
    title: '19 יום',
    length: '19 ימים, 18 לילות',
    ridingDays: 17,
    start: '2027-07-05',
    end: '2027-07-23',
    dates: '05.07–23.07.2027',
    flightBack: 'שישי 23.07.2027',
    price: 13900,
    regularPrice: null,
  },
}

export const YOUTH_OPTION_LIST = Object.values(YOUTH_OPTIONS)

/** מחיר ההשקה (אפשרות השבועיים בלבד): כך הרבה נרשמים פעילים ראשונים. */
export const EARLY_BIRD_SLOTS = 8

export function youthOption(id: string | null | undefined): YouthOption | null {
  return id === 'two_weeks' || id === 'nineteen_days' ? YOUTH_OPTIONS[id] : null
}

export function youthOptionPrice(option: YouthOption, activeInOption: number): number {
  return option.regularPrice !== null && activeInOption >= EARLY_BIRD_SLOTS ? option.regularPrice : option.price
}

/** הערכה בלבד: אל על, טיסה ישירה, מבוגר אחד, כיוון אחד. לעדכן את התאריך יחד עם המחיר. */
export const FLIGHT_ESTIMATE = {
  out: 1300,
  back: 1530,
  checkedOn: '26.12.2026',
}

export const LAST_DAYS_TEXT =
  'בימים האחרונים, אחרי השבועיים (19.07 עד 23.07), הרכיבה היא ללא הדרכה, אבל עם פיקוח: הילדים מסתובבים ורוכבים באופן עצמאי, ' +
  'ובני נמצא איתם באותו אזור. אם רוכבים במורזין, כולם במורזין. אם בשאטל, כולם בשאטל.'
