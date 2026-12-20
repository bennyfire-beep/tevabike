'use client'
import { useState, useEffect, useCallback, Fragment } from 'react'
import { supabase } from '@/lib/supabase'
import { useCoordinator } from '@/lib/coordinator-context'
import { isBillingAdmin } from '@/lib/salary-access'
import { downloadCsv } from '@/lib/csv-export'

// ============================================================
// הוראות קבע — חוגים (iCredit)
// נתיב: app/admin/coordinator/subscriptions/page.tsx
// כל הוראת קבע שנפתחה מטופס ההרשמה (/register), עם כל החיובים והחשבוניות
// שהגיעו מ-iCredit (club_subscription_events). כפתורי עצירה/חידוש/יום חיוב —
// לבני, שיר וטל בלבד (app/api/admin/club-subscription-pause). ביטול סופי — ידנית ב-iCredit.
// ============================================================

type Sub = {
  id: string
  created_at: string
  registration_type: 'kids' | 'adults'
  full_name: string
  child_name: string | null
  phone: string
  email: string
  branch: string
  plan_label: string
  amount_monthly: number
  planned_charges: number
  charge_day: number
  is_test: boolean
  status: string
  activated_at: string | null
  paused_at: string | null
  charge_count: number
  last_charge_at: string | null
  document_number: string | null
  document_url: string | null
}

type Ev = {
  id: number
  received_at: string
  subscription_id: string
  kind: string
  verified: boolean
  amount: number | null
  charge_number: number | null
  document_number: string | null
  document_url: string | null
}

const STATUS_LABEL: Record<string, string> = {
  awaiting_payment: 'ממתין לתשלום',
  active: 'פעיל',
  paused: 'חיוב עצור',
  failed: 'תקלה בפתיחה',
  cancelled: 'בוטל',
}
const STATUS_COLOR: Record<string, { bg: string; fg: string }> = {
  awaiting_payment: { bg: '#3a2f14', fg: '#fbbf24' },
  active: { bg: '#1a2114', fg: '#b5e853' },
  paused: { bg: '#1e2a3a', fg: '#7cc4fa' },
  failed: { bg: '#3a1a1a', fg: '#f87171' },
  cancelled: { bg: '#2a2a2a', fg: '#9ca3af' },
}
const KIND_LABEL: Record<string, string> = {
  created: 'פתיחת הוראת קבע',
  charge: 'חיוב חודשי',
  unverified: 'לא אומת מול iCredit',
}

const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('he-IL', { day: 'numeric', month: 'numeric', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'

export default function SubscriptionsAdminPage() {
  const user = useCoordinator()
  const canBill = isBillingAdmin(user?.email)
  const [subs, setSubs] = useState<Sub[]>([])
  const [events, setEvents] = useState<Ev[]>([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState('all')
  const [showTests, setShowTests] = useState(true)
  const [open, setOpen] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    const [s, e] = await Promise.all([
      supabase.from('club_subscriptions').select('*').order('created_at', { ascending: false }),
      supabase.from('club_subscription_events')
        .select('id, received_at, subscription_id, kind, verified, amount, charge_number, document_number, document_url')
        .order('received_at', { ascending: true }),
    ])
    setSubs((s.data ?? []) as Sub[])
    setEvents((e.data ?? []) as Ev[])
    setLoading(false)
  }, [])

  useEffect(() => { if (user) load() }, [user, load])

  async function pauseOrResume(sub: Sub, action: 'pause' | 'resume' | 'day') {
    const who = sub.child_name ?? sub.full_name
    let day: number | undefined
    if (action === 'day') {
      const v = prompt(`באיזה יום בחודש לחייב את ${who}? (1–28, היום: ${sub.charge_day})`, String(sub.charge_day))
      if (v === null) return
      day = Number(v)
      if (!Number.isInteger(day) || day < 1 || day > 28) { alert('יום החיוב חייב להיות בין 1 ל-28'); return }
    } else {
      const q = action === 'pause'
        ? `לעצור את החיוב החודשי של ${who}? iCredit יפסיק לחייב עד שתחדש.`
        : `לחדש את החיוב החודשי של ${who}?`
      if (!confirm(q)) return
    }
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) { alert('פג תוקף ההתחברות, התחבר מחדש'); return }
    setBusy(sub.id)
    try {
      const res = await fetch('/api/admin/club-subscription-pause', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ id: sub.id, action, day }),
      })
      const d = await res.json()
      if (!d.ok) alert(d.error || 'הפעולה נכשלה')
      else await load()
    } finally {
      setBusy(null)
    }
  }

  if (!user) return null

  const shown = subs.filter(s => (showTests || !s.is_test) && (statusFilter === 'all' || s.status === statusFilter))
  const real = subs.filter(s => !s.is_test)
  const activeReal = real.filter(s => s.status === 'active')
  const monthly = activeReal.reduce((n, s) => n + Number(s.amount_monthly), 0)
  const evOf = (id: string) => events.filter(e => e.subscription_id === id)

  const csv = () => {
    const head = ['נפתח', 'שם', 'רוכב/ת', 'טלפון', 'מייל', 'חוג', 'סכום חודשי', 'חיובים', 'מתוכננים', 'סטטוס', 'חיוב אחרון', 'בדיקה']
    const rows = shown.map(s => [
      fmtDate(s.created_at), s.full_name, s.child_name ?? '', s.phone, s.email, s.plan_label, String(s.amount_monthly),
      String(s.charge_count), s.planned_charges ? String(s.planned_charges) : 'עד ביטול',
      STATUS_LABEL[s.status] ?? s.status, fmtDate(s.last_charge_at), s.is_test ? 'כן' : '',
    ])
    downloadCsv('הוראות-קבע-חוגים.csv', head, rows)
  }

  const selStyle: React.CSSProperties = {
    background: '#0d0f0e', border: '1px solid #252b27', borderRadius: 8, color: '#e8efe9',
    fontFamily: 'Heebo, Arial, sans-serif', fontSize: 13, padding: '7px 12px', outline: 'none',
  }
  const btnStyle: React.CSSProperties = {
    background: '#1a2114', color: '#b5e853', border: '1px solid #2f4020', borderRadius: 8,
    padding: '7px 14px', fontSize: 13, fontWeight: 600, fontFamily: 'Heebo, Arial, sans-serif', cursor: 'pointer',
  }
  const th: React.CSSProperties = { textAlign: 'right', padding: '10px 12px', color: '#7a8f7d', fontSize: 12, fontWeight: 700, borderBottom: '1px solid #252b27', whiteSpace: 'nowrap' }
  const td: React.CSSProperties = { padding: '12px', borderBottom: '1px solid #1c211e', fontSize: 13, verticalAlign: 'top' }
  const card = (title: string, value: string, sub?: string, color = '#e8efe9') => (
    <div style={{ background: '#141716', border: '1px solid #252b27', borderRadius: 12, padding: 16 }}>
      <div style={{ color: '#7a8f7d', fontSize: 12, marginBottom: 4 }}>{title}</div>
      <div style={{ fontSize: 26, fontWeight: 800, color }}>{value}</div>
      {sub && <div style={{ fontSize: 12, color: '#7a8f7d' }}>{sub}</div>}
    </div>
  )

  return (
    <div style={{ padding: 24, maxWidth: 1100, margin: '0 auto' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ margin: '0 0 3px', fontSize: 20, fontWeight: 800 }}>הוראות קבע — חוגים</h2>
          <p style={{ color: '#7a8f7d', fontSize: 13, margin: 0 }}>
            {loading ? 'טוען...' : `${shown.length} הוראות קבע`} · ביטול סופי מתבצע ידנית ב-iCredit
          </p>
        </div>
        <div style={{ marginRight: 'auto', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button onClick={csv} style={btnStyle}>ייצוא לאקסל</button>
          <button onClick={load} style={btnStyle}>רענון</button>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#7a8f7d', fontSize: 12 }}>
            <input type="checkbox" checked={showTests} onChange={e => setShowTests(e.target.checked)} /> להציג בדיקות
          </label>
          <select aria-label="סינון לפי סטטוס" value={statusFilter} onChange={e => setStatusFilter(e.target.value)} style={selStyle}>
            <option value="all">הכל</option>
            {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
      </div>

      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', marginBottom: 24 }}>
        {card('הוראות קבע פעילות', String(activeReal.length), undefined, '#b5e853')}
        {card('הכנסה חודשית צפויה', `₪${monthly.toLocaleString('he-IL')}`)}
        {card('ממתינים לתשלום', String(real.filter(s => s.status === 'awaiting_payment').length), undefined, '#fbbf24')}
        {card('חיוב עצור', String(real.filter(s => s.status === 'paused').length), undefined, '#7cc4fa')}
      </div>

      <div style={{ background: '#141716', border: '1px solid #252b27', borderRadius: 12, overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 760 }}>
          <thead>
            <tr>
              <th style={th}>נרשם</th>
              <th style={th}>חוג</th>
              <th style={th}>לחודש</th>
              <th style={th}>חיובים</th>
              <th style={th}>יום חיוב</th>
              <th style={th}>חיוב אחרון</th>
              <th style={th}>סטטוס</th>
              <th style={th}></th>
            </tr>
          </thead>
          <tbody>
            {shown.map(s => {
              const color = STATUS_COLOR[s.status] ?? STATUS_COLOR.awaiting_payment
              const evs = evOf(s.id)
              return (
                <Fragment key={s.id}>
                  <tr style={{ opacity: busy === s.id ? 0.5 : 1 }}>
                    <td style={td}>
                      <div style={{ fontWeight: 700 }}>
                        {s.child_name ?? s.full_name}
                        {s.is_test && <span style={{ marginRight: 6, fontSize: 11, color: '#fbbf24' }}>[בדיקה]</span>}
                      </div>
                      {s.child_name && <div style={{ fontSize: 12, color: '#7a8f7d' }}>{s.full_name}</div>}
                      <div style={{ fontSize: 12, color: '#7a8f7d' }}>{s.phone} · {s.email}</div>
                    </td>
                    <td style={{ ...td, color: '#c9d3cb' }}>{s.plan_label}</td>
                    <td style={td}>₪{Number(s.amount_monthly)}</td>
                    <td style={td}>{s.charge_count} / {s.planned_charges ? s.planned_charges : '∞'}</td>
                    <td style={td}>{s.charge_day} לחודש</td>
                    <td style={{ ...td, color: '#7a8f7d', whiteSpace: 'nowrap' }}>{fmtDate(s.last_charge_at ?? s.activated_at)}</td>
                    <td style={td}>
                      <span style={{ background: color.bg, color: color.fg, borderRadius: 6, padding: '4px 10px', fontWeight: 700, fontSize: 12 }}>
                        {STATUS_LABEL[s.status] ?? s.status}
                      </span>
                    </td>
                    <td style={{ ...td, whiteSpace: 'nowrap' }}>
                      <button onClick={() => setOpen(open === s.id ? null : s.id)} style={{ ...btnStyle, padding: '5px 10px', fontSize: 12 }}>
                        חשבוניות ({evs.filter(e => e.document_number).length})
                      </button>
                      {canBill && s.status === 'active' && (
                        <button disabled={busy === s.id} onClick={() => pauseOrResume(s, 'pause')}
                          style={{ ...btnStyle, padding: '5px 10px', fontSize: 12, marginRight: 6, background: '#1e2a3a', color: '#7cc4fa', borderColor: '#2b4560' }}>
                          ⏸ עצירת חיוב
                        </button>
                      )}
                      {canBill && (s.status === 'active' || s.status === 'paused') && (
                        <button disabled={busy === s.id} onClick={() => pauseOrResume(s, 'day')}
                          style={{ ...btnStyle, padding: '5px 10px', fontSize: 12, marginRight: 6 }}>
                          📅 יום חיוב
                        </button>
                      )}
                      {canBill && s.status === 'paused' && (
                        <button disabled={busy === s.id} onClick={() => pauseOrResume(s, 'resume')}
                          style={{ ...btnStyle, padding: '5px 10px', fontSize: 12, marginRight: 6 }}>
                          ▶ חידוש חיוב
                        </button>
                      )}
                    </td>
                  </tr>
                  {open === s.id && (
                    <tr>
                      <td colSpan={8} style={{ ...td, background: '#0f1211' }}>
                        {evs.length === 0 ? (
                          <span style={{ color: '#7a8f7d' }}>עוד לא הגיע שום עדכון מ-iCredit.</span>
                        ) : (
                          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                            <tbody>
                              {evs.map(e => (
                                <tr key={e.id}>
                                  <td style={{ padding: '4px 8px', color: '#7a8f7d', whiteSpace: 'nowrap' }}>{fmtDate(e.received_at)}</td>
                                  <td style={{ padding: '4px 8px', color: e.verified ? '#c9d3cb' : '#f87171' }}>
                                    {KIND_LABEL[e.kind] ?? e.kind}{e.charge_number ? ` #${e.charge_number}` : ''}
                                  </td>
                                  <td style={{ padding: '4px 8px' }}>{e.amount != null ? `₪${e.amount}` : ''}</td>
                                  <td style={{ padding: '4px 8px' }}>
                                    {e.document_number
                                      ? e.document_url
                                        ? <a href={e.document_url} target="_blank" rel="noopener noreferrer" style={{ color: '#b5e853' }}>חשבונית {e.document_number}</a>
                                        : `חשבונית ${e.document_number}`
                                      : <span style={{ color: '#7a8f7d' }}>אין חשבונית</span>}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
