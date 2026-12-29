// Reads the calendar for the server pages that show it: /calendar and the home page.
import { adminDb } from '@/lib/admin-api'
import { CALENDAR_SELECT, type CalendarEvent, type CalendarItem } from '@/lib/calendar-events'
import { mergeCalendar, siteEvents } from '@/lib/calendar-site-events'
import { PREMIUM_SLUG } from '@/lib/morzine-premium'
import { supabase } from '@/lib/supabase'

/** The staff's rows and the site's own events, by date. If a read fails, the site's own events still come, and `complete` is false. */
export async function readCalendarState(today: string): Promise<{ events: CalendarItem[]; complete: boolean }> {
  const db = adminDb()
  const [rows, premium] = await Promise.all([
    (db ?? supabase).from('site_calendar_events').select(CALENDAR_SELECT).order('start_date', { ascending: true }),
    db?.from('trips').select('trip_start, trip_end').eq('slug', PREMIUM_SLUG).eq('is_open', true).maybeSingle() ?? null,
  ])
  if (rows.error) console.error('[calendar] query failed:', rows.error.message)
  if (premium?.error) console.error('[calendar] trip read failed:', premium.error.message)
  return {
    events: mergeCalendar((rows.data ?? []) as unknown as CalendarEvent[], siteEvents(premium?.data ?? null, today), today),
    complete: !rows.error && !premium?.error,
  }
}

export const readCalendar = async (today: string) => (await readCalendarState(today)).events
