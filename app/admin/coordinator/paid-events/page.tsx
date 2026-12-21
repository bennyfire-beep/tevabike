'use client'
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useCoordinator } from '@/lib/coordinator-context'

// ============================================================
// אירועים בתשלום — מחירים וקישור לקבוצת וואטסאפ (טבלה paid_events)
// נתיב: app/admin/coordinator/paid-events/page.tsx
//
// לכל טיול/מחנה/סדנה שמשלמים עליו באתר דרך iCredit:
//  • המחירים נערכים כאן, לא בקוד. הטופס, עמוד התשלום והאימות מול iCredit
//    קוראים אותם מכאן.
//  • קישור לקבוצת וואטסאפ: פותחים את הקבוצה בוואטסאפ ומדביקים את קישור
//    ההזמנה. הוא נשלח לנרשם רק אחרי שהתשלום אושר והחשבונית יצאה — במייל
//    האישור ובדף התודה. שדה ריק = אין הזמנה לקבוצה.
// ============================================================

type PriceOption = { key: string; label: string; price: number }
type Ev = { slug: string; title: string; whatsapp_group_url: string | null; prices: PriceOption[]; updated_at: string }

const GROUP_URL = /^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]+$/
const PAGE: Record<string, string> = { 'darom-2027': '/darom-2027', hakpatzot: '/hakpatzot', 'sleep-and-ride-2027': '/sleep-and-ride-2027', 'open-session': '/open-session' }

const fmt = (iso: string) =>
  new Date(iso).toLocaleString('he-IL', { day: 'numeric', month: 'numeric', year: '2-digit', hour: '2-digit', minute: '2-digit' })

export default function PaidEventsPage() {
  const user = useCoordinator()
  const [events, setEvents] = useState<Ev[]>([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(() => {
    supabase.from('paid_events').select('*').order('updated_at', { ascending: false }).then(({ data }) => {
      setEvents((data ?? []) as Ev[])
      setLoading(false)
    })
  }, [])

  useEffect(() => { if (user) load() }, [user, load])

  if (!user) return null

  return (
    <div style={{ padding: 24, maxWidth: 900, margin: '0 auto' }}>
      <h2 style={{ margin: '0 0 4px', fontSize: 20, fontWeight: 800 }}>אירועים בתשלום</h2>
      <p style={{ color: '#7a8f7d', fontSize: 13, margin: '0 0 20px', lineHeight: 1.6 }}>
        מחירים וקישור לקבוצת הוואטסאפ של כל אירוע שמשלמים עליו באתר. הקישור לקבוצה נשלח לנרשם רק אחרי
        שהתשלום אושר ב-iCredit והחשבונית יצאה. שדה ריק = אין הזמנה לקבוצה.
      </p>
      {loading ? <p style={{ color: '#7a8f7d' }}>טוען...</p> : events.length === 0 ? <p style={{ color: '#7a8f7d' }}>אין אירועים.</p> :
        events.map((ev) => <EventCard key={ev.slug} ev={ev} onSaved={load} />)}
    </div>
  )
}

function EventCard({ ev, onSaved }: { ev: Ev; onSaved: () => void }) {
  const [title, setTitle] = useState(ev.title)
  const [url, setUrl] = useState(ev.whatsapp_group_url ?? '')
  const [prices, setPrices] = useState(ev.prices.map((p) => ({ ...p, price: String(p.price) })))
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  async function save() {
    setMsg(null)
    const link = url.trim()
    if (link && !GROUP_URL.test(link)) return setMsg({ ok: false, text: 'הקישור צריך להיות קישור הזמנה לקבוצה, בצורה https://chat.whatsapp.com/…' })
    if (!title.trim()) return setMsg({ ok: false, text: 'חסר שם לאירוע' })
    const parsed: PriceOption[] = []
    for (const p of prices) {
      const n = Number(p.price.replace(/[^\d.]/g, ''))
      if (!Number.isFinite(n) || n <= 0) return setMsg({ ok: false, text: `מחיר לא תקין: ${p.label}` })
      if (!p.label.trim()) return setMsg({ ok: false, text: 'לכל מחיר צריך שם' })
      parsed.push({ key: p.key, label: p.label.trim(), price: Math.round(n * 100) / 100 })
    }
    setSaving(true)
    const { data, error } = await supabase
      .from('paid_events')
      .update({ title: title.trim(), whatsapp_group_url: link || null, prices: parsed, updated_at: new Date().toISOString() })
      .eq('slug', ev.slug)
      .select('slug')
    setSaving(false)
    if (error || !data?.length) return setMsg({ ok: false, text: error?.message ?? 'השמירה לא עברה (אין הרשאה?)' })
    setMsg({ ok: true, text: 'נשמר. השינוי כבר באתר.' })
    onSaved()
  }

  const input: React.CSSProperties = {
    background: '#0d0f0e', border: '1px solid #252b27', borderRadius: 8, color: '#e8efe9',
    fontFamily: 'Heebo, Arial, sans-serif', fontSize: 14, padding: '9px 12px', outline: 'none', width: '100%', boxSizing: 'border-box',
  }
  const lbl: React.CSSProperties = { display: 'block', color: '#7a8f7d', fontSize: 12, fontWeight: 700, margin: '0 0 6px' }

  return (
    <div style={{ background: '#141716', border: '1px solid #252b27', borderRadius: 12, padding: 20, marginBottom: 16 }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 16 }}>
        <b style={{ fontSize: 16 }}>{ev.title}</b>
        {PAGE[ev.slug] && <a href={PAGE[ev.slug]} target="_blank" rel="noopener noreferrer" style={{ color: '#b5e853', fontSize: 13 }}>לדף ההרשמה ↗</a>}
        <span style={{ marginRight: 'auto', color: '#7a8f7d', fontSize: 12 }}>עודכן {fmt(ev.updated_at)}</span>
      </div>

      <label style={lbl}>שם האירוע (מופיע בהזמנה לקבוצה: &quot;אנא הצטרפו לקבוצת הוואטסאפ של …&quot;)</label>
      <input style={{ ...input, marginBottom: 14 }} value={title} onChange={(e) => setTitle(e.target.value)} />

      <label style={lbl}>קישור לקבוצת וואטסאפ</label>
      <input dir="ltr" style={{ ...input, marginBottom: 4 }} placeholder="https://chat.whatsapp.com/…" value={url} onChange={(e) => setUrl(e.target.value)} />
      <p style={{ color: '#7a8f7d', fontSize: 12, margin: '0 0 14px' }}>
        {url.trim() ? 'נשלח רק למי ששילם, אחרי שהחשבונית יצאה.' : 'ריק: הנרשמים לא יקבלו הזמנה לקבוצה.'}
      </p>

      <label style={lbl}>מחירים (₪, כולל מע״מ)</label>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10, marginBottom: 16 }}>
        {prices.map((p, i) => (
          <div key={p.key} style={{ display: 'flex', gap: 8 }}>
            <input style={{ ...input, flex: 2 }} value={p.label} aria-label="שם המחיר"
              onChange={(e) => setPrices((ps) => ps.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
            <input style={{ ...input, flex: 1 }} inputMode="decimal" value={p.price} aria-label={`מחיר ${p.label}`}
              onChange={(e) => setPrices((ps) => ps.map((x, j) => (j === i ? { ...x, price: e.target.value } : x)))} />
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <button onClick={save} disabled={saving} style={{
          background: '#1a2114', color: '#b5e853', border: '1px solid #2f4020', borderRadius: 8,
          padding: '9px 20px', fontSize: 14, fontWeight: 700, fontFamily: 'Heebo, Arial, sans-serif', cursor: 'pointer',
        }}>{saving ? 'שומר…' : 'שמירה'}</button>
        {msg && <span style={{ color: msg.ok ? '#b5e853' : '#f87171', fontSize: 13 }}>{msg.text}</span>}
      </div>
    </div>
  )
}
