'use client'

import { useState } from 'react'
import PrivacyNotice from '@/components/PrivacyNotice'
import { CANCEL_ACTIVITIES, CANCEL_EMAIL, CANCEL_PHONE } from '@/lib/cancellation'

const input = 'w-full rounded-lg p-3 border'
const inputStyle = { background: '#0C1814', borderColor: '#7E948A', color: '#F5F2EE' }
const label = 'block text-sm font-bold mb-1'

export default function CancelForm() {
  const [f, setF] = useState({ name: '', phone: '', email: '', activity: '', registered: '', details: '', website: '' })
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [reference, setReference] = useState<string | null>(null)
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }))

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (!f.name.trim()) return setError('חסר שם מלא')
    if (f.phone.replace(/\D/g, '').length < 9) return setError('מספר הטלפון לא תקין')
    if (!f.activity) return setError('בחרו מה לבטל')
    setSending(true)
    const failed = `הבקשה לא נשלחה. נסו שוב, או בטלו בטלפון ${CANCEL_PHONE} או במייל ${CANCEL_EMAIL}.`
    try {
      const res = await fetch('/api/cancel-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(f),
      })
      const data = await res.json().catch(() => null)
      if (res.ok && data?.ok) setReference(data.reference ?? '')
      else setError(res.status === 400 && data?.error ? data.error : failed)
    } catch {
      setError(failed)
    }
    setSending(false)
  }

  if (reference !== null) {
    return (
      <div role="status" className="rounded-2xl p-6 border space-y-2" style={{ background: '#152A1E', borderColor: '#F06BB5' }}>
        <p className="text-xl font-black">קיבלנו את בקשת הביטול</p>
        {reference && <p>מספר הבקשה: <b dir="ltr">{reference}</b></p>}
        <p style={{ color: '#D8E2DC' }}>
          שמרו את המספר או צילום מסך. נחזור אליכם בטלפון. ההחזר עצמו נעשה אחרי שנבדוק את ההרשמה, ולא אוטומטית.
        </p>
      </div>
    )
  }

  return (
    <form onSubmit={submit} noValidate className="rounded-2xl p-5 border space-y-4" style={{ background: '#152A1E', borderColor: '#1F3D2A' }}>
      <h2 className="text-xl font-black">טופס ביטול</h2>
      <div>
        <label className={label} htmlFor="cx-name">שם מלא של מי שנרשם *</label>
        <input id="cx-name" className={input} style={inputStyle} required autoComplete="name" value={f.name} onChange={(e) => set('name', e.target.value)} />
      </div>
      <div>
        <label className={label} htmlFor="cx-phone">טלפון *</label>
        <input id="cx-phone" className={input} style={inputStyle} required type="tel" dir="ltr" autoComplete="tel" value={f.phone} onChange={(e) => set('phone', e.target.value)} />
      </div>
      <div>
        <label className={label} htmlFor="cx-email">מייל</label>
        <input id="cx-email" className={input} style={inputStyle} type="email" dir="ltr" autoComplete="email" value={f.email} onChange={(e) => set('email', e.target.value)} />
      </div>
      <div>
        <label className={label} htmlFor="cx-activity">מה לבטל? *</label>
        <select id="cx-activity" className={input} style={inputStyle} required value={f.activity} onChange={(e) => set('activity', e.target.value)}>
          <option value="">בחרו</option>
          {CANCEL_ACTIVITIES.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
      </div>
      <div>
        <label className={label} htmlFor="cx-registered">מתי נרשמתם?</label>
        <input id="cx-registered" className={input} style={{ ...inputStyle, colorScheme: 'dark' }} type="date" value={f.registered} onChange={(e) => set('registered', e.target.value)} />
      </div>
      <div>
        <label className={label} htmlFor="cx-details">משהו שחשוב שנדע? (אין חובה להסביר למה מבטלים)</label>
        <textarea id="cx-details" className={input} style={inputStyle} rows={3} maxLength={700} value={f.details} onChange={(e) => set('details', e.target.value)} />
      </div>
      <div className="hidden" aria-hidden="true">
        <label htmlFor="cx-website">Website</label>
        <input id="cx-website" tabIndex={-1} autoComplete="off" value={f.website} onChange={(e) => set('website', e.target.value)} />
      </div>

      <PrivacyNotice purpose="לטיפול בבקשת הביטול" missing="לטפל בבקשה" style={{ color: '#D8E2DC', borderColor: '#3B5A47' }} />

      {error && <p role="alert" className="font-bold" style={{ color: '#FFB4A8' }}>{error}</p>}
      <button type="submit" disabled={sending} className="w-full rounded-xl py-3.5 text-lg font-black text-white disabled:opacity-60" style={{ background: '#D4288A' }}>
        {sending ? 'שולחים…' : 'שליחת בקשת ביטול'}
      </button>
    </form>
  )
}
