import CalendarPopup from '@/components/CalendarPopup'
import { whenText } from '@/lib/activity-updates'
import { isActivity } from '@/lib/calendar-feed'
import type { CalendarItem } from '@/lib/calendar-events'

/** The pop-up with the coming activities, from the list the page already read. */
export default function CalendarPopupSection({ events, today }: { events: CalendarItem[]; today: string }) {
  return (
    <CalendarPopup activities={events.filter((e) => isActivity(e, today)).map((e) => ({
      id: e.id, title: e.title, when: whenText(e), for: e.audience ?? 'all',
    }))} />
  )
}
