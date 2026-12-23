// The one cancellation wording for every activity, shown on the pages
// (components/CancellationTerms) and in the confirmation emails, so the two
// can never disagree. Source: חוק הגנת הצרכן, סעיפים 14ג, 14ג1 ו-14ה.
//
//   leisure  — נופש ובילוי (camps, rides, shuttles): the right ends when fewer
//              than 7 days that are not rest days are left (14ג(ד)(2)).
//   one-time — any other one-time service (workshop, course): at least 2 days
//              that are not rest days must be left (14ג(ג)(2)).
//
// `extra` is the activity's own policy for whoever cancels after the legal
// right has ended. It may only add to the legal right, never replace it.

export const CANCEL_PATH = '/cancel'
export const CANCEL_PHONE = '052-5708084'
export const CANCEL_EMAIL = 'bennyfire@gmail.com'

/** What the /cancel form can cancel. Store orders go to /shop/cancel. */
export const CANCEL_ACTIVITIES = [
  'חוג או מנוי', 'מחנה', 'טיול או רכיבה', 'יום הקפצות', 'Open Session', 'סדנה או סשן איירבג',
  'קורס מדריכים', 'השכרת אופניים', 'אחר',
]

export type ActivityKind ='leisure' | 'one-time'

const NOTICE: Record<ActivityKind, string> = {
  leisure: '7 ימים שאינם ימי מנוחה',
  'one-time': 'יומיים שאינם ימי מנוחה',
}

/** `until` completes "עד ..." — e.g. "תחילת המחנה". */
export function cancellationTerms(kind: ActivityKind, until: string): string[] {
  return [
    `אפשר לבטל תוך 14 יום מההרשמה, או מהיום שבו קיבלתם מאיתנו מסמך עם פרטי העסקה, לפי המאוחר מביניהם. צריך שיישארו לפחות ${NOTICE[kind]} עד ${until}.`,
    'דמי הביטול הם 5% מהמחיר או 100 ₪, הנמוך מביניהם. אם הביטול הוא בגלל שהפעילות לא התקיימה, או לא הייתה כמו שהובטח, לא ניקח דמי ביטול.',
    'את הכסף נחזיר תוך 14 יום מהיום שבו קיבלנו את הודעת הביטול.',
    `לאדם עם מוגבלות, לבני 65 ומעלה ולעולים חדשים (עד 5 שנים מקבלת תעודת העולה) יש 4 חודשים לבטל במקום 14 יום, אם העסקה כללה שיחה איתנו, גם בהודעות. גם כאן צריך שיישארו לפחות ${NOTICE[kind]}.`,
  ]
}

export const LEGAL_BASIS = 'לפי חוק הגנת הצרכן, סעיפים 14ג, 14ג1 ו-14ה.'
export const EXTRA_TITLE = 'אם זמן הביטול לפי החוק כבר עבר:'
export const EXTRA_NOTE = 'כשיש זכות ביטול לפי החוק, היא קודמת לשורות האלה.'

// The activities' own policies, as published before the wording was unified.
export const CAMP_EXTRA = ['ביטול עד 14 יום לפני תחילת המחנה: החזר של 50%', 'ביטול פחות מ־3 ימים לפני: ללא החזר']
export const CAMP_HANUKKAH_EXTRA = ['ביטול עד 14 יום לפני תחילת המחנה: החזר של 50%', 'ביטול פחות מ־7 ימים לפני: ללא החזר']
export const CAMP_MISGAV_EXTRA = ['אפשר לבטל עד 3 ימים לפני יום הפעילות']
export const WORKSHOP_EXTRA = ['ביטול עד 14 יום לפני הסשן: החזר של 50%', 'ביטול פחות מ־3 ימים לפני: ללא החזר']

/** The same wording for a confirmation email. */
export function cancellationHtml(kind: ActivityKind, until: string, extra: string[] = []): string {
  const p = (t: string) => `<p style="margin:0 0 8px">${t}</p>`
  return [
    ...cancellationTerms(kind, until).map(p),
    extra.length
      ? `${p(`<b>${EXTRA_TITLE}</b>`)}<ul style="margin:0 0 8px;padding-right:20px">${extra.map((t) => `<li>${t}</li>`).join('')}</ul>${p(EXTRA_NOTE)}`
      : '',
    p(`לביטול: <a href="https://www.tevabike.com${CANCEL_PATH}">טופס ביטול עסקה</a>, טלפון ${CANCEL_PHONE} או מייל ${CANCEL_EMAIL}.`),
    p(LEGAL_BASIS),
  ].join('')
}
