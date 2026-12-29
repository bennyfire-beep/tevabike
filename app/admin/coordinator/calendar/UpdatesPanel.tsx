'use client'
// Updates to the calendars of everyone who asked for them (lib/activity-updates-server.ts):
// what waits, sending it now, and what to do with an activity that left the site.
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { formatEventRange } from '@/lib/calendar-events'

type Kind = 'new' | 'moved' | 'changed' | 'cancelled'
type Overview = {
  subscribers: number; waiting: number
  changes: { title: string; kind: Kind; people: number }[]
  missing: { uid: string; title: string; start_date: string; end_date: string | null }[]
}
const KIND: Record<Kind, string> = { new: 'חדשה', moved: 'תאריך חדש', changed: 'פרטים עודכנו', cancelled: 'בוטלה' }

const box: React.CSSProperties = { background: '#141716', border: '1px solid #4b2a6b', borderRadius: 12, padding: 16, color: '#e8efe9', marginBottom: 20 }
const btn: React.CSSProperties = { background: '#7B2CBF', color: '#fff', border: 0, borderRadius: 8, padding: '9px 16px', fontSize: 14, fontWeight: 700, fontFamily: 'Heebo, Arial, sans-serif', cursor: 'pointer' }
const plain: React.CSSProperties = { ...btn, background: 'transparent', color: '#d9c8e8', border: '1px solid #4b2a6b' }

async function call(body?: object) {
  const { data } = await supabase.auth.getSession()
  const r = await fetch('/api/admin/activity-updates', {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${data.session?.access_token ?? ''}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  const d = await r.json().catch(() => ({}))
  if (!r.ok || !d.ok) throw new Error(d.error || 'משהו השתבש')
  return d
}

export default function UpdatesPanel({ reload }: { reload: number }) {
  const [data, setData] = useState<Overview | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => call().then((d) => setData(d as Overview), (e: Error) => setMessage(e.message)), [])
  useEffect(() => { void load() }, [load, reload])

  async function act(body: object, done: (d: { sent?: number; left?: number }) => string) {
    setBusy(true); setMessage('')
    try { setMessage(done(await call(body))) } catch (e) { setMessage(e instanceof Error ? e.message : 'משהו השתבש') }
    await load()
    setBusy(false)
  }

  if (!data) return message ? <div style={box}>עדכונים ליומנים: {message}</div> : null
  return (
    <div style={box}>
      <div style={{ fontWeight: 800, marginBottom: 4 }}>עדכונים ליומנים של הנרשמים</div>
      <div style={{ fontSize: 14, color: '#c3ccc4' }}>
        {data.subscribers} רשומים. {data.waiting ? `ל-${data.waiting} מהם מחכה עדכון. אם לא שולחים עכשיו, הוא יוצא לבד בבוקר.` : 'כולם מעודכנים.'}
      </div>
      {data.changes.length > 0 && (
        <ul style={{ margin: '10px 0', paddingRight: 18, fontSize: 14 }}>
          {data.changes.map((c) => <li key={`${c.kind}-${c.title}`}>{c.title}: {KIND[c.kind]}, {c.people} נמענים</li>)}
        </ul>
      )}
      {data.waiting > 0 && (
        <button type="button" style={btn} disabled={busy} onClick={() => {
          if (confirm(`לשלוח עכשיו עדכון ל-${data.waiting} נרשמים?`)) void act({ action: 'send' }, (d) => `נשלחו ${d.sent}. ${d.left ? `נשארו ${d.left}, והם יוצאים מחר בבוקר.` : ''}`)
        }}>{busy ? 'שולח…' : 'שליחה עכשיו'}</button>
      )}
      {data.missing.map((m) => (
        <div key={m.uid} style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid #252b27', fontSize: 14 }}>
          <div style={{ marginBottom: 8 }}><b>{m.title}</b> ({formatEventRange(m)}) כבר לא מופיעה באתר. מה קרה?</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" style={btn} disabled={busy} onClick={() => act({ action: 'cancelled', uid: m.uid }, () => 'סומן כבוטל. העדכון מחכה לשליחה.')}>בוטלה, להוריד מהיומנים</button>
            <button type="button" style={plain} disabled={busy} onClick={() => act({ action: 'closed', uid: m.uid }, () => 'נשאר ביומנים.')}>מתקיימת, רק ההרשמה נסגרה</button>
          </div>
        </div>
      ))}
      {message && <div role="status" style={{ marginTop: 10, fontSize: 14 }}>{message}</div>}
    </div>
  )
}
