'use client'
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useCoordinator } from '@/lib/coordinator-context'
import { APPROVALS, STATUSES, type AiKey, type Member, type Task, type TaskStatus } from '@/lib/team-sync/tasks'

// ============================================================
// משימות הצוות, והחיבור האישי של כל רכז לקלוד שלו
// נתיב: app/admin/coordinator/tasks/page.tsx
// ============================================================

type Board = { tasks: Task[]; team: Member[]; keys: AiKey[]; benny: boolean; may_connect: boolean }

async function api(body?: unknown) {
  const { data: { session } } = await supabase.auth.getSession()
  try {
    const res = await fetch('/api/admin/team-tasks', {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token ?? ''}` },
      body: body ? JSON.stringify(body) : undefined,
    })
    return await res.json()
  } catch {
    return { ok: false, error: 'אין חיבור לשרת. נסו שוב.' }
  }
}

const day = (iso: string) => new Date(iso).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric', timeZone: 'Asia/Jerusalem' })

const input: React.CSSProperties = {
  background: '#0d0f0e', border: '1px solid #252b27', borderRadius: 8, color: '#e8efe9', marginTop: 6,
  fontFamily: 'Heebo, Arial, sans-serif', fontSize: 16, padding: '10px 12px', width: '100%', boxSizing: 'border-box',
}
const lbl: React.CSSProperties = { display: 'block', color: '#7a8f7d', fontSize: 12, fontWeight: 700 }
const card: React.CSSProperties = { background: '#141716', border: '1px solid #252b27', borderRadius: 12, padding: 20, marginBottom: 12 }
const btn: React.CSSProperties = {
  background: '#1a2114', color: '#b5e853', border: '1px solid #2f4020', borderRadius: 8, padding: '9px 16px',
  fontSize: 14, fontWeight: 700, fontFamily: 'Heebo, Arial, sans-serif', cursor: 'pointer',
}
const quiet: React.CSSProperties = { ...btn, background: 'transparent', color: '#7a8f7d', borderColor: '#252b27' }
const muted: React.CSSProperties = { color: '#7a8f7d', fontSize: 13, lineHeight: 1.6 }
const EMPTY = { title: '', details: '', assignee_id: '', due_date: '' }

export default function TasksPage() {
  const user = useCoordinator()
  const [board, setBoard] = useState<Board | null>(null)
  const [form, setForm] = useState(EMPTY)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [url, setUrl] = useState('')

  const load = useCallback(() => api().then((d) => { if (d.ok) setBoard(d); else setError(d.error) }), [])
  useEffect(() => { if (user) load() }, [user, load])
  if (!user) return null

  async function act(body: object) {
    setBusy(true)
    setError('')
    const d = await api(body)
    if (d.ok) await load()
    else setError(d.error)
    setBusy(false)
    return d
  }

  async function create(e: React.FormEvent) {
    e.preventDefault()
    if ((await act({ action: 'create', ...form })).ok) setForm(EMPTY)
  }

  async function connect() {
    if (board?.keys.length && !window.confirm('חיבור חדש מנתק את החיבור הקודם שלך. להמשיך?')) return
    const d = await act({ action: 'new_key' })
    if (d.ok) setUrl(d.url)
  }

  const set = (k: keyof typeof EMPTY) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const open = board?.tasks.filter((t) => t.status !== 'done') ?? []
  const done = board?.tasks.filter((t) => t.status === 'done') ?? []
  const row = (t: Task) => <TaskCard key={t.id} t={t} benny={board!.benny} busy={busy} act={act} />

  return (
    <div style={{ padding: 24, maxWidth: 900, margin: '0 auto' }}>
      <h2 style={{ margin: '0 0 4px', fontSize: 20, fontWeight: 800 }}>משימות הצוות</h2>
      <p style={{ ...muted, margin: '0 0 20px' }}>הלוח המשותף של הצוות. גם הקלוד של כל רכז קורא ומעדכן אותו, דרך החיבור האישי שבתחתית העמוד.</p>

      <form onSubmit={create} style={card}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14, marginBottom: 14 }}>
          <label style={lbl}>מה צריך לעשות<input style={input} required maxLength={200} value={form.title} onChange={set('title')} /></label>
          <label style={lbl}>אחראי
            <select style={input} value={form.assignee_id} onChange={set('assignee_id')}>
              <option value="">ללא</option>
              {board?.team.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select></label>
          <label style={lbl}>עד תאריך<input style={input} type="date" value={form.due_date} onChange={set('due_date')} /></label>
        </div>
        <label style={{ ...lbl, marginBottom: 14 }}>פרטים (לא חובה)<textarea style={input} rows={2} maxLength={4000} value={form.details} onChange={set('details')} /></label>
        <button disabled={busy} style={{ ...btn, background: '#b5e853', color: '#0d0f0e' }}>הוספת משימה</button>
      </form>
      {error && <p role="alert" style={{ color: '#f87171', fontSize: 14 }}>{error}</p>}

      {!board ? !error && <p style={muted}>טוען...</p> : <>
        {open.length ? open.map(row) : <p style={muted}>אין משימות פתוחות.</p>}
        {done.length > 0 && <details style={{ margin: '20px 0' }}>
          <summary style={{ ...muted, cursor: 'pointer', marginBottom: 12 }}>הסתיימו בשבועיים האחרונים ({done.length})</summary>
          {done.map(row)}
        </details>}

        {(board.may_connect || board.keys.length > 0) && <section style={{ ...card, marginTop: 32 }}>
          <h3 style={{ margin: '0 0 6px', fontSize: 16 }}>החיבור הסגור של טל</h3>
          <p style={{ ...muted, margin: '0 0 14px' }}>
            הקלוד של טל יכול לראות מי נרשם ומי שילם, לענות ללקוחות בוואטסאפ, ליצור קישור לתשלום עם חשבונית, לרשום לחוגים, להזמין מהחנות ולעדכן משימות.
            שינוי פעילות, שינוי מחיר או החזר הוא רק מבקש, ובני מאשר כאן. אין לו גישה לשכר או למחיקות. לכל השאר יש את החיבור הפתוח של האתר.
          </p>
          {url && <div style={{ marginBottom: 14 }}>
            <label style={lbl}>הכתובת האישית שלך. היא כמו סיסמה: לא מעבירים אותה לאף אחד, והיא מוצגת רק עכשיו.
              <input style={input} dir="ltr" readOnly value={url} onFocus={(e) => e.target.select()} /></label>
            <p style={muted}>
              מעתיקים אותה, נכנסים ל-<a href="https://claude.ai/customize/connectors" target="_blank" rel="noopener noreferrer" style={{ color: '#b5e853' }}>חיבורים בקלוד</a>, מוסיפים חיבור מותאם אישית ומדביקים.
            </p>
          </div>}
          {board.keys.map((k) => (
            <div key={k.id} style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12, fontSize: 14 }}>
              <span>{k.owner}: {k.last_used_at ? `בשימוש לאחרונה ${day(k.last_used_at)}` : 'עוד לא היה בשימוש'}</span>
              <button disabled={busy} style={quiet} onClick={() => { if (window.confirm(`לנתק את החיבור של ${k.owner}?`)) { setUrl(''); act({ action: 'revoke_key', id: k.id }) } }}>ניתוק</button>
            </div>
          ))}
          {board.may_connect && <button disabled={busy} onClick={connect} style={btn}>יצירת חיבור אישי</button>}
        </section>}
      </>}
    </div>
  )
}

function TaskCard({ t, benny, busy, act }: { t: Task; benny: boolean; busy: boolean; act: (b: object) => Promise<{ ok: boolean }> }) {
  const [note, setNote] = useState('')
  const pending = t.approval === 'pending'

  async function addNote(e: React.FormEvent) {
    e.preventDefault()
    if ((await act({ action: 'update', id: t.id, note })).ok) setNote('')
  }

  return (
    <div style={{ ...card, borderColor: pending ? '#fbbf24' : '#252b27' }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <b style={{ fontSize: 16, flex: '1 1 200px' }}>{t.title}</b>
        {pending
          ? <span style={{ color: '#fbbf24', fontSize: 13, fontWeight: 700 }}>{APPROVALS.pending}</span>
          : <select aria-label="סטטוס" disabled={busy} style={{ ...input, width: 'auto', margin: 0, fontSize: 14, padding: '6px 10px' }} value={t.status}
              onChange={(e) => act({ action: 'update', id: t.id, status: e.target.value as TaskStatus })}>
              {Object.entries(STATUSES).map(([v, s]) => <option key={v} value={v}>{s}</option>)}
            </select>}
      </div>
      <p style={{ ...muted, margin: '6px 0 0' }}>
        {[t.assignee && `אחראי: ${t.assignee}`, t.due_date && `עד ${day(t.due_date)}`, t.created_by_name && `נפתחה על ידי ${t.created_by_name}`, !pending && APPROVALS[t.approval]].filter(Boolean).join(' · ')}
      </p>
      {t.details && <p style={{ fontSize: 14, margin: '10px 0 0', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{t.details}</p>}
      {t.notes.map((n, i) => (
        <p key={i} style={{ fontSize: 13, margin: '8px 0 0', overflowWrap: 'anywhere' }}>
          <span style={{ color: '#7a8f7d' }}>{day(n.created_at)} {n.author}{n.via_ai && ' (קלוד)'}: </span>{n.body}
        </p>
      ))}
      {pending && benny && <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
        <button disabled={busy} style={btn} onClick={() => act({ action: 'decide', id: t.id, approve: true })}>אישור</button>
        <button disabled={busy} style={quiet} onClick={() => act({ action: 'decide', id: t.id, approve: false })}>דחייה</button>
      </div>}
      <form onSubmit={addNote} style={{ display: 'flex', gap: 10, marginTop: 14 }}>
        <input aria-label="עדכון" placeholder="עדכון קצר" required maxLength={1000} style={{ ...input, margin: 0, fontSize: 14, padding: '7px 10px' }} value={note} onChange={(e) => setNote(e.target.value)} />
        <button disabled={busy} style={quiet}>הוספה</button>
      </form>
    </div>
  )
}
