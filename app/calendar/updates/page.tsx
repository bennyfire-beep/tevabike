import type { Metadata } from 'next'
import ManageUpdates from './ManageUpdates'
import { bySecret, isLive } from '@/lib/activity-updates-server'
import { adminDb } from '@/lib/admin-api'

// The page behind the links in the activity mails: confirm, change who rides, stop.
// Opening it changes nothing. Mail programs open links by themselves to check them.

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'הפעילויות ביומן שלי | טבע בייק', robots: { index: false }, referrer: 'no-referrer' }

export default async function UpdatesPage({ searchParams }: { searchParams: Promise<{ key?: string; confirm?: string }> }) {
  const { key = '', confirm } = await searchParams
  const db = isLive() ? adminDb() : null
  const s = db ? await bySecret(db, key).catch(() => null) : null
  const active = !!s?.confirmed_at && !s.unsubscribed_at

  return (
    <main dir="rtl" style={{ background: '#F5F2EE', minHeight: '70vh', padding: '56px 20px 88px' }}>
      <div style={{ maxWidth: 520, margin: '0 auto', background: '#fff', borderRadius: 20, padding: '28px 24px', boxShadow: '0 2px 14px rgba(0,0,0,.06)', color: '#0C1814' }}>
        <h1 style={{ margin: '0 0 12px', fontSize: 28, fontWeight: 900 }}>הפעילויות ביומן שלי</h1>
        {s
          ? <ManageUpdates secret={key} audience={s.audience} active={active} confirming={confirm === '1' && !active} />
          : <p style={{ margin: 0, fontSize: 17, lineHeight: 1.6 }}>הקישור לא תקין או שפג תוקפו. <a href="/calendar#yoman" style={{ color: '#7B2CBF', fontWeight: 700 }}>להרשמה מחדש</a></p>}
      </div>
    </main>
  )
}
