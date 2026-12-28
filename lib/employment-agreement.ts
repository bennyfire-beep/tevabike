import { CLAUSES_11_TO_16, CLAUSES_3_TO_6, CLAUSES_8_TO_10, PREAMBLE } from './employment-agreement-clauses'

// ─────────────────────────────────────────────────────────────────────────────
// The personal employment agreement: one per employee, versioned.
//
// The same agreementText() builds what the employee reads on screen and the
// snapshot that is stored and hashed when they sign, so the two cannot differ.
//
// Signing order: Benny signs when he sends it (terms are then frozen), the
// employee fills in their own details and signs last. Any change afterwards is
// a new version; a signed version is never edited.
//
// Pay rules, set by Benny on 28.12.2026:
//   • School lessons (גפן) stay at the same rate always. It is the Gefen budget.
//   • A raise for club trainings is written as a target. It takes effect only
//     when Benny approves it in writing, never on a date by itself.
// ─────────────────────────────────────────────────────────────────────────────

export const AGREEMENT_VERSION = '2026-12-28'
export const EMPLOYER_NAME = 'בני להט'
const EMPLOYER_PHONE = '052-5708084'

export type TrainingModel = 'flat' | 'by_attendance'

/** What is personal about one employee's agreement. */
export type AgreementTerms = {
  employee_name: string
  role_title: string
  branches: string
  start_date: string            // YYYY-MM-DD
  training_model: TrainingModel | 'none'
  training_rate: number | null  // flat
  rate_low: number | null       // by_attendance
  rate_mid: number | null
  rate_high: number | null
  threshold: number | null      // first headcount paid at mid (or high, with no mid)
  threshold_2: number | null    // first headcount paid at high, when there is a mid
  gefen_rate: number | null     // per 45 minutes; null = does not teach in schools
  hourly_rate: number | null
  monthly_base: number | null
  travel: string
  future_training_rate: number | null
  personal_terms: string        // anything agreed only with this employee
}

/** Filled in by the employee when signing. */
export type EmployeeDetails = {
  id_number: string
  address: string
  phone: string
  other_occupation: string
}

const nis = (n: number) => `${n.toLocaleString('he-IL')} ₪`
const BLANK = '____________'

export function formatDate(ymd: string): string {
  const [y, m, d] = ymd.split('-')
  return `${Number(d)}.${Number(m)}.${y}`
}

export function dateRange(start: string, end: string): string {
  return start === end ? formatDate(start) : `${formatDate(start)} עד ${formatDate(end)}`
}

/** What one club training pays, one line per tier. */
export function trainingLines(t: AgreementTerms): string[] {
  if (t.training_model === 'flat' && t.training_rate != null) return [`${nis(t.training_rate)} לכל אימון, ללא תלות במספר המשתתפים`]
  if (t.training_model !== 'by_attendance' || t.threshold == null || t.rate_low == null || t.rate_high == null) return []
  if (t.rate_mid != null && t.threshold_2 != null) {
    return [
      `עד ${t.threshold - 1} נוכחים: ${nis(t.rate_low)} לאימון`,
      `${t.threshold} עד ${t.threshold_2 - 1} נוכחים: ${nis(t.rate_mid)} לאימון`,
      `${t.threshold_2} נוכחים ומעלה: ${nis(t.rate_high)} לאימון`,
    ]
  }
  return [
    `עד ${t.threshold - 1} נוכחים: ${nis(t.rate_low)} לאימון`,
    `${t.threshold} נוכחים ומעלה: ${nis(t.rate_high)} לאימון`,
  ]
}

/** The pay table in short, for the admin list and the top of the employee's screen. */
export function paySummary(t: AgreementTerms): string[] {
  const out: string[] = []
  if (t.monthly_base) out.push(`בסיס חודשי: ${nis(t.monthly_base)}`)
  const training = trainingLines(t)
  if (training.length === 1) out.push(`אימון: ${training[0]}`)
  else out.push(...training.map((l) => `אימון, ${l}`))
  if (t.gefen_rate) out.push(`בית ספר (גפן): ${nis(t.gefen_rate)} ל־45 דקות, ${nis(t.gefen_rate * 2)} ל־90 דקות. קבוע`)
  if (t.hourly_rate) out.push(`עבודה לפי שעה: ${nis(t.hourly_rate)} לשעה`)
  if (t.travel) out.push(`נסיעות: ${t.travel}`)
  return out
}

function payAnnex(t: AgreementTerms): string[] {
  const out = [
    '1. שכר.',
    '1.1 שכרו של העובד ישולם לו בתשלומים חודשיים, לחשבון הבנק של העובד, לא יאוחר מ-10 ימים לאחר תום החודש שעבורו משולם השכר.',
    '1.2 השכר מחושב כך:',
  ]
  if (t.monthly_base) out.push(`• בסיס חודשי: ${nis(t.monthly_base)}`)
  const training = trainingLines(t)
  if (training.length) out.push('• אימון בסניפי טבע בייק:', ...training.map((l) => `   ${l}`))
  if (t.gefen_rate) {
    out.push(
      `• פעילות בבית ספר (גפן): ${nis(t.gefen_rate)} לכל 45 דקות, ${nis(t.gefen_rate * 2)} ל-90 דקות. תעריף זה קבוע ואינו משתנה, מאחר שהוא נגזר מתקציב הגפן.`,
    )
  }
  if (t.hourly_rate) out.push(`• עבודה אחרת שסוכם שתשולם לפי שעה: ${nis(t.hourly_rate)} לשעה`)
  out.push('1.3 העובד יגיע כ-15 דקות לפני כל אימון או פעילות.')
  if (t.future_training_rate) {
    out.push(
      `1.4 לאחר שהעובד ייקלט בעבודה ויצבור ניסיון, תוכל טבע בייק להעלות את השכר לאימון בסניפיה ל-${nis(t.future_training_rate)}. ההעלאה אינה אוטומטית, והיא תיכנס לתוקף רק מהמועד שיאשר בני להט בכתב. עד אז יחול השכר שבסעיף 1.2.`,
      '1.5 כל שינוי אחר בשכר ייעשה רק בהסכמת הצדדים בכתב.',
    )
  } else {
    out.push('1.4 כל שינוי בשכר ייעשה רק בהסכמת הצדדים בכתב.')
  }
  out.push(
    `2. הוצאות נסיעה. ${t.travel || 'לא סוכם על תשלום נוסף עבור נסיעות מעבר לקבוע בחוק'}.`,
    '3. דמי הבראה. העובד יהיה זכאי לתשלום דמי הבראה.',
    '4. פנסיה. העובד יהיה זכאי להפרשות לפנסיה לאחר 6 חודשי עבודה בטבע בייק. גובה ההפרשות יהיה על פי הקבוע בחוק.',
    '5. חופשה. העובד יהיה זכאי לימי חופשה על פי הקבוע בחוק.',
    '6. דמי מחלה. העובד יהיה זכאי לצבור ימי מחלה על פי הקבוע בחוק.',
    '7. ביטוח. העובד מבוטח תחת פוליסת הביטוח וההגנה הביטוחית של טבע בייק.',
  )
  return out
}

export type AgreementSection = { title: string; items: string[] }

export function agreementSections(t: AgreementTerms, d?: Partial<EmployeeDetails>): AgreementSection[] {
  const address = d?.address?.trim() || BLANK
  const phone = d?.phone?.trim() || BLANK
  const sections: AgreementSection[] = [
    {
      title: 'הצדדים',
      items: [
        `בין: "טבע בייק", בני להט, שכניה, טלפון ${EMPLOYER_PHONE} (להלן: "טבע בייק")`,
        `לבין: ${t.employee_name}, ת.ז. ${d?.id_number?.trim() || BLANK}, כתובת: ${address}, טלפון ${phone} (להלן: "העובד")`,
      ],
    },
    {
      title: 'תנאי ההעסקה',
      items: [
        ...PREAMBLE,
        `1. התחלת העבודה. העובד זכאי לתשלום שכר החל מיום ${formatDate(t.start_date)} (תאריך תחילת העבודה בפועל). חוזה זה הינו לתקופה בלתי קצובה, ויעמוד בתוקפו עד להפסקת ההתקשרות לפי סעיף 14.`,
        `2. הגדרת התפקיד. העובד משמש כ${t.role_title} ב${t.branches}. העובד יבצע את כל התפקידים המוטלים עליו, בהתאם להגדרת תפקידו, למטרות טבע בייק ולצרכי הקהילה אותה הוא משרת. העובד מצהיר כי הינו בעל הכושר המקצועי, הידע, הניסיון, המיומנות והיכולת לבצע את מלוא התחייבויותיו על פי החוזה ברמה מקצועית נאותה, בטיב ובאיכות טובים. שיחה חודשית עם רכז, ישיבות צוות, השתלמויות, אירועי מחלקה וטקס סיום, שיחות הורים והגשת מערכי שיעור, ככל שיתקיימו, כלולים במסגרת התשלום, ודמי נסיעה ישולמו בנפרד לכל פגישה.`,
        ...CLAUSES_3_TO_6,
        `7. הצהרה על עיסוק נוסף. העובד מצהיר כי משרה זו, אשר הוא מקבל על עצמו בהתאם לתנאי חוזה זה, הינה משרה נוספת על העיסוק/ים של העובד ב: ${d?.other_occupation?.trim() || BLANK}, ועל כל הנובע מכך.`,
        ...CLAUSES_8_TO_10,
      ],
    },
    { title: 'שכר, הפסקת ההתקשרות וסודיות', items: [...CLAUSES_11_TO_16] },
    {
      title: 'כתובות',
      items: [`17. כתובות. כתובות הצדדים לחוזה זה הן כדלקמן: טבע בייק, שכניה, טלפון ${EMPLOYER_PHONE}. העובד, ${t.employee_name}, ${address}, טלפון ${phone}.`],
    },
    { title: 'נספח: שכר ותנאים', items: payAnnex(t) },
    {
      title: "נספח א': מחנאות, חופשות ופעילויות מיוחדות",
      items: ['כל מחנה וחופשה, וכל יום פעילות במתקן ה-Airbag (קפיצות) או פעילות אחרת שאינה אימון רגיל, יתומחרו בנפרד, וסכום התשלום בגינם ייקבע מראש. השכר עבור אימון רגיל יישאר ללא שינוי.'],
    },
    {
      title: "נספח ב': פעילויות ופרויקטים נוספים",
      items: [
        "פעילויות נוספות ופרויקטים שונים שאינם אימון רגיל ואינם מנויים בנספח א', ושהעובד יתבקש לבצע מעת לעת, יתומחרו בנפרד.",
        'לכל פעילות או פרויקט כאמור ייקבעו מראש ובכתב, לפני תחילת העבודה, מהות הפעילות, מועדיה והתמורה בגינה, בתוספת חתומה נפרדת. תוספת שנחתמה דיגיטלית על ידי שני הצדדים במערכת טבע בייק היא תוספת חתומה לעניין זה. פעילות או פרויקט שלא נקבעה להם תמורה בכתב כאמור לא יחייבו את הצדדים.',
        'השכר עבור אימון רגיל יישאר ללא שינוי, ושאר תנאי ההסכם יחולו גם על פעילויות ופרויקטים אלה.',
      ],
    },
  ]
  if (t.personal_terms.trim()) {
    sections.push({ title: 'תנאים אישיים', items: t.personal_terms.trim().split('\n').map((s) => s.trim()).filter(Boolean) })
  }
  return sections
}

export function agreementText(t: AgreementTerms, d?: Partial<EmployeeDetails>): string {
  return [
    `הסכם העסקה (חוזה עבודה מיוחד)\nטבע בייק – ${t.employee_name}`,
    ...agreementSections(t, d).map((s) => `${s.title}\n\n${s.items.join('\n')}`),
  ].join('\n\n')
}

// ── One activity, one price, agreed in advance (נספח ב') ─────────────────────

/** A price by the number of riders who took part: from `riders` upwards. */
export type PriceTier = { riders: number; amount: number }

export type OfferTerms = {
  employee_name: string
  title: string
  details: string
  start_date: string
  end_date: string
  /** A fixed sum, or null when the price is by tier. */
  amount: number | null
  price_tiers: PriceTier[] | null
}

/** "15 ילדים: 1,200 ₪" per tier; the last one is also the maximum. */
export function tierLines(tiers: PriceTier[]): string[] {
  return tiers.map((t, i) => `${t.riders} ילדים${i === tiers.length - 1 ? ' ומעלה' : ''}: ${nis(t.amount)}${i === tiers.length - 1 && i > 0 ? ' (מקסימום)' : ''}`)
}

/** What a given number of riders pays, or null below the first tier. */
export function tierAmount(tiers: PriceTier[], riders: number): number | null {
  return tiers.filter((t) => t.riders <= riders).at(-1)?.amount ?? null
}

/** Sorted tiers from untrusted input, or null when they are not usable. */
export function parseTiers(raw: unknown): PriceTier[] | null {
  if (!Array.isArray(raw) || !raw.length || raw.length > 30) return null
  const tiers = raw.map((r) => ({ riders: Number(r?.riders), amount: Math.round(Number(r?.amount) * 100) / 100 }))
    .sort((a, b) => a.riders - b.riders)
  const ok = tiers.every((t, i) => Number.isInteger(t.riders) && t.riders > 0 && t.riders <= 1000
    && t.amount > 0 && t.amount <= 100_000 && (i === 0 || t.riders > tiers[i - 1].riders))
  return ok ? tiers : null
}

export function offerText(o: OfferTerms): string {
  return [
    `תוספת להסכם ההעסקה: ${o.title}`,
    `בין "טבע בייק", בני להט, לבין ${o.employee_name}.`,
    `פעילות: ${o.title}`,
    `מועד: ${dateRange(o.start_date, o.end_date)}`,
    ...(o.details.trim() ? [`פירוט: ${o.details.trim()}`] : []),
    ...(o.price_tiers ? [
      'תמורה מוסכמת (ברוטו), סכום כולל עבור הפעילות, בנוסף לשכר הרגיל, לפי מספר הילדים שהשתתפו בפועל:',
      ...tierLines(o.price_tiers),
      `לפחות מ־${o.price_tiers[0].riders} ילדים לא נקבעה כאן תמורה. אם הפעילות תתקיים בכל זאת, התמורה תסוכם בכתב לפניה.`,
    ] : [`תמורה מוסכמת: ${nis(o.amount ?? 0)} (ברוטו), סכום כולל עבור הפעילות, בנוסף לשכר הרגיל.`]),
    'התמורה תשולם יחד עם שכר החודש שבו הסתיימה הפעילות, בכפוף לביצועה. שעות הפעילות לא ישולמו פעם נוספת לפי שעה.',
    'שאר תנאי הסכם ההעסקה חלים גם על פעילות זו.',
  ].join('\n')
}

// ── Checks shared by the forms and the server ────────────────────────────────

/** Israeli ID number check digit. */
export function validIsraeliId(raw: string): boolean {
  const id = raw.replace(/\D/g, '')
  if (id.length < 5 || id.length > 9) return false
  const p = id.padStart(9, '0')
  let sum = 0
  for (let i = 0; i < 9; i++) {
    let n = Number(p[i]) * ((i % 2) + 1)
    if (n > 9) n -= 9
    sum += n
  }
  return sum % 10 === 0
}

export function validYmd(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const t = new Date(s + 'T00:00:00Z')
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === s
}

const str = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max)
/** A non-negative amount, null when left empty, NaN when it is not a number. */
const amount = (v: unknown): number | null => {
  if (v == null || String(v).trim() === '') return null
  const n = Number(v)
  return Number.isFinite(n) && n >= 0 && n <= 100_000 ? Math.round(n * 100) / 100 : NaN
}

export function parseTerms(raw: unknown): { ok: true; terms: AgreementTerms } | { ok: false; error: string } {
  const r = (raw ?? {}) as Record<string, unknown>
  const terms: AgreementTerms = {
    employee_name: str(r.employee_name, 80),
    role_title: str(r.role_title, 80),
    branches: str(r.branches, 200),
    start_date: str(r.start_date, 10),
    training_model: r.training_model === 'by_attendance' ? 'by_attendance' : r.training_model === 'none' ? 'none' : 'flat',
    training_rate: amount(r.training_rate),
    rate_low: amount(r.rate_low),
    rate_mid: amount(r.rate_mid),
    rate_high: amount(r.rate_high),
    threshold: amount(r.threshold),
    threshold_2: amount(r.threshold_2),
    gefen_rate: amount(r.gefen_rate),
    hourly_rate: amount(r.hourly_rate),
    monthly_base: amount(r.monthly_base),
    travel: str(r.travel, 200).replace(/\.$/, ''),
    future_training_rate: amount(r.future_training_rate),
    personal_terms: str(r.personal_terms, 6000),
  }
  if (Object.values(terms).some((v) => typeof v === 'number' && Number.isNaN(v))) return { ok: false, error: 'אחד הסכומים אינו תקין' }
  if (terms.employee_name.length < 2) return { ok: false, error: 'חסר שם העובד' }
  if (!terms.role_title || !terms.branches) return { ok: false, error: 'חסרים תפקיד או סניפים' }
  if (!validYmd(terms.start_date)) return { ok: false, error: 'חסר תאריך תחילת עבודה' }
  if (terms.training_model === 'flat' && !terms.training_rate) return { ok: false, error: 'חסר שכר לאימון' }
  if (terms.training_model === 'by_attendance') {
    if (!trainingLines(terms).length) return { ok: false, error: 'חסרות מדרגות השכר לאימון' }
    if ((terms.rate_mid == null) !== (terms.threshold_2 == null)) return { ok: false, error: 'למדרגה האמצעית צריך גם סכום וגם מספר נוכחים' }
    if (terms.threshold_2 != null && terms.threshold_2 <= (terms.threshold ?? 0)) return { ok: false, error: 'מדרגות הנוכחים לא בסדר עולה' }
  }
  if (!paySummary({ ...terms, travel: '' }).length) return { ok: false, error: 'לא הוגדר שום שכר' }
  return { ok: true, terms }
}
