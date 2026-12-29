// The calendars people subscribe to: /calendar/all.ics, /calendar/adults.ics and
// /calendar/kids.ics. Same activities as /calendar, read again on every request.
// Not under /api: robots.txt closes it, and Google reads calendars by those rules.
import { buildFeed, isFeed } from '@/lib/calendar-feed'
import { readCalendarState } from '@/lib/calendar-read'
import { todayInIsrael } from '@/lib/ride-sessions'

export const dynamic = 'force-dynamic'

export async function GET(_req: Request, { params }: { params: Promise<{ feed: string }> }) {
  const name = (await params).feed.replace(/\.ics$/, '')
  if (!isFeed(name)) return new Response('Not found', { status: 404 })

  const today = todayInIsrael()
  const { events, complete } = await readCalendarState(today)
  // With an error, phones keep what they have. A half list would take events off them.
  if (!complete) return new Response('Try again later', { status: 503, headers: { 'Retry-After': '600', 'Cache-Control': 'no-store' } })

  return new Response(buildFeed(events, name, today), {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `inline; filename="teva-bike-${name}.ics"`,
      'Cache-Control': 'public, max-age=0, s-maxage=300',
    },
  })
}
