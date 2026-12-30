import HomeClient from './home-client'
import ActivityStrip from '@/components/ActivityStrip'
import ShirtsCard from '@/components/ShirtsCard'
import { readCalendar } from '@/lib/calendar-read'
import { todayInIsrael } from '@/lib/ride-sessions'

// דף הבית. התוכן והעיצוב: app/home-client.tsx. הפעילויות הקרובות נקראות כאן,
// בשרת, כדי שיופיעו מיד. הן מתעדכנות כל עשר דקות.
export const revalidate = 600

export default async function HomePage() {
  const today = todayInIsrael()
  return <HomeClient activities={<ActivityStrip events={await readCalendar(today)} today={today} />} shirts={<ShirtsCard />} />
}
