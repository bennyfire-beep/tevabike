// Events that have their own registration page on the site, for /calendar.
// Dates, hours and open/closed come from the same files (and the trips table)
// the pages themselves use, so a new date there reaches the calendar by itself.
//
// Events the staff add at /admin/coordinator/calendar keep their own link
// (site_calendar_events.link). When such a row is the same event as one here, it
// stays as the staff wrote it and only gets what is missing: the link, the hours.
// So the row decides the date: moving it at /admin/coordinator/calendar moves the
// event on /calendar, on the home page and in people's own calendars
// (lib/calendar-feed.ts). The registration page keeps its own date in its file.
import { CALENDAR_LINK, parseDay, type Audience, type CalendarEvent, type CalendarEventType, type CalendarItem, type ActivityIconName } from '@/lib/calendar-events'
import * as openSession from '@/lib/open-session'
import * as sleepRide from '@/lib/sleep-ride-2027'
import * as darom from '@/lib/darom-2027'
import * as course from '@/lib/instructors-course'
import * as shuttles from '@/lib/hakpatzot'
import { PREMIUM_NAME, PREMIUM_PATH } from '@/lib/morzine-premium'
import { YOUTH_OPTION_LIST } from '@/lib/morzine-youth'
import { SESSIONS } from '@/lib/ride-sessions'

/** `name` is the part of the title that also stands in the staff's row, to know the row after it has moved. */
type SiteEvent = CalendarItem & { name: string }

type More = { name?: string; cta?: string; place?: string; hours?: readonly [string, string] }

function event(
  key: string, start: string, end: string | null, type: CalendarEventType, audience: Audience,
  title: string, note: string, link: string, image: string | null, icon: ActivityIconName, more: More = {},
): SiteEvent {
  return {
    id: `site-${key}`, uid: `site-${key}`, start_date: start, end_date: end === start ? null : end, type, audience, title, note, link, image, icon,
    name: more.name ?? title, cta: more.cta, place: more.place, start_time: more.hours?.[0], end_time: more.hours?.[1],
  }
}

/** "8:00–12:00" → ['08:00', '12:00']. Any other text gives no hours. */
function hoursOf(label: string): [string, string] | undefined {
  const m = label.match(/^(\d{1,2}:\d{2})\s*[–-]\s*(\d{1,2}:\d{2})$/)
  return m ? [m[1].padStart(5, '0'), m[2].padStart(5, '0')] : undefined
}

/** Events with an open registration page that have not ended yet. `premium` is the open Morzine VIP row in `trips`. */
export function siteEvents(premium: { trip_start: string; trip_end: string } | null, today: string): SiteEvent[] {
  const list: SiteEvent[] = []

  if (openSession.REGISTRATION_OPEN) list.push(event(
    // Monthly: next month's session is another event, not this one moved.
    `open-session-${openSession.EDITION}`, openSession.EDITION, null, 'other', 'all', openSession.TITLE,
    `${openSession.START}–${openSession.END}, ${openSession.PLACE}`, `${openSession.PAGE_PATH}#register`, openSession.FLYER, 'burger',
    { name: 'Open Session', place: openSession.PLACE, hours: [openSession.START, openSession.END] },
  ))

  list.push(event(
    'instructors-course', course.COURSE_START, course.COURSE_END, 'other', 'adults', 'קורס מדריכי רכיבה טכנית',
    `${course.COURSE_LOCATION}, בשיתוף מכללת משגב`, '/instructors-course#course-form', '/events/instructors-course-thumb.jpg', 'course',
    { name: 'קורס מדריכי רכיבה', place: course.COURSE_LOCATION },
  ))

  if (sleepRide.REGISTRATION_OPEN) list.push(event(
    'sleep-ride', sleepRide.CAMP_START_DATE, sleepRide.CAMP_END_DATE, 'camp', 'kids', `מחנה ${sleepRide.CAMP_TITLE}`,
    `לינה במועדון, ${sleepRide.CAMP_PLACE}`, `${sleepRide.PAGE_PATH}#register`, sleepRide.FLYER, 'tent',
    { name: sleepRide.CAMP_TITLE, place: sleepRide.CAMP_PLACE, hours: [sleepRide.DAYS[0].slots[0].from, sleepRide.DAYS[1].slots[sleepRide.DAYS[1].slots.length - 1].from] },
  ))

  if (darom.REGISTRATION_OPEN) list.push(event(
    'darom', darom.TRIP_START, darom.TRIP_END, 'camp', 'adults', `${darom.TRIP_TITLE} למבוגרים`,
    'שלושה ימי רכיבה במדבר, לינה ביהל', '/darom-2027#register', '/trips/darom-2027-v4.jpg', 'desert', { name: darom.TRIP_TITLE },
  ))

  const starts = YOUTH_OPTION_LIST.map((o) => o.start).sort()
  const ends = YOUTH_OPTION_LIST.map((o) => o.end).sort()
  list.push(event(
    'morzine-youth', starts[0], ends[ends.length - 1], 'camp', 'kids', 'מורזין נוער 2027',
    YOUTH_OPTION_LIST.map((o) => `${o.title}: עד ${parseDay(o.end).getDate()}.${parseDay(o.end).getMonth() + 1}`).join(' · '),
    '/morzine-2027#register', '/events/morzine-youth-thumb.jpg', 'alps', { name: 'מורזין נוער' },
  ))

  // Joining starts with a riding video on WhatsApp, not with a form.
  if (premium) list.push(event(
    'morzine-vip', premium.trip_start, premium.trip_end, 'camp', 'adults', PREMIUM_NAME,
    'שבוע רכיבה למבוגרים באלפים הצרפתיים', PREMIUM_PATH, '/events/morzine-vip-thumb.jpg', 'vip', { name: 'מורזין VIP', cta: 'לפרטים והצטרפות' },
  ))

  if (!shuttles.REGISTRATION_CLOSED) for (const d of shuttles.DATES) list.push(event(
    `hakpatzot-${d.value}`, d.value, null, 'other', 'kids', `הקפצות ${shuttles.LOCATION}`,
    `${shuttles.HOURS}, מפגש ב${shuttles.MEETING_POINT}`, '/hakpatzot', null, 'van', { place: shuttles.MEETING_POINT, hours: hoursOf(shuttles.HOURS) },
  ))

  for (const s of SESSIONS) list.push(event(
    `ride-${s.slug}`, s.date, null, 'camp', 'all', `טיול רכיבה: ${s.title}`,
    `${s.hours}, מפגש ב${s.meetingPoint}`, `/rides/${s.slug}`, s.image, 'bike', { place: s.meetingPoint, hours: hoursOf(s.hours) },
  ))

  return list.filter((e) => (e.end_date ?? e.start_date) >= today)
}

const lastDay = (e: Pick<CalendarEvent, 'start_date' | 'end_date'>) => e.end_date ?? e.start_date
const pathOf = (link: string | null | undefined) => link?.replace(/[?#].*$/, '')

/**
 * Which site event each row is. First by dates and type. A row that has been moved
 * no longer has them, so then by its registration page or its name, among the
 * rows still to come, and only when exactly one row fits.
 */
function pairRows(rows: CalendarEvent[], events: SiteEvent[], today: string) {
  const pairs = new Map<CalendarEvent, SiteEvent>()
  const moved: SiteEvent[] = []
  for (const e of events) {
    const row = rows.find((r) => !pairs.has(r) && r.start_date === e.start_date && r.type === e.type && lastDay(r) === lastDay(e))
    if (row) pairs.set(row, e)
    else moved.push(e)
  }
  for (const e of moved) {
    const fit = rows.filter((r) => !pairs.has(r) && lastDay(r) >= today && r.type !== 'closed' && r.type !== 'holiday' &&
      (r.link ? pathOf(r.link) === pathOf(e.link) : r.title.includes(e.name)))
    if (fit.length === 1) pairs.set(fit[0], e)
  }
  return pairs
}

/** The staff's rows and the site's events as one list, each event once. */
export function mergeCalendar(rows: CalendarEvent[], events: SiteEvent[], today: string): CalendarItem[] {
  const pairs = pairRows(rows, events, today)
  const paired = new Set(pairs.values())
  const merged = rows.map((row): CalendarItem => {
    const own = row.link && CALENDAR_LINK.test(row.link) ? row.link : null
    const site = pairs.get(row)
    if (!site) return { ...row, link: own }
    return {
      ...site, ...row, link: own ?? site.link, audience: row.audience ?? site.audience,
      // The button says it now.
      note: row.note?.replace(/[\s·]*פרטים והרשמה באתר\s*$/, '') || site.note,
    }
  })
  return [...merged, ...events.filter((e) => !paired.has(e))].sort((a, b) => a.start_date.localeCompare(b.start_date))
}
