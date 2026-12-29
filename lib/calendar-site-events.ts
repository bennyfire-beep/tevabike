// Events that have their own registration page on the site, for /calendar.
// Dates, hours and open/closed come from the same files (and the trips table)
// the pages themselves use, so a new date there reaches the calendar by itself.
//
// Events the staff add at /admin/coordinator/calendar keep their own link
// (site_calendar_events.link). When such a row is the same event as one here
// (same dates and type), it stays as the staff wrote it and only gets the link.
import { CALENDAR_LINK, parseDay, type CalendarEvent, type CalendarEventType, type CalendarItem, type ActivityIconName } from '@/lib/calendar-events'
import * as openSession from '@/lib/open-session'
import * as sleepRide from '@/lib/sleep-ride-2027'
import * as darom from '@/lib/darom-2027'
import * as course from '@/lib/instructors-course'
import * as shuttles from '@/lib/hakpatzot'
import { PREMIUM_NAME, PREMIUM_PATH } from '@/lib/morzine-premium'
import { YOUTH_OPTION_LIST } from '@/lib/morzine-youth'
import { SESSIONS } from '@/lib/ride-sessions'

function event(
  key: string, start: string, end: string | null, type: CalendarEventType,
  title: string, note: string, link: string, image: string | null, icon: ActivityIconName, cta?: string,
): CalendarItem {
  return { id: `site-${key}`, start_date: start, end_date: end === start ? null : end, type, title, note, link, image, icon, cta }
}

/** Events with an open registration page that have not ended yet. `premium` is the open Morzine VIP row in `trips`. */
export function siteEvents(premium: { trip_start: string; trip_end: string } | null, today: string): CalendarItem[] {
  const list: CalendarItem[] = []

  if (openSession.REGISTRATION_OPEN) list.push(event(
    'open-session', openSession.EDITION, null, 'other', openSession.TITLE,
    `${openSession.START}–${openSession.END}, ${openSession.PLACE}`, `${openSession.PAGE_PATH}#register`, openSession.FLYER, 'burger',
  ))

  list.push(event(
    'instructors-course', course.COURSE_START, course.COURSE_END, 'other', 'קורס מדריכי רכיבה טכנית',
    `${course.COURSE_LOCATION}, בשיתוף מכללת משגב`, '/instructors-course#course-form', '/events/instructors-course-thumb.jpg', 'course',
  ))

  if (sleepRide.REGISTRATION_OPEN) list.push(event(
    'sleep-ride', sleepRide.CAMP_START_DATE, sleepRide.CAMP_END_DATE, 'camp', `מחנה ${sleepRide.CAMP_TITLE}`,
    `לינה במועדון, ${sleepRide.CAMP_PLACE}`, `${sleepRide.PAGE_PATH}#register`, sleepRide.FLYER, 'tent',
  ))

  if (darom.REGISTRATION_OPEN) list.push(event(
    'darom', darom.TRIP_START, darom.TRIP_END, 'camp', `${darom.TRIP_TITLE} למבוגרים`,
    'שלושה ימי רכיבה במדבר, לינה ביהל', '/darom-2027#register', '/trips/darom-2027-v4.jpg', 'desert',
  ))

  const starts = YOUTH_OPTION_LIST.map((o) => o.start).sort()
  const ends = YOUTH_OPTION_LIST.map((o) => o.end).sort()
  list.push(event(
    'morzine-youth', starts[0], ends[ends.length - 1], 'camp', 'מורזין נוער 2027',
    YOUTH_OPTION_LIST.map((o) => `${o.title}: עד ${parseDay(o.end).getDate()}.${parseDay(o.end).getMonth() + 1}`).join(' · '),
    '/morzine-2027#register', '/events/morzine-youth-thumb.jpg', 'alps',
  ))

  // Joining starts with a riding video on WhatsApp, not with a form.
  if (premium) list.push(event(
    'morzine-vip', premium.trip_start, premium.trip_end, 'camp', PREMIUM_NAME,
    'שבוע רכיבה למבוגרים באלפים הצרפתיים', PREMIUM_PATH, '/events/morzine-vip-thumb.jpg', 'vip', 'לפרטים והצטרפות',
  ))

  if (!shuttles.REGISTRATION_CLOSED) for (const d of shuttles.DATES) list.push(event(
    `hakpatzot-${d.value}`, d.value, null, 'other', `הקפצות ${shuttles.LOCATION}`,
    `${shuttles.HOURS}, מפגש ב${shuttles.MEETING_POINT}`, '/hakpatzot', null, 'van',
  ))

  for (const s of SESSIONS) list.push(event(
    `ride-${s.slug}`, s.date, null, 'camp', `טיול רכיבה: ${s.title}`,
    `${s.hours}, מפגש ב${s.meetingPoint}`, `/rides/${s.slug}`, s.image, 'bike',
  ))

  return list.filter((e) => (e.end_date ?? e.start_date) >= today)
}

/** The staff's rows and the site's events as one list, each event once. */
export function mergeCalendar(rows: CalendarEvent[], events: CalendarItem[]): CalendarItem[] {
  const left = [...events]
  const merged = rows.map((row): CalendarItem => {
    const own = row.link && CALENDAR_LINK.test(row.link) ? row.link : null
    const i = left.findIndex((e) =>
      e.start_date === row.start_date && e.type === row.type && (e.end_date ?? e.start_date) === (row.end_date ?? row.start_date))
    if (i === -1) return { ...row, link: own }
    const [site] = left.splice(i, 1)
    return {
      ...site, ...row, link: own ?? site.link,
      // The button says it now.
      note: row.note?.replace(/[\s·]*פרטים והרשמה באתר\s*$/, '') || site.note,
    }
  })
  return [...merged, ...left].sort((a, b) => a.start_date.localeCompare(b.start_date))
}
