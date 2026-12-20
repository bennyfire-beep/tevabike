// Haifa kids enduro group (ages 8–11) — new branch, winter 2026 campaign.
// Single fixed track (like צורית-גילון): one weekly session, fixed price.
// Opens around January 2027, only if 8 kids register (Benny, 20.12.2026).

export const HAIFA_BRANCH = 'חיפה'
export const HAIFA_AGES = '8–11'
export const HAIFA_PRICE = 300 // ₪ per month
export const HAIFA_DAY_LABEL = 'שני'
export const HAIFA_DAY_INDEX = '1' // 0=ראשון..6=שבת, matches groups.days_of_week
export const HAIFA_TIME = '16:00–17:30'
export const HAIFA_MEETING_POINT = 'פארק חסידי אומות העולם, רמת אלון'
export const HAIFA_GEAR = ['אופניים תקינים', 'קסדה', 'בקבוק מים'] as const
export const HAIFA_RATIO = 'עד 8 ילדים למדריך'
export const HAIFA_OPENING = 'סביב ינואר 2027, במידה ויהיו 8 ילדים'
export const HAIFA_COORDINATOR = 'טל ברקן'
export const HAIFA_PHONE = '050-535-8071'
// Pre-filled "חיפה" so the conversation is tagged from the first message.
export const HAIFA_WHATSAPP_URL = `https://wa.me/972505358071?text=${encodeURIComponent('חיפה')}`
export const HAIFA_REGISTER_URL = `/register?type=kids&branch=${encodeURIComponent(HAIFA_BRANCH)}`
