// /schools — "טבע בייק בבית הספר" (Gefen programme for schools).
// Everything a principal / inclusion coordinator / counsellor sees that is a
// fact rather than copy lives here, so it is updated in one place.

/** Gefen catalogue number of the programme. */
export const SCHOOLS_GEFEN_PROGRAM = '28999'

/** Max riders per group — shown on the page. Change here only. */
export const SCHOOLS_MAX_GROUP = 15

/** Hero image. Drop the file at public/schools-banner.png; until it exists the
 *  page shows a placeholder (checked at build time in app/schools/page.tsx). */
export const SCHOOLS_BANNER = '/schools-banner.png'

/** Same number as the site's floating WhatsApp button (app/page.tsx). */
export const SCHOOLS_WHATSAPP_URL =
  'https://wa.me/972584708084?text=' +
  encodeURIComponent('היי, אני מבית ספר ומעוניין/ת לשמוע על תוכנית הרכיבה (גפ"ן 28999)')

/** Suggestions for the form's "תפקיד" field — free text is still allowed. */
export const SCHOOLS_ROLE_SUGGESTIONS = [
  'מנהל/ת בית ספר',
  'רכז/ת הכלה והשתלבות',
  'יועץ/ת',
  'רכז/ת חברתי/ת',
  'מחנך/ת',
]
