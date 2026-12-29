// The activities that are open for registration, for the customer bot. Read
// with the public key, the one every visitor's browser gets, so this file can
// see only what the site shows everyone.
import { CALENDAR_SELECT, canRegister, formatEventRange, type CalendarEvent, type CalendarItem } from '@/lib/calendar-events'
import { mergeCalendar, siteEvents } from '@/lib/calendar-site-events'
import { PREMIUM_SLUG } from '@/lib/morzine-premium'
import { isPrivateTopic } from '@/lib/not-public'
import { supabase } from '@/lib/supabase'

export type Activity = { id: string; title: string; when: string; note: string; link: string; cta: string; needs: string }

/** What waits in the activity's own form, which only the customer may complete. */
function needs(e: CalendarItem): string {
  const l = e.link ?? ''
  if (l.startsWith('/open-session')) return 'בטופס שלה: הצהרת הורה ותשלום באשראי'
  if (l.startsWith('/instructors-course')) return 'בטופס שלו: פרטים, ואחריהם קישור לתשלום'
  if (l.startsWith('/sleep-and-ride')) return 'בטופס שלו: פרטים ותשלום'
  if (l.startsWith('/darom')) return 'בטופס שלו: הצהרת בריאות, תנאי ביטול ותשלום'
  if (l.startsWith('/morzine-2027')) return 'בטופס שלו: פרטים והצהרות. המקדמה בהעברה בנקאית'
  if (l.startsWith('/morzine-adults')) return 'מתחילים בסרטון רכיבה קצר בוואטסאפ'
  if (l.startsWith('/rides')) return 'בטופס שלו: הצהרת בריאות ותשלום'
  return 'הפרטים וההרשמה בעמוד הפעילות'
}

export const todayIL = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date())

export async function readActivities(): Promise<Activity[]> {
  const today = todayIL()
  const [rows, premium] = await Promise.all([
    supabase.from('site_calendar_events').select(CALENDAR_SELECT).gte('start_date', today).order('start_date', { ascending: true }),
    supabase.from('trips').select('trip_start, trip_end').eq('slug', PREMIUM_SLUG).eq('is_open', true).maybeSingle(),
  ])
  if (rows.error) console.error('[bot/activities] calendar read failed:', rows.error.message)
  if (premium.error) console.error('[bot/activities] trip read failed:', premium.error.message)
  return mergeCalendar((rows.data ?? []) as unknown as CalendarEvent[], siteEvents(premium.data ?? null, today))
    .filter((e) => canRegister(e, today) && !isPrivateTopic(`${e.title} ${e.note ?? ''} ${e.link}`))
    .map((e) => ({ id: e.id, title: e.title, when: formatEventRange(e), note: e.note ?? '', link: e.link!, cta: e.cta ?? 'להרשמה', needs: needs(e) }))
}
