import type { Metadata } from 'next'
import YearCalendar from '@/components/YearCalendar'
import { adminDb } from '@/lib/admin-api'
import { CALENDAR_SELECT, type CalendarEvent } from '@/lib/calendar-events'
import { mergeCalendar, siteEvents } from '@/lib/calendar-site-events'
import { PREMIUM_SLUG } from '@/lib/morzine-premium'
import { todayInIsrael } from '@/lib/ride-sessions'
import { supabase } from '@/lib/supabase'

// ============================================================
// לוח שנה — חגים, ימים ללא פעילות, מחנות, טיולים ואירועים. לחיצה על אירוע מובילה להרשמה שלו.
// נתיב: app/calendar/page.tsx · אירועים: site_calendar_events, ואירועים שיש להם
// עמוד הרשמה באתר: lib/calendar-site-events.ts
// עריכה: app/admin/coordinator/calendar · תצוגה: components/YearCalendar.tsx
// ============================================================

// "Today" and what is open for registration change by the day.
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'לוח שנה — טבע בייק',
  description: 'לוח הפעילות השנתי של טבע בייק: אירועים, מחנות וטיולים עם הרשמה ישירה, חגים וימים ללא פעילות.',
}

const PINK = '#D4288A'
const PINK_TEXT = '#A81E6C'
const DARK = '#0C1814'
const OFF_WHITE = '#F5F2EE'

async function calendarEvents(today: string) {
  const db = adminDb()
  const [rows, premium] = await Promise.all([
    (db ?? supabase).from('site_calendar_events').select(CALENDAR_SELECT).order('start_date', { ascending: true }),
    db?.from('trips').select('trip_start, trip_end').eq('slug', PREMIUM_SLUG).eq('is_open', true).maybeSingle() ?? null,
  ])
  if (rows.error) console.error('[calendar] query failed:', rows.error.message)
  if (premium?.error) console.error('[calendar] trip read failed:', premium.error.message)
  return mergeCalendar((rows.data ?? []) as unknown as CalendarEvent[], siteEvents(premium?.data ?? null, today))
}

export default async function CalendarPage() {
  const today = todayInIsrael()
  const events = await calendarEvents(today)

  return (
    <main dir="rtl" style={{ background: OFF_WHITE, minHeight: '100vh', padding: '56px 24px 88px' }}>
      <div style={{ maxWidth: 1120, margin: '0 auto' }}>
        <div style={{ textAlign: 'center', marginBottom: 44 }}>
          <span style={{ background: `${PINK}18`, color: PINK_TEXT, borderRadius: 20, padding: '5px 18px', fontSize: 12, fontWeight: 700, letterSpacing: '0.05em' }}>
            לוח שנה
          </span>
          <h1 style={{ fontSize: 'clamp(1.9rem, 3.5vw, 2.8rem)', fontWeight: 900, color: DARK, margin: '14px 0 8px', letterSpacing: '-0.025em' }}>
            לוח הפעילות השנתי
          </h1>
          <p style={{ color: '#56635C', fontSize: 17, margin: 0 }}>לוחצים על אירוע ונרשמים. חגים וימים ללא פעילות מופיעים כאן גם.</p>
        </div>

        <YearCalendar events={events} today={today} />

        <p style={{ textAlign: 'center', color: '#56635C', fontSize: 15, margin: '32px 0 0' }}>
          מה קורה בחגים, בחופשות ובימי זיכרון? הכל מפורט ב<a href="/terms#b" style={{ color: PINK_TEXT, fontWeight: 700, textDecoration: 'underline' }}>תקנון ההשתתפות</a>.
        </p>

        <div style={{ textAlign: 'center', marginTop: 24 }}>
          <a href="/register" className="btn-primary">הרשמה לחוג</a>
        </div>
      </div>
    </main>
  )
}
