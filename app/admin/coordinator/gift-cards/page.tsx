'use client'
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useCoordinator } from '@/lib/coordinator-context'
import { shekels } from '@/lib/payment-links'
import { balanceOf, hebDate, showCode, type GiftCard } from '@/lib/gift-cards'

// ============================================================
// גיפט קארד — כרטיסים שנמכרו, יתרות ומימוש
// נתיב: app/admin/coordinator/gift-cards/page.tsx
// ============================================================

async function api(method: string, body?: unknown) {
  const { data: { session } } = await supabase.auth.getSession()
  try {
    const res = await fetch('/api/admin/gift-cards', {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token ?? ''}` },
      body: body ? JSON.stringify(body) : undefined,
    })
    return await res.json()
  } catch {
    return { ok: false, error: 'אין חיבור לשרת. נסו שוב.' }
  }
}

const input: React.CSSProperties = {
  background: '#0d0f0e', border: '1px solid #252b27', borderRadius: 8, color: '#e8efe9',
  fontFamily: 'Heebo, Arial, sans-serif', fontSize: 16, padding: '10px 12px', outline: 'none', boxSizing: 'border-box',
}
const card: React.CSSProperties = { background: '#141716', border: '1px solid #252b27', borderRadius: 12, padding: 20, marginBottom: 12 }
const btn: React.CSSProperties = {
  background: '#1a2114', color: '#b5e853', border: '1px solid #2f4020', borderRadius: 8, padding: '9px 16px',
  fontSize: 14, fontWeight: 700, fontFamily: 'Heebo, Arial, sans-serif', cursor: 'pointer',
}
const dim: React.CSSProperties = { color: '#7a8f7d', fontSize: 13, margin: '6px 0 0' }

const squash = (s: string) => s.toLowerCase().replace(/[\s-]/g, '')

export default function GiftCardsPage() {
  const user = useCoordinator()
  const [cards, setCards] = useState<GiftCard[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')

  const load = useCallback(() => api('GET').then((d) => {
    if (d.ok) setCards(d.cards)
    else setError(d.error)
    setLoading(false)
  }), [])
  useEffect(() => { if (user) load() }, [user, load])

  if (!user) return null

  const live = cards.filter((c) => c.status === 'active')
  const sold = live.reduce((s, c) => s + Number(c.amount), 0)
  const open = live.reduce((s, c) => s + balanceOf(c.amount, c.gift_card_redemptions), 0)
  const shown = cards.filter((c) => squash([c.code, c.recipient_name, c.from_name, c.buyer_name, c.buyer_phone].join('|')).includes(squash(q)))

  return (
    <div style={{ padding: 24, maxWidth: 900, margin: '0 auto' }}>
      <h2 style={{ margin: '0 0 4px', fontSize: 20, fontWeight: 800 }}>גיפט קארד</h2>
      <p style={{ ...dim, margin: '0 0 16px', lineHeight: 1.6 }}>
        נמכרו {live.length} כרטיסים ב-{shekels(sold)}. עוד לא מומשו {shekels(open)}.
        החשבונית יצאה בקנייה, אז במימוש לא מוציאים חשבונית נוספת על הסכום שירד מהכרטיס.
      </p>
      <input style={{ ...input, width: '100%', marginBottom: 16 }} placeholder="חיפוש לפי קוד, שם או טלפון" aria-label="חיפוש" value={q} onChange={(e) => setQ(e.target.value)} />
      {error && <p role="alert" style={{ color: '#f87171' }}>{error}</p>}
      {loading ? <p style={dim}>טוען...</p> : !shown.length ? <p style={dim}>{q ? 'לא נמצא כרטיס מתאים.' : 'עוד לא נמכרו כרטיסים.'}</p> :
        shown.map((c) => <Row key={c.id} c={c} reload={load} />)}
    </div>
  )
}

function Row({ c, reload }: { c: GiftCard; reload: () => Promise<void> }) {
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const balance = balanceOf(c.amount, c.gift_card_redemptions)
  const used = [...c.gift_card_redemptions].sort((a, b) => a.created_at.localeCompare(b.created_at))

  async function run(method: string, body: object) {
    setBusy(true)
    setError('')
    const d = await api(method, { id: c.id, ...body })
    if (d.ok) { setAmount(''); setNote(''); await reload() } else setError(d.error)
    setBusy(false)
  }

  return (
    <div style={{ ...card, opacity: c.status === 'cancelled' ? 0.6 : 1 }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'baseline', flexWrap: 'wrap' }}>
        <b dir="ltr" style={{ fontSize: 16 }}>{showCode(c.code)}</b>
        <span style={{ fontSize: 14 }}>ל{c.recipient_name} · מ{c.from_name}</span>
        <span style={{ marginInlineStart: 'auto', fontWeight: 700, color: c.status === 'cancelled' ? '#7a8f7d' : balance > 0 ? '#b5e853' : '#7a8f7d' }}>
          {c.status === 'cancelled' ? 'בוטל' : balance > 0 ? `יתרה ${shekels(balance)} מתוך ${shekels(c.amount)}` : `מומש במלואו (${shekels(c.amount)})`}
        </span>
      </div>
      <p style={dim}>
        {[`קנייה: ${c.buyer_name}`, c.buyer_phone, c.buyer_email, c.paid_at && hebDate(c.paid_at), c.expires_at && `בתוקף עד ${hebDate(c.expires_at)}`].filter(Boolean).join(' · ')}
        {c.document_url && <> · <a href={c.document_url} target="_blank" rel="noopener noreferrer" style={{ color: '#b5e853' }}>חשבונית {c.document_number}</a></>}
      </p>
      {used.map((r) => <p key={r.id} style={dim}>{hebDate(r.created_at)}: {Number(r.amount) > 0 ? `מומשו ${shekels(r.amount)}` : `הוחזרו ליתרה ${shekels(-r.amount)}`} · {r.note}</p>)}

      {c.status === 'active' && (
        <form onSubmit={(e) => { e.preventDefault(); run('POST', { amount: Number(amount), note }) }}
          style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 14 }}>
          <input style={{ ...input, width: 110 }} inputMode="decimal" required placeholder="סכום" aria-label="סכום למימוש" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <input style={{ ...input, flex: '1 1 180px' }} required maxLength={200} placeholder="על מה? למשל: חוג ינואר" aria-label="על מה" value={note} onChange={(e) => setNote(e.target.value)} />
          <button disabled={busy} style={btn}>מימוש</button>
          {used.length > 0 && <button type="button" disabled={busy || !amount || !note} onClick={() => run('POST', { amount: -Number(amount), note })} style={{ ...btn, background: 'transparent', color: '#7a8f7d', borderColor: '#252b27' }}>החזרה ליתרה</button>}
          {balance === Number(c.amount) && <button type="button" disabled={busy} style={{ ...btn, background: 'transparent', color: '#7a8f7d', borderColor: '#252b27' }}
            onClick={() => { if (window.confirm('לבטל את הכרטיס? את הזיכוי ללקוח צריך לעשות ב-iCredit.')) run('PATCH', {}) }}>ביטול כרטיס</button>}
        </form>
      )}
      {error && <p role="alert" style={{ color: '#f87171', fontSize: 13 }}>{error}</p>}
    </div>
  )
}
