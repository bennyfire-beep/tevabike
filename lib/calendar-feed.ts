// The club's activities as iCalendar (RFC 5545), from the same list as /calendar
// (lib/calendar-read.ts):
//  - buildFeed: a calendar people subscribe to, at /calendar/<feed>.ics
//    (app/calendar/[feed]/route.ts). Phones read it again every few hours.
//  - buildInvite: one activity as an invitation for a mail (lib/activity-updates.ts).
//    Sent again with a higher sequence it moves the event, with `cancelled` it removes it.
import { CALENDAR_LINK, DEFAULT_CTA, parseDay, type Audience, type CalendarItem } from '@/lib/calendar-events'

const ORIGIN = 'https://www.tevabike.com'
const TIME_ZONE = 'Asia/Jerusalem'

export type FeedName = Audience
export const FEEDS: Record<FeedName, string> = {
  all: 'טבע בייק',
  adults: 'טבע בייק למבוגרים',
  kids: 'טבע בייק לילדים ולנוער',
}
export const isFeed = (v: unknown): v is FeedName => typeof v === 'string' && Object.hasOwn(FEEDS, v)

/** Events for everyone go to both; the "all" feed holds everything. */
export const isFor = (e: Pick<CalendarItem, 'audience'>, feed: FeedName) =>
  feed === 'all' || !e.audience || e.audience === 'all' || e.audience === feed

/** An activity people can register for, until its last day. Holidays and closed days stay on the site. */
export const isActivity = (e: CalendarItem, today: string) =>
  !!e.link && CALENDAR_LINK.test(e.link) && (e.end_date ?? e.start_date) >= today

export const eventUid = (e: CalendarItem) => `${e.uid ?? e.id}@tevabike.com`
export const eventLink = (e: CalendarItem) => (e.link?.startsWith('/') ? `${ORIGIN}${e.link}` : e.link ?? ORIGIN)

const escapeText = (s: string) => s.replace(/\r\n?/g, '\n').replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n')

/** Lines are at most 75 bytes; a longer one goes on after a line break and a space. Never cuts a letter. */
function fold(line: string) {
  const out: string[] = []
  let part = ''
  let bytes = 0
  for (const ch of line) {
    const size = Buffer.byteLength(ch)
    if (bytes + size > 73) { out.push(part); part = ''; bytes = 0 }
    part += ch
    bytes += size
  }
  return [...out, part].join('\r\n ')
}

const compact = (d: Date) => `${d.toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`

/** A day and an hour on the clock in Israel, as a moment. Holds in summer and in winter time. */
export function israelTime(day: string, time: string) {
  const guess = new Date(`${day}T${time}:00Z`)
  const shown = new Intl.DateTimeFormat('sv-SE', { timeZone: TIME_ZONE, dateStyle: 'short', timeStyle: 'medium' }).format(guess)
  return new Date(2 * guess.getTime() - new Date(`${shown.replace(' ', 'T')}Z`).getTime())
}

const nextDay = (day: string) => {
  const d = parseDay(day)
  d.setDate(d.getDate() + 1)
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
}

function eventLines(e: CalendarItem, sequence: number, now: Date) {
  const last = e.end_date ?? e.start_date
  const timed = e.start_time && e.end_time
  const link = eventLink(e)
  return [
    `UID:${eventUid(e)}`,
    `DTSTAMP:${compact(now)}`,
    `LAST-MODIFIED:${compact(now)}`,
    `SEQUENCE:${sequence}`,
    timed ? `DTSTART:${compact(israelTime(e.start_date, e.start_time!))}` : `DTSTART;VALUE=DATE:${e.start_date.replace(/-/g, '')}`,
    timed ? `DTEND:${compact(israelTime(last, e.end_time!))}` : `DTEND;VALUE=DATE:${nextDay(last)}`,
    `SUMMARY:${escapeText(`${e.title} | טבע בייק`)}`,
    `DESCRIPTION:${escapeText([e.note, `${e.cta ?? DEFAULT_CTA}: ${link}`].filter(Boolean).join('\n\n'))}`,
    ...(e.place ? [`LOCATION:${escapeText(e.place)}`] : []),
    `URL:${link}`,
  ]
}

const file = (lines: string[]) => lines.map(fold).join('\r\n') + '\r\n'

export function buildFeed(events: CalendarItem[], feed: FeedName, today: string, now = new Date()) {
  // Grows with time, so an event read again is never older than the copy on the phone.
  const sequence = Math.floor((now.getTime() - Date.UTC(2026, 0, 1)) / 36e5)
  return file([
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Teva Bike//Activities//HE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(FEEDS[feed])}`, `NAME:${escapeText(FEEDS[feed])}`, `X-WR-TIMEZONE:${TIME_ZONE}`,
    'X-APPLE-CALENDAR-COLOR:#7B2CBF', 'COLOR:purple',
    // A request only: Google and Apple decide when to read the calendar again.
    'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H',
    ...events.filter((e) => isActivity(e, today) && isFor(e, feed)).flatMap((e) => [
      'BEGIN:VEVENT', ...eventLines(e, sequence, now), 'STATUS:CONFIRMED', 'TRANSP:TRANSPARENT', 'END:VEVENT',
    ]),
    'END:VCALENDAR',
  ])
}

export const INVITE_FROM = 'info@mail.tevabike.com'

export function buildInvite(e: CalendarItem, to: string, sequence: number, cancelled = false, now = new Date()) {
  return file([
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Teva Bike//Activities//HE', 'CALSCALE:GREGORIAN', `METHOD:${cancelled ? 'CANCEL' : 'REQUEST'}`,
    'BEGIN:VEVENT', ...eventLines(e, sequence, now),
    `ORGANIZER;CN=${FEEDS.all}:mailto:${INVITE_FROM}`,
    `ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=FALSE:mailto:${to}`,
    `STATUS:${cancelled ? 'CANCELLED' : 'CONFIRMED'}`, 'TRANSP:TRANSPARENT', 'END:VEVENT', 'END:VCALENDAR',
  ])
}
