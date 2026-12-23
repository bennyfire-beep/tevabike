'use client'

import { useState } from 'react'
import PrivacyNotice from '@/components/PrivacyNotice'

// Volunteer parent sign-up for /open-session: name and phone (child's name and
// how they can help are optional). No payment. Saved by /api/open-session/volunteer.
// "website" is a honeypot field hidden from people.

export default function VolunteerForm() {
  const [f, setF] = useState({ parent_name: '', parent_phone: '', rider_name: '', note: '', website: '' })
  const [sending, setSending] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }))

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (!f.parent_name.trim()) return setError('חסר שם')
    if (f.parent_phone.replace(/\D/g, '').length < 9) return setError('מספר הטלפון לא תקין')
    setSending(true)
    try {
      const res = await fetch('/api/open-session/volunteer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(f),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) { setError(data?.error || 'לא הצלחנו לשלוח. נסו שוב.'); setSending(false); return }
      setDone(true)
    } catch {
      setError('לא הצלחנו לשלוח. בדקו את החיבור ונסו שוב.')
      setSending(false)
    }
  }

  if (done) {
    return (
      <div className="rounded-3xl bg-white p-8 text-center shadow-sm" role="status">
        <p className="text-2xl font-black mb-2">תודה! 🙌</p>
        <p>קיבלנו את הפרטים וניצור איתך קשר לפני המפגש.</p>
      </div>
    )
  }

  const input = 'w-full rounded-xl px-4 py-3 bg-white border-2 border-[#C9C2B8] outline-none focus:border-[var(--brand)]'
  const label = 'block font-bold mb-1.5'

  return (
    <form onSubmit={submit} noValidate className="rounded-3xl bg-white p-5 sm:p-8 space-y-4 shadow-sm border-2 border-[var(--brand)]">
      <div>
        <h2 className="text-2xl font-black">🙌 הורים מתנדבים מוזמנים!</h2>
        <p className="mt-1">הורים שבא להם להתנדב ולעזור, בעיקר על האש עם הילדים, מוזמנים להשאיר שם וטלפון וניצור קשר. אפשר גם לכתוב לנו בפרטי.</p>
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <label className={label} htmlFor="vol-name">שם ההורה *</label>
          <input id="vol-name" className={input} autoComplete="name" value={f.parent_name} onChange={(e) => set('parent_name', e.target.value)} />
        </div>
        <div>
          <label className={label} htmlFor="vol-phone">טלפון *</label>
          <input id="vol-phone" className={input} type="tel" inputMode="tel" dir="ltr" autoComplete="tel" value={f.parent_phone} onChange={(e) => set('parent_phone', e.target.value)} />
        </div>
        <div>
          <label className={label} htmlFor="vol-rider">שם הילד/ה (אם רוכב/ת איתנו)</label>
          <input id="vol-rider" className={input} autoComplete="off" value={f.rider_name} onChange={(e) => set('rider_name', e.target.value)} />
        </div>
        <div>
          <label className={label} htmlFor="vol-note">במה תוכלו לעזור?</label>
          <input id="vol-note" className={input} placeholder="על האש, התארגנות, צילום…" value={f.note} onChange={(e) => set('note', e.target.value)} />
        </div>
      </div>
      <div className="hidden" aria-hidden="true">
        <label htmlFor="vol-website">Website</label>
        <input id="vol-website" tabIndex={-1} autoComplete="off" value={f.website} onChange={(e) => set('website', e.target.value)} />
      </div>
      <PrivacyNotice
        purpose="ליצירת קשר עם הורים מתנדבים"
        missing="לחזור אליכם"
      />

      {error && <p role="alert" className="font-bold text-[#B42318]">{error}</p>}
      <button type="submit" disabled={sending}
        className="w-full rounded-2xl py-3.5 text-lg font-black text-[var(--dark)] bg-white border-2 border-[var(--dark)] hover:bg-[var(--off-white)] disabled:opacity-60 focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand)]">
        {sending ? 'שולחים…' : 'אני רוצה להתנדב ←'}
      </button>
    </form>
  )
}
