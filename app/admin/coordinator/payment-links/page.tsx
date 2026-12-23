'use client'
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useCoordinator } from '@/lib/coordinator-context'
import { MAX_DESCRIPTION, parseAmount, shekels, type PaymentLink } from '@/lib/payment-links'

// ============================================================
// קישור לתשלום — מזינים סכום ומקבלים קישור לתשלום באשראי (iCredit)
// נתיב: app/admin/coordinator/payment-links/page.tsx
// אחרי תשלום הקישור מסומן "שולם" עם מספר החשבונית מרווחית.
// ============================================================

const fmt = (iso: string) =>
  new Date(iso).toLocaleString('he-IL', { day: 'numeric', month: 'numeric', year: '2-digit', hour: '2-digit', minute: '2-digit' })

const payUrl = (l: PaymentLink) => `${window.location.origin}/pay/${l.code}`

const waLink = (l: PaymentLink) => {
  const phone = (l.customer_phone ?? '').replace(/\D/g, '').replace(/^0/, '972')
  const text = `היי${l.customer_name ? ` ${l.customer_name}` : ''}, קישור לתשלום באשראי לטבע בייק\n${l.description}: ${shekels(l.amount)}\n${payUrl(l)}`
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`
}

async function api(method: string, body?: unknown) {
  const { data: { session } } = await supabase.auth.getSession()
  try {
    const res = await fetch('/api/admin/payment-links', {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token ?? ''}` },
      body: body ? JSON.stringify(body) : undefined,
    })
    return await res.json()
  } catch {
    return { ok: false, error: 'אין חיבור לשרת. נסו שוב.' }
  }
}

const STATUS = {
  open: { text: 'ממתין לתשלום', color: '#fbbf24' },
  paid: { text: 'שולם', color: '#b5e853' },
  cancelled: { text: 'בוטל', color: '#7a8f7d' },
}

const input: React.CSSProperties = {
  background: '#0d0f0e', border: '1px solid #252b27', borderRadius: 8, color: '#e8efe9',
  fontFamily: 'Heebo, Arial, sans-serif', fontSize: 16, padding: '10px 12px', outline: 'none', width: '100%', boxSizing: 'border-box',
}
const lbl: React.CSSProperties = { display: 'block', color: '#7a8f7d', fontSize: 12, fontWeight: 700 }
const card: React.CSSProperties = { background: '#141716', border: '1px solid #252b27', borderRadius: 12, padding: 20, marginBottom: 12 }
const btn: React.CSSProperties = {
  background: '#1a2114', color: '#b5e853', border: '1px solid #2f4020', borderRadius: 8, padding: '9px 16px',
  fontSize: 14, fontWeight: 700, fontFamily: 'Heebo, Arial, sans-serif', cursor: 'pointer', textDecoration: 'none',
}
const EMPTY = { amount: '', description: '', customer_name: '', customer_phone: '' }

export default function PaymentLinksPage() {
  const user = useCoordinator()
  const [links, setLinks] = useState<PaymentLink[]>([])
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState(EMPTY)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [newId, setNewId] = useState<string | null>(null)

  const load = useCallback(() => {
    api('GET').then((d) => {
      if (d.ok) setLinks(d.links)
      else setError(d.error)
      setLoading(false)
    })
  }, [])
  useEffect(() => { if (user) load() }, [user, load])

  if (!user) return null

  async function create(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (parseAmount(form.amount) === null) return setError('סכום לא תקין')
    setSaving(true)
    const d = await api('POST', form)
    setSaving(false)
    if (!d.ok) return setError(d.error)
    setForm(EMPTY)
    setNewId(d.link.id)
    setLinks((ls) => [d.link, ...ls])
  }

  async function cancel(l: PaymentLink) {
    if (!window.confirm(`לבטל את הקישור של ${shekels(l.amount)} עבור ${l.description}?`)) return
    setError('')
    const d = await api('PATCH', { id: l.id })
    if (!d.ok) setError(d.error)
    load()
  }

  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }))

  return (
    <div style={{ padding: 24, maxWidth: 900, margin: '0 auto' }}>
      <h2 style={{ margin: '0 0 4px', fontSize: 20, fontWeight: 800 }}>קישור לתשלום</h2>
      <p style={{ color: '#7a8f7d', fontSize: 13, margin: '0 0 20px', lineHeight: 1.6 }}>
        מזינים סכום, מקבלים קישור ושולחים ללקוח. הלקוח משלם באשראי ב-iCredit, והחשבונית יוצאת מרווחית ונשלחת אליו במייל.
        כל קישור מיועד לתשלום אחד.
      </p>

      <form onSubmit={create} style={card}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14, marginBottom: 16 }}>
          <label style={lbl}>סכום (₪, כולל מע״מ)
            <input style={{ ...input, marginTop: 6, fontSize: 22, fontWeight: 800 }} inputMode="decimal" required value={form.amount} onChange={set('amount')} /></label>
          <label style={lbl}>עבור מה (מופיע בחשבונית)
            <input style={{ ...input, marginTop: 6 }} required maxLength={MAX_DESCRIPTION} value={form.description} onChange={set('description')} /></label>
          <label style={lbl}>שם הלקוח (לא חובה)
            <input style={{ ...input, marginTop: 6 }} maxLength={50} value={form.customer_name} onChange={set('customer_name')} /></label>
          <label style={lbl}>נייד לשליחה בוואטסאפ (לא חובה)
            <input style={{ ...input, marginTop: 6 }} dir="ltr" type="tel" maxLength={20} value={form.customer_phone} onChange={set('customer_phone')} /></label>
        </div>
        <button disabled={saving} style={{ ...btn, background: '#b5e853', color: '#0d0f0e' }}>{saving ? 'יוצר…' : 'יצירת קישור'}</button>
        {error && <span role="alert" style={{ color: '#f87171', fontSize: 13, marginInlineStart: 12 }}>{error}</span>}
      </form>

      {loading ? <p style={{ color: '#7a8f7d' }}>טוען...</p> : links.length === 0 ? <p style={{ color: '#7a8f7d' }}>עוד לא נוצרו קישורים.</p> :
        links.map((l) => <LinkCard key={l.id} l={l} isNew={l.id === newId} onCancel={() => cancel(l)} />)}
    </div>
  )
}

function LinkCard({ l, isNew, onCancel }: { l: PaymentLink; isNew: boolean; onCancel: () => void }) {
  const [copied, setCopied] = useState(false)
  const st = STATUS[l.status]

  async function copy() {
    try {
      await navigator.clipboard.writeText(payUrl(l))
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('העתיקו את הקישור:', payUrl(l))
    }
  }

  return (
    <div style={{ ...card, borderColor: isNew ? '#b5e853' : '#252b27' }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'baseline', flexWrap: 'wrap' }}>
        <b style={{ fontSize: 18 }}>{shekels(l.amount)}</b>
        <span style={{ fontSize: 14 }}>{l.description}</span>
        <span style={{ marginInlineStart: 'auto', color: st.color, fontSize: 13, fontWeight: 700 }}>{st.text}</span>
      </div>
      <p style={{ color: '#7a8f7d', fontSize: 13, margin: '6px 0 0' }}>
        {[l.customer_name, l.customer_phone, l.customer_email, l.paid_at ? `שולם ${fmt(l.paid_at)}` : `נוצר ${fmt(l.created_at)}`].filter(Boolean).join(' · ')}
      </p>
      {l.status === 'paid' && (
        <p style={{ fontSize: 13, margin: '8px 0 0' }}>
          {!l.document_number ? <span style={{ color: '#f87171' }}>לא התקבל מספר חשבונית. לבדוק ברווחית.</span>
            : l.document_url ? <a href={l.document_url} target="_blank" rel="noopener noreferrer" style={{ color: '#b5e853' }}>חשבונית מס קבלה {l.document_number} ↗</a>
            : `חשבונית מס קבלה ${l.document_number}`}
        </p>
      )}
      {l.status === 'open' && (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 14 }}>
          <a href={waLink(l)} target="_blank" rel="noopener noreferrer" style={btn}>שליחה בוואטסאפ</a>
          <button onClick={copy} style={btn}>{copied ? 'הועתק ✓' : 'העתקת קישור'}</button>
          <button onClick={onCancel} style={{ ...btn, background: 'transparent', color: '#7a8f7d', borderColor: '#252b27' }}>ביטול</button>
        </div>
      )}
    </div>
  )
}
