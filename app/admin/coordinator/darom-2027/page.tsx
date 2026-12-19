'use client'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useCoordinator } from '@/lib/coordinator-context'
import { downloadCsv } from '@/lib/csv-export'
import { BIKES, TRIP_DATES, TRIP_TITLE, VAN_SEATS, roomText, transportText, type Transport, type Bike, type DoubleWith, type Room } from '@/lib/darom-2027'

// ============================================================
// טיול הדרום — הנרשמים, ושליחת הודעות במייל או בוואטסאפ
// נתיב: app/admin/coordinator/darom-2027/page.tsx
// טבלה: darom_2027_registrations · טופס: app/darom-2027 · מייל: app/api/admin/darom-2027-message
//
// וואטסאפ: בלי API. כפתור לכל נרשם פותח את וואטסאפ עם הודעה מוכנה, ושולחים
// בעצמך. רק למי שאישר עדכונים בוואטסאפ (whatsapp_consent); מי שלא אישר
// מקבל עדכונים במייל בלבד.
// ============================================================

type Reg = {
  id: string
  created_at: string
  first_name: string
  last_name: string
  email: string
  phone: string
  bike: Bike | null
  room: Room
  transport: Transport | null
  pickup: string | null
  double_with: DoubleWith | null
  roommate: string | null
  food: string[]
  allergies: string
  medical_notes: string
  photo_consent: boolean
  amount: number
  status: 'pending' | 'paid' | 'cancelled'
  paid_at: string | null
  document_number: string | null
  document_url: string | null
  whatsapp_consent: boolean
  is_test: boolean
}

type Filter = 'paid' | 'pending' | 'all'

const fmt = (iso: string) =>
  new Date(iso).toLocaleString('he-IL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })
const norm = (s: string) => s.replace(/\s+/g, ' ').trim()
const shekel = (n: number) => `${Number(n).toLocaleString('he-IL')} ₪`
const waLink = (phone: string, text: string) =>
  `https://wa.me/${phone.replace(/\D/g, '').replace(/^0/, '972')}?text=${encodeURIComponent(text)}`

const STATUS: Record<Reg['status'], { label: string; color: string }> = {
  paid: { label: 'שולם', color: '#b5e853' },
  pending: { label: 'לא השלים תשלום', color: '#f5bf1a' },
  cancelled: { label: 'בוטל', color: '#7a8f7d' },
}

export default function Darom2027AdminPage() {
  const user = useCoordinator()
  const [regs, setRegs] = useState<Reg[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<Filter>('paid')
  const [showTests, setShowTests] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())

  // Message composer (shared by email and WhatsApp).
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [includeGroup, setIncludeGroup] = useState(false)
  const [sendState, setSendState] = useState<'' | 'testing' | 'sending'>('')
  const [sendResult, setSendResult] = useState('')

  const load = useCallback(() => {
    supabase
      .from('darom_2027_registrations')
      .select('id, created_at, first_name, last_name, email, phone, bike, transport, pickup, room, double_with, roommate, food, allergies, medical_notes, photo_consent, amount, status, paid_at, document_number, document_url, whatsapp_consent, is_test')
      .order('created_at', { ascending: true })
      .then(({ data }) => {
        setRegs((data ?? []) as Reg[])
        setLoading(false)
      })
  }, [])

  useEffect(() => { if (user) load() }, [user, load])

  const visible = useMemo(
    () => regs.filter((r) =>
      (showTests || !r.is_test) &&
      r.status !== 'cancelled' &&
      (filter === 'all' || r.status === filter)),
    [regs, filter, showTests]
  )

  if (!user) return null

  const real = regs.filter((r) => !r.is_test)
  const paid = real.filter((r) => r.status === 'paid')
  const pending = real.filter((r) => r.status === 'pending')
  const revenue = paid.reduce((s, r) => s + Number(r.amount), 0)
  const count = (pred: (r: Reg) => boolean) => paid.filter(pred).length

  const van = paid.filter((r) => r.transport === 'van').sort((a, b) => (a.paid_at ?? '').localeCompare(b.paid_at ?? ''))
  const recipients = visible.filter((r) => selected.has(r.id))
  const allSelected = visible.length > 0 && visible.every((r) => selected.has(r.id))
  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(visible.map((r) => r.id)))

  const waText = (r: Reg) => `היי ${r.first_name},\n${message.trim() || `לגבי ${TRIP_TITLE} (${TRIP_DATES}):`}\nבני, טבע בייק`

  async function sendEmail(test: boolean) {
    setSendResult('')
    if (!subject.trim()) return setSendResult('חסרה כותרת למייל')
    if (message.trim().length < 5) return setSendResult('ההודעה קצרה מדי')
    if (recipients.length === 0) return setSendResult('לא נבחרו נמענים. סמן נרשמים ברשימה.')
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) return setSendResult('פג תוקף ההתחברות, התחבר מחדש')
    if (!test && !confirm(`לשלוח את המייל ל-${recipients.length} נרשמים? אי אפשר לבטל אחרי השליחה.`)) return

    setSendState(test ? 'testing' : 'sending')
    try {
      const res = await fetch('/api/admin/darom-2027-message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ subject, message, includeGroup, ids: recipients.map((r) => r.id), testTo: test ? user?.email ?? '' : undefined }),
      })
      const d = await res.json()
      if (!d.ok) setSendResult(d.error || 'השליחה נכשלה')
      else if (test) setSendResult(`נשלח מייל בדיקה אליך (${user?.email ?? ''}).`)
      else setSendResult(`נשלח ל-${d.sent} מתוך ${d.total}.` + (d.failed?.length ? ` נכשל: ${d.failed.join(', ')}` : ''))
    } catch {
      setSendResult('השליחה נכשלה')
    }
    setSendState('')
  }

  const csv = () => {
    const head = ['נרשם', 'סטטוס', 'שם', 'טלפון', 'מייל', 'אופניים', 'הסעה', 'חדר', 'עם מי', 'אוכל', 'אלרגיות', 'רפואי', 'צילום', 'וואטסאפ', 'סכום', 'חשבונית']
    downloadCsv('טיול-הדרום-נרשמים.csv', head, visible.map((r) => [
      fmt(r.created_at), STATUS[r.status].label, `${r.first_name} ${r.last_name}`, r.phone, r.email,
      r.bike ? BIKES[r.bike] : '', transportText(r.transport, r.pickup), roomText(r.room, r.double_with, r.roommate), r.roommate ?? '', (r.food ?? []).join(', '),
      r.allergies, r.medical_notes, r.photo_consent ? 'מאשר' : 'לא', r.whatsapp_consent ? 'מאשר' : 'מייל בלבד',
      Number(r.amount), r.document_number ?? '',
    ]))
  }

  const box: React.CSSProperties = { background: '#141716', border: '1px solid #252b27', borderRadius: 12, padding: 16 }
  const btn: React.CSSProperties = {
    background: '#1a2114', color: '#b5e853', border: '1px solid #2f4020', borderRadius: 8, padding: '7px 14px',
    fontSize: 13, fontWeight: 600, fontFamily: 'Heebo, Arial, sans-serif', cursor: 'pointer', textDecoration: 'none', display: 'inline-block',
  }
  const input: React.CSSProperties = {
    background: '#0d0f0e', border: '1px solid #252b27', borderRadius: 8, color: '#e8efe9',
    fontFamily: 'Heebo, Arial, sans-serif', fontSize: 14, padding: '9px 12px', outline: 'none', width: '100%', boxSizing: 'border-box',
  }
  const stat = (title: string, value: string, sub?: string) => (
    <div style={box}>
      <div style={{ color: '#7a8f7d', fontSize: 12, marginBottom: 4 }}>{title}</div>
      <div style={{ fontSize: 24, fontWeight: 800 }}>{value}</div>
      {sub && <div style={{ fontSize: 12, color: '#7a8f7d' }}>{sub}</div>}
    </div>
  )
  const tab = (f: Filter, label: string) => (
    <button key={f} onClick={() => setFilter(f)} style={{ ...btn, ...(filter === f ? { background: '#b5e853', color: '#0d0f0e' } : {}) }}>{label}</button>
  )

  return (
    <div style={{ padding: 24, maxWidth: 1100, margin: '0 auto' }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginBottom: 20 }}>
        <div>
          <h2 style={{ margin: '0 0 3px', fontSize: 20, fontWeight: 800 }}>{TRIP_TITLE}</h2>
          <p style={{ color: '#7a8f7d', fontSize: 13, margin: 0 }}>{TRIP_DATES} · {loading ? 'טוען…' : `${paid.length} שילמו`}</p>
        </div>
        <div style={{ marginRight: 'auto', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button onClick={csv} style={btn}>ייצוא לאקסל</button>
          <a href="/admin/coordinator/paid-events" style={btn}>מחירים וקבוצת וואטסאפ</a>
          <a href="/darom-2027" target="_blank" rel="noopener noreferrer" style={btn}>דף ההרשמה ↗</a>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, marginBottom: 20 }}>
        {stat('שילמו', String(paid.length), 'מינימום 8 לטיול')}
        {stat('הכנסות', shekel(revenue))}
        {stat('חדרים', `${count((r) => r.room === 'double')} זוגי · ${count((r) => r.room === 'single')} יחיד`,
          `בזוגי: ${count((r) => r.room === 'double' && r.double_with !== 'open')} עם שותף · ${count((r) => r.double_with === 'open')} חדר פתוח`)}
        {stat('אופניים', `${count((r) => r.bike === 'electric')} חשמליים · ${count((r) => r.bike === 'regular')} רגילים`)}
        {stat('הסעה', `${Math.min(van.length, VAN_SEATS)} / ${VAN_SEATS}`, `${count((r) => r.transport === 'self')} מגיעים עצמאית${van.length > VAN_SEATS ? ` · ${van.length - VAN_SEATS} בהמתנה` : ''}`)}
        {stat('לא השלימו תשלום', String(pending.length), 'מילאו טופס ולא שילמו')}
      </div>

      {/* ── Van: seats by payment order ── */}
      {van.length > 0 && (
        <div style={{ ...box, marginBottom: 20 }}>
          <b style={{ display: 'block', marginBottom: 10 }}>🚐 הסעה, לפי סדר התשלום ({VAN_SEATS} מקומות)</b>
          <div style={{ display: 'grid', gap: 4, fontSize: 13 }}>
            {van.map((r, i) => (
              <div key={r.id} style={{ color: i < VAN_SEATS ? '#e8efe9' : '#f5bf1a' }}>
                {i + 1}. {r.first_name} {r.last_name} · {r.pickup || 'משגב'} · {r.phone}{i >= VAN_SEATS ? ' · רשימת המתנה' : ''}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Rooming: doubles with a named partner, and open doubles to pair up ── */}
      {paid.some((r) => r.room === 'double') && (
        <div style={{ ...box, marginBottom: 20 }}>
          <b style={{ display: 'block', marginBottom: 10 }}>🛏️ שיבוץ חדרים זוגיים (מי ששילם)</b>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16, fontSize: 13 }}>
            <div>
              <div style={{ color: '#7a8f7d', marginBottom: 6 }}>עם שותף/ה שבחרו</div>
              {paid.filter((r) => r.room === 'double' && r.double_with !== 'open').map((r) => {
                const found = paid.some((o) => o.id !== r.id && norm(`${o.first_name} ${o.last_name}`) === norm(r.roommate ?? ''))
                return (
                  <div key={r.id} style={{ marginBottom: 4 }}>
                    {r.first_name} {r.last_name} ← {r.roommate || 'לא צוין'}{' '}
                    <span style={{ color: found ? '#b5e853' : '#f5bf1a' }}>{found ? '✓ נרשם/ה ושילם/ה' : 'לא נמצא/ה ברשימת המשלמים'}</span>
                  </div>
                )
              })}
            </div>
            <div>
              <div style={{ color: '#7a8f7d', marginBottom: 6 }}>חדר פתוח, צריך לשבץ ({count((r) => r.double_with === 'open')})</div>
              {paid.filter((r) => r.double_with === 'open').map((r) => (
                <div key={r.id} style={{ marginBottom: 4 }}>{r.first_name} {r.last_name}</div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── Message composer ── */}
      <div style={{ ...box, marginBottom: 20 }}>
        <b style={{ display: 'block', marginBottom: 10 }}>✉️ הודעה לנרשמים</b>
        <input style={{ ...input, marginBottom: 8 }} placeholder="כותרת (למייל)" value={subject} onChange={(e) => setSubject(e.target.value)} />
        <textarea style={{ ...input, minHeight: 110, marginBottom: 8, resize: 'vertical' }} placeholder="תוכן ההודעה" value={message} onChange={(e) => setMessage(e.target.value)} />
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, color: '#aebfb1', marginBottom: 12 }}>
          <input type="checkbox" checked={includeGroup} onChange={(e) => setIncludeGroup(e.target.checked)} />
          לצרף למייל כפתור לקבוצת הוואטסאפ (רק למי ששילם)
        </label>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <button style={btn} disabled={!!sendState} onClick={() => sendEmail(true)}>{sendState === 'testing' ? 'שולח…' : 'מייל בדיקה אליי'}</button>
          <button style={{ ...btn, background: '#b5e853', color: '#0d0f0e' }} disabled={!!sendState} onClick={() => sendEmail(false)}>
            {sendState === 'sending' ? 'שולח…' : `שליחה במייל ל-${recipients.length} שסומנו`}
          </button>
          {sendResult && <span style={{ fontSize: 13, color: '#e8efe9' }}>{sendResult}</span>}
        </div>
        <p style={{ color: '#7a8f7d', fontSize: 12, margin: '10px 0 0' }}>
          וואטסאפ: הכפתור הירוק ליד כל נרשם פותח את וואטסאפ עם ההודעה הזו, ושולחים משם. הכפתור מופיע רק למי שאישר עדכונים בוואטסאפ.
        </p>
      </div>

      {/* ── Registrants ── */}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
        {tab('paid', `שילמו (${paid.length})`)}
        {tab('pending', `לא השלימו (${pending.length})`)}
        {tab('all', 'הכל')}
        <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13, color: '#7a8f7d', marginRight: 8 }}>
          <input type="checkbox" checked={showTests} onChange={(e) => setShowTests(e.target.checked)} /> להציג הרשמות בדיקה
        </label>
        <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13, marginRight: 'auto' }}>
          <input type="checkbox" checked={allSelected} onChange={toggleAll} /> לסמן את כולם
        </label>
      </div>

      {!loading && visible.length === 0 && <p style={{ color: '#7a8f7d' }}>אין נרשמים להצגה.</p>}

      <div style={{ display: 'grid', gap: 10 }}>
        {visible.map((r) => (
          <div key={r.id} style={{ ...box, padding: 14 }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <input type="checkbox" checked={selected.has(r.id)} onChange={() => toggle(r.id)} aria-label={`לסמן את ${r.first_name}`} />
              <button onClick={() => setOpen(open === r.id ? null : r.id)} style={{ background: 'none', border: 'none', color: '#e8efe9', fontSize: 15, fontWeight: 700, cursor: 'pointer', padding: 0, fontFamily: 'inherit' }}>
                {r.first_name} {r.last_name} {open === r.id ? '▴' : '▾'}
              </button>
              <span style={{ fontSize: 12, color: STATUS[r.status].color, border: `1px solid ${STATUS[r.status].color}66`, borderRadius: 999, padding: '2px 10px' }}>{STATUS[r.status].label}</span>
              {r.is_test && <span style={{ fontSize: 12, color: '#f87171' }}>בדיקה</span>}
              <span style={{ fontSize: 13, color: '#aebfb1' }}>{roomText(r.room, r.double_with, r.roommate)} · {r.bike ? BIKES[r.bike] : '—'} · {transportText(r.transport, r.pickup)}</span>
              <span style={{ marginRight: 'auto', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <a href={`tel:${r.phone}`} style={btn}>{r.phone}</a>
                <a href={`mailto:${r.email}`} style={btn}>מייל</a>
                {r.whatsapp_consent
                  ? <a href={waLink(r.phone, waText(r))} target="_blank" rel="noopener noreferrer" style={{ ...btn, background: '#1FA855', color: '#fff', border: 'none' }}>וואטסאפ</a>
                  : <span style={{ fontSize: 12, color: '#7a8f7d', alignSelf: 'center' }}>מייל בלבד</span>}
              </span>
            </div>
            {open === r.id && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '6px 20px', marginTop: 12, fontSize: 13, color: '#cfdad1' }}>
                <div><b>מייל:</b> {r.email}</div>
                <div><b>נרשם:</b> {fmt(r.created_at)}</div>
                        <div><b>אוכל:</b> {(r.food ?? []).join(', ')}</div>
                <div><b>אלרגיות:</b> {r.allergies}</div>
                <div><b>רפואי:</b> {r.medical_notes}</div>
                <div><b>צילום:</b> {r.photo_consent ? 'מאשר' : 'לא מאשר'}</div>
                <div><b>עדכונים בוואטסאפ:</b> {r.whatsapp_consent ? 'מאשר' : 'לא (מייל בלבד)'}</div>
                <div><b>סכום:</b> {shekel(r.amount)}{r.paid_at ? ` · שולם ${fmt(r.paid_at)}` : ''}</div>
                <div><b>חשבונית:</b> {r.document_number
                  ? (r.document_url ? <a href={r.document_url} target="_blank" rel="noopener noreferrer" style={{ color: '#b5e853' }}>{r.document_number}</a> : r.document_number)
                  : '—'}</div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
