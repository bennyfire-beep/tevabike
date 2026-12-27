// Club classes: branches, schedules, tracks and monthly prices. One source for
// the /register form and the registration bot (lib/register-bot.ts), so the
// price the bot charges is the price the form shows.
import { HAIFA_AGES, HAIFA_BRANCH, HAIFA_DAY_LABEL, HAIFA_TIME } from '@/lib/haifa'

export const MATNAS_URL = 'https://hugim.eprmuni.co.il/class-search-results?municipalityCode=41&classes=2181'

// חוגי ילדים ונוער — כל הסניפים הפעילים.
export const BRANCHES = [
  { value: 'משגב', label: 'משגב', day: 'ראשון וחמישי 15:30–17:00' },
  { value: 'ביריה', label: 'ביריה', day: 'שני ורביעי 16:00–17:15' },
  { value: 'מטה אשר', label: 'מטה אשר', day: 'שלישי', external: true },
  { value: 'פרוד-אמירים', label: 'פרוד-אמירים', day: 'רביעי 15:45–17:00' },
  { value: 'צורית-גילון', label: 'צורית-גילון', day: 'שלישי 14:45–15:45' },
  { value: HAIFA_BRANCH, label: 'חיפה 🆕', day: `${HAIFA_DAY_LABEL} ${HAIFA_TIME} · גילאי ${HAIFA_AGES}` },
  { value: 'אחר', label: 'אחר', day: '' },
]

// חוג בית-ספרי חד-מסלולי — יום, מחיר ומדריך קבועים, אין בחירת מסלול/יום.
export const GILON_BRANCH = 'צורית-גילון'
export const GILON_PRICE = 270
export const GILON_DAY_INDEX = '2' // שלישי (0=ראשון..6=שבת), תואם ל-groups.days_of_week/DAY_LABEL בשרת
export const GILON_INSTRUCTOR = 'ארז דגן'

// פרוד-אמירים — כמו גילון: יום רביעי ומחיר קבוע, אין בחירת מסלול/יום.
export const PAROD_BRANCH = 'פרוד-אמירים'
export const PAROD_PRICE = 270
export const PAROD_DAY_INDEX = '3'

export const BIRIYA_BRANCH = 'ביריה'

// מבוגרים — כרגע פעיל רק משגב (ביריה, מטה אשר ופרוד-אמירים הן חוגי ילדים/נוער
// בלבד ולא רלוונטיות למבוגרים). לוח הזמנים המלא מוצג בנפרד, ב-MISGAV_ADULT_SESSIONS.
export const ADULT_BRANCHES = [
  { value: 'משגב', label: 'משגב', day: '' },
  { value: 'אחר', label: 'אחר', day: '' },
]

// פירוט האימונים במשגב למבוגרים — הנרשם בוחר אימון אחד מתוך החמישה (radio
// יחיד). dayIndex (0=ראשון..4=חמישי) נשמר בשדה chosen_day הקיים — אותו שדה
// שכבר משמש למסלול "פעם בשבוע" של ילדים — ומגיע במייל האישור דרך DAY_LABEL
// שם, בלי צורך בעמודה נוספת. sent as class_type so the coordinator screen
// (which already renders class_type next to the branch) shows which session.
export const MISGAV_ADULT_SESSIONS = [
  { dayIndex: 0, day: "יום א'", type: 'טכני', time: '6:30–8:00' },
  { dayIndex: 1, day: "יום ב'", type: 'כושר ואושר', time: '6:00–7:15' },
  { dayIndex: 2, day: "יום ג'", type: 'כושר נשים', time: '6:00–7:15' },
  { dayIndex: 3, day: "יום ד'", type: 'חשמלי טכני', time: '6:00–7:15' },
  { dayIndex: 4, day: "יום ה'", type: 'נשים טכני', time: '6:00–7:15' },
]

// Summer 2026 tracks. Friday (יומועדון) is cancelled, so the only remaining
// membership_plan value is 'center' — the track is what varies now.
export const TRACKS = [
  {
    value: 'once_weekly',
    title: 'פעם בשבוע',
    price: 300,
    desc: 'אימון קבוע אחד בשבוע — בוחרים ראשון או חמישי',
  },
  {
    value: 'twice_weekly',
    title: 'פעמיים בשבוע',
    price: 550,
    desc: 'ראשון וגם חמישי — אימון כפול בשבוע',
    best: true,
  },
]

// 0 = Sunday .. 6 = Saturday, matching groups.days_of_week in Supabase.
export const TRACK_DAYS = [
  { value: '0', label: "יום ראשון" },
  { value: '4', label: "יום חמישי" },
]

const BIRIYA_TRACK_DAYS = [
  { value: '1', label: 'יום שני' },
  { value: '3', label: 'יום רביעי' },
]

/** The two training days of a kids branch with the once/twice weekly tracks (same prices in both). */
export const trackDays = (branch: string | undefined) => (branch === BIRIYA_BRANCH ? BIRIYA_TRACK_DAYS : TRACK_DAYS)

export function trackDesc(track: (typeof TRACKS)[number], branch: string | undefined): string {
  if (branch !== BIRIYA_BRANCH) return track.desc
  return track.value === 'once_weekly' ? 'אימון קבוע אחד בשבוע — בוחרים שני או רביעי' : 'שני וגם רביעי — אימון כפול בשבוע'
}

// מחיר חודשי למבוגרים במשגב (מסלול אחד לכל האימונים).
export const ADULT_PRICE = 300
