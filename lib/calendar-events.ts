// Year-calendar events (table site_calendar_events, managed at
// /admin/coordinator/calendar, shown on /calendar by
// components/YearCalendar.tsx). See migration 20261007_site_calendar_events.sql.

export const CALENDAR_TYPES = ['holiday', 'closed', 'competition', 'camp', 'other'] as const
export type CalendarEventType = (typeof CALENDAR_TYPES)[number]

export type CalendarEvent = {
  id: string
  start_date: string // YYYY-MM-DD
  end_date: string | null
  type: CalendarEventType
  title: string
  note: string | null
  /** Registration page: a path on this site or an https address. Missing until migration 20261229 has run. */
  link?: string | null
}

/** An event as /calendar shows it. */
export type CalendarItem = CalendarEvent & {
  /** The words on the button. Default: DEFAULT_CTA. */
  cta?: string
  image?: string | null
}

export const DEFAULT_CTA = 'להרשמה'

/** Registration closes once the event has started. */
export const canRegister = (e: CalendarItem, today: string) => !!e.link && e.start_date >= today

/** A link the calendar may show: a path on this site, or https. */
export const CALENDAR_LINK = /^(\/(?!\/)|https:\/\/)\S*$/

// White text on these backgrounds has a contrast of at least 4.5:1.
export const CALENDAR_TYPE_META: Record<CalendarEventType, { label: string; bg: string; fg: string }> = {
  holiday:     { label: 'חג / חופשה',  bg: '#f2b134', fg: '#2b2100' },
  closed:      { label: 'אין פעילות',  bg: '#c93a26', fg: '#ffffff' },
  competition: { label: 'תחרות',       bg: '#2467b0', fg: '#ffffff' },
  camp:        { label: 'מחנה / טיול', bg: '#23784a', fg: '#ffffff' },
  other:       { label: 'אירוע מיוחד', bg: '#14727d', fg: '#ffffff' },
}

/** Which colour a day takes when several events share it. */
export const CALENDAR_PRIORITY: CalendarEventType[] = ['closed', 'competition', 'camp', 'holiday', 'other']

// '*' and not a list: `link` is read once its migration has run, and nothing breaks before that.
export const CALENDAR_SELECT = '*'

export const MONTHS_HE = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר']

/** Parses YYYY-MM-DD as a local date (no UTC shift). */
export const parseDay = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** "11–13 בספטמבר", "25/9 – 3/10" or "1 בספטמבר". */
export function formatEventRange(e: Pick<CalendarEvent, 'start_date' | 'end_date'>) {
  const s = parseDay(e.start_date)
  const en = parseDay(e.end_date || e.start_date)
  if (s.getTime() === en.getTime()) return `${s.getDate()} ב${MONTHS_HE[s.getMonth()]} ${s.getFullYear()}`
  if (s.getMonth() === en.getMonth() && s.getFullYear() === en.getFullYear())
    return `${s.getDate()}–${en.getDate()} ב${MONTHS_HE[s.getMonth()]} ${s.getFullYear()}`
  return `${s.getDate()}/${s.getMonth() + 1}/${s.getFullYear()} – ${en.getDate()}/${en.getMonth() + 1}/${en.getFullYear()}`
}
