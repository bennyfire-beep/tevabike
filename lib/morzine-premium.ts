// Morzine for adults (the "premium" week). The row in `trips` holds the dates
// and what is included; the two prices are the ones the registration form
// charges, so the form, its API, the public page and the bots quote one number.
export const PREMIUM_SLUG = 'morzine-2027-premium'
export const PREMIUM_PATH = '/morzine-adults'
export const NO_TRANSFER_PRICE = 1290
export const WITH_TRANSFER_PRICE = 1390
export const PREMIUM_CONTACT = { phone: '052-5708084', whatsapp: 'https://wa.me/972525708084?text=' + encodeURIComponent('היי, אשמח להצטרף למורזין VIP 2027. אני שולח/ת כאן סרטון רכיבה שלי.') }

export const PREMIUM_NAME = 'מורזין VIP 2027'
export const PREMIUM_LEVEL = 'הטיול פתוח לכולם, וההרשמה היא אחרי התאמת רמת הרכיבה. עוד לא רכבתם איתנו? שלחו לפני ההרשמה סרטון קצר שלכם רוכבים בשטח, כדי שנכיר את הרמה ואת הסגנון שלכם. מי שאנחנו כבר מכירים לא צריך לשלוח סרטון.'

export const PREMIUM_COLUMNS =
  'title, trip_start, trip_end, riding_days, deposit_ils, includes, chalet_name, show_chalet_name, chalet_description'

export type PremiumTrip = {
  title: string; trip_start: string; trip_end: string; riding_days: number; deposit_ils: number
  includes: string[] | null; chalet_name: string | null; show_chalet_name: boolean; chalet_description: string | null
}

const dmy = (iso: string) => iso.split('-').reverse().map(Number).join('.')
export const premiumDates = (t: PremiumTrip) => `${dmy(t.trip_start)}–${dmy(t.trip_end)}`

/** What is included, without the chalet's name (kept private) and without the transfer (priced apart). */
export function premiumIncludes(t: PremiumTrip): string[] {
  return (t.includes ?? [])
    .filter((x) => !x.startsWith('הסעה'))
    .map((x) => (t.chalet_name && !t.show_chalet_name ? x.replace(`ב־${t.chalet_name}`, 'בשאלה פרטי').replace(t.chalet_name, 'השאלה') : x))
}

export function premiumText(t: PremiumTrip, siteUrl: string): string {
  return [
    `${PREMIUM_NAME} (פרימיום), שבוע רכיבה למבוגרים במורזין (Morzine), צרפת: ${premiumDates(t)}, ${t.riding_days} ימי רכיבה.`,
    `מחיר לרוכב: €${NO_TRANSFER_PRICE.toLocaleString('en-US')} בהגעה עצמאית, וזו האפשרות שאנחנו ממליצים עליה. מי שמעדיף הסעה: €${WITH_TRANSFER_PRICE.toLocaleString('en-US')} כולל הסעה ממילאנו (מלפנסה) למורזין, הלוך וחזור. מקדמה ₪${Number(t.deposit_ils)}. טיסה לא כלולה.`,
    `כולל: ${premiumIncludes(t).join('; ')}.`,
    PREMIUM_LEVEL,
    `פרטים: ${siteUrl}${PREMIUM_PATH}. סרטון, בדיקת מקום והרשמה בוואטסאפ: ${PREMIUM_CONTACT.phone}.`,
  ].join('\n')
}
