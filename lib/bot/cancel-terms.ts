// Teva Bike's published cancellation terms, word for word, for the bot to read
// out. The bot never cancels, never promises a refund and never explains a term
// in its own words: every cancellation goes to Tal (Benny, 30.12.2026, until
// further notice). scripts/check-cancel-terms.mjs stops the build when a line
// here is no longer written in its page.
import { HELP_CONTACT } from '@/lib/register-bot'

export type TermsOf = 'club' | 'darom' | 'morzine-youth'

export const CANCEL_TERMS: Record<TermsOf, { source: string; name: string; lines: string[]; kids?: string[]; adults?: string[] }> = {
  club: {
    source: 'app/terms/page.tsx', name: 'חוג',
    lines: [
      'ביטול המנוי מחייב הודעה מראש של לפחות 14 יום לפני מועד הביטול המבוקש.',
      'במהלך 14 ימי ההודעה המוקדמת המנוי יישאר פעיל והחיוב יחול בהתאם.',
      'הודעת ביטול רטרואקטיבית לא תתקבל ולא יינתן בגינה החזר כספי.',
    ],
    kids: [
      'ניתן למסור הודעת ביטול עד ליום 28.2.2027, בכפוף לתקופת ההודעה המוקדמת של 14 יום.',
      'החל מיום 1.3.2027 לא ניתן למסור בקשה לביטול המנוי, והמנוי יימשך עד לסיום שנת הפעילות ביום 20.6.2027, בהתאם לתנאי המנוי.',
    ],
    adults: ['ניתן לבטל את המנוי לאורך כל השנה, בכפוף להודעה מוקדמת של 14 יום.'],
  },
  darom: {
    source: 'app/darom-2027/page.tsx', name: 'טיול הדרום',
    lines: [
      'ביטול לפי חוק הגנת הצרכן (עסקת מכר מרחוק של שירותי תיירות): אפשר לבטל תוך 14 יום מההרשמה, אם נשארו לפחות 7 ימים שאינם ימי מנוחה עד הטיול, בדמי ביטול של 5% מהמחיר או 100 ₪, הנמוך מביניהם. כשזכות זו חלה, היא גוברת על המדרגות שלמטה.',
      '21 יום ומעלה לפני הטיול: דמי טיפול 100 ₪',
      '8–20 יום לפני הטיול: 40% מהמחיר',
      '7 ימים או פחות לפני הטיול: 100%, ללא החזר',
    ],
  },
  'morzine-youth': {
    source: 'app/morzine-2027/page.tsx', name: 'מורזין נוער',
    lines: [
      'מ-64 ועד 49 ימים לפני מועד היציאה — 50% מעלות החבילה לנוסע',
      'מ-48 ועד 29 ימים לפני מועד היציאה — 65% מעלות החבילה לנוסע',
      'מ-28 ועד 15 ימים לפני מועד היציאה — 75% מעלות החבילה לנוסע',
      'מ-14 ועד 8 ימים לפני מועד היציאה — 85% מעלות החבילה לנוסע',
      'מ-7 ימים לפני מועד היציאה ועד ליום היציאה — 100% מעלות החבילה לנוסע',
      'בשל הנסיבות הביטחוניות בישראל ואפשרות ביטול מיידית של מרכיבי חבילת הנופש על-ידי הספקים עמם טבע בייק מתקשרת, יחולו דמי הביטול הבאים:',
      'ממועד ההזמנה ועד 38 יום לפני מועד היציאה — 70% מעלות החבילה לנוסע',
      'מ-37 ועד 8 ימים לפני מועד היציאה — 85% מעלות החבילה לנוסע',
    ],
  },
}

export const CANCEL = /(^|[\s,])(ו|ש)?(לבטל|לבטול|ביטול|הביטול|מבטלים|מבטל|מבטלת|בטלו|תבטל|תבטלי|תבטלו|ביטלתי|תחזירו|החזר|ההחזר|להחזיר לי|זיכוי|תזכו|לפרוש|להפסיק את ה?(חוג|מנוי))(?![\u05D0-\u05EA])/

const TAL = `אני לא יכול לבטל בעצמי. לביטול פונים לטל ברקן, ${HELP_CONTACT.split(', ')[1]}.`
const list = (l: string[]) => l.map((x) => `• ${x}`).join('\n')

/** The answer to a request to cancel. `ask` means: we still do not know what is being cancelled. */
export function cancelAnswer(q: string): { text: string; ask?: true } {
  const read = (of: TermsOf, extra: string[] = []) => `אלה תנאי הביטול של ${CANCEL_TERMS[of].name}, כמו שהם כתובים באתר:\n${list([...CANCEL_TERMS[of].lines, ...extra])}\n\n${TAL}`
  if (/דרום/.test(q)) return { text: read('darom') }
  if (/מורזין/.test(q) && /נוער|ילד|הבן|הבת|בני|בתי/.test(q)) return { text: read('morzine-youth') }
  if (/חוג|מנוי|אימו[ןנ]/.test(q)) {
    const c = CANCEL_TERMS.club
    const adults = /מבוגר|נשים|שלי$|אני/.test(q) && !/ילד|נוער|הבן|הבת|בני|בתי/.test(q) && /מבוגר|נשים/.test(q)
    const kids = /ילד|נוער|הבן|הבת|בני|בתי/.test(q)
    return { text: read('club', [
      ...(adults ? [] : c.kids!.map((x) => `ילדים ונוער: ${x}`)),
      ...(kids ? [] : c.adults!.map((x) => `מבוגרים: ${x}`)),
    ]) }
  }
  if (/מורזין|premium|פרימיום|vip/i.test(q)) return { text: `תנאי הביטול של הטיול כתובים בעמוד שלו באתר. ${TAL}` }
  if (/open.?session|אופן.?סשן|המבורגר|שישי|sleep|סליפ|קורס|טיול|מחנה/i.test(q)) return { text: `לפעילות הזאת לא מצאתי באתר תנאי ביטול כתובים, אז אני לא אנחש. ${TAL}` }
  return { ask: true, text: `${TAL} אני יכול להקריא לכם את תנאי הביטול. מה תרצו לבטל: חוג, טיול או פעילות אחרת?` }
}
