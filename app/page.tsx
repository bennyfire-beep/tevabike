import HomeClient from './home-client'
import ActivityStrip from '@/components/ActivityStrip'
import CalendarPopupSection from '@/components/CalendarPopupSection'
import { readCalendar } from '@/lib/calendar-read'
import { todayInIsrael } from '@/lib/ride-sessions'

// דף הבית. התוכן והעיצוב: app/home-client.tsx. הפעילויות הקרובות נקראות כאן,
// בשרת, כדי שיופיעו מיד. הן מתעדכנות כל עשר דקות.
export const revalidate = 600

export default async function HomePage() {
  const today = todayInIsrael()
  const events = await readCalendar(today)
  return (
    <>
      <HomeClient activities={<ActivityStrip events={events} today={today} />} />
      <CalendarPopupSection events={events} today={today} />
    </>
  )
}
