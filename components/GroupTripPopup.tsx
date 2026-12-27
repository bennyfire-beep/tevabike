'use client'
// מודעה בכניסה לעמוד מורזין VIP (/morzine-adults) בלבד: קבוצה סגורה שרוצה שנארגן לה חופשה משאירה פרטים.
// הפנייה נשמרת בלידים (app/api/leads) ונשלחת במייל, כמו טופס יצירת הקשר.
// מוצגת פעם אחת לגולש, ושוב רק אחרי 30 יום.
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { GROUP_TRIP_INTEREST } from '@/lib/leads'

const PAGES = ['/morzine-adults']
const SEEN_KEY = 'tb_group_trip_seen'
const SHOW_AGAIN_MS = 30 * 24 * 60 * 60 * 1000
const DELAY_MS = 2500
const PINK = '#db2777'

const field: React.CSSProperties = {
  width: '100%', minHeight: 46, padding: '10px 12px', marginTop: 4, borderRadius: 10, border: '1.5px solid #8b9a92',
  background: '#fff', color: '#0c1814', fontSize: 16, fontFamily: 'inherit', boxSizing: 'border-box',
}

export default function GroupTripPopup() {
  const pathname = usePathname()
  const ref = useRef<HTMLDialogElement>(null)
  const [state, setState] = useState<'form' | 'sending' | 'sent'>('form')
  const [error, setError] = useState('')
  const here = PAGES.includes(pathname ?? '')

  useEffect(() => {
    if (!here) return
    try {
      if (Date.now() - Number(localStorage.getItem(SEEN_KEY) ?? 0) < SHOW_AGAIN_MS) return
    } catch { return } // no storage: it would come back on every page
    const t = setTimeout(() => {
      // Never on top of the registration chat or the contact form.
      if (document.querySelector('[role="dialog"], dialog[open]')) return
      ref.current?.showModal()
      try { localStorage.setItem(SEEN_KEY, String(Date.now())) } catch { /* shown anyway */ }
    }, DELAY_MS)
    return () => clearTimeout(t)
  }, [here])

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const v = (k: string) => String(f.get(k) ?? '').trim()
    if (v('phone').replace(/\D/g, '').length < 9) { setError('מספר הטלפון לא נראה תקין.'); return }
    setError(''); setState('sending')
    let utm = {}
    try { utm = JSON.parse(sessionStorage.getItem('tb_utm') ?? '{}') } catch { /* no tags */ }
    try {
      const r = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...utm, full_name: v('full_name'), phone: v('phone'), message: v('message'), interest: GROUP_TRIP_INTEREST }),
      })
      if (r.ok) { setState('sent'); return }
    } catch { /* shown below */ }
    setState('form'); setError('הפרטים לא נשלחו. נסו שוב, או התקשרו לטל: 050-5358071.')
  }

  if (!here) return null
  return (
    <dialog
      ref={ref} dir="rtl" aria-labelledby="gt-title"
      onClick={(e) => { if (e.target === e.currentTarget) ref.current?.close() }}
      style={{ margin: 'auto', padding: 0, border: 'none', borderRadius: 18, width: 'min(440px, calc(100vw - 32px))', maxHeight: 'calc(100dvh - 32px)', overflowY: 'auto', background: '#f5f2ee', color: '#0c1814', fontFamily: 'Heebo, Arial, sans-serif' }}
    >
      <style>{'dialog::backdrop{background:rgba(8,16,13,.65)}'}</style>
      <div style={{ position: 'relative' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/morzine/ride-dentsdumidi.jpg" alt="" style={{ width: '100%', height: 150, objectFit: 'cover', display: 'block' }} />
        <button type="button" onClick={() => ref.current?.close()} aria-label="סגירה"
          style={{ position: 'absolute', top: 10, left: 10, width: 44, height: 44, borderRadius: 22, border: 'none', background: 'rgba(12,24,20,.8)', color: '#fff', fontSize: 18, cursor: 'pointer' }}>✕</button>
      </div>
      <div style={{ padding: '20px 22px 24px' }}>
        <h2 id="gt-title" style={{ margin: '0 0 8px', fontSize: 24, fontWeight: 900, lineHeight: 1.25 }}>
          {state === 'sent' ? 'קיבלנו, נחזור אליכם' : 'קבוצה סגורה? נארגן לכם את החופשה הבאה'}
        </h2>
        {state === 'sent' ? (
          <>
            <p style={{ margin: '0 0 18px', fontSize: 16, lineHeight: 1.6 }}>הפרטים אצלנו. ניצור קשר כדי לתכנן יחד את החופשה.</p>
            <button type="button" onClick={() => ref.current?.close()} style={{ width: '100%', minHeight: 50, border: 'none', borderRadius: 12, background: PINK, color: '#fff', fontSize: 17, fontWeight: 800, fontFamily: 'inherit', cursor: 'pointer' }}>סגירה</button>
          </>
        ) : (
          <form onSubmit={submit} style={{ display: 'grid', gap: 12 }}>
            <p style={{ margin: 0, fontSize: 16, lineHeight: 1.6 }}>חופשת רכיבה לקבוצה שלכם, בארץ או בחו&quot;ל. אנחנו הכתובת. השאירו פרטים ונחזור אליכם.</p>
            <label style={{ fontSize: 15, fontWeight: 700 }}>שם<input name="full_name" required maxLength={100} autoComplete="name" style={field} /></label>
            <label style={{ fontSize: 15, fontWeight: 700 }}>טלפון<input name="phone" type="tel" required maxLength={30} autoComplete="tel" style={{ ...field, textAlign: 'right' }} /></label>
            <label style={{ fontSize: 15, fontWeight: 700 }}>כמה אתם, לאן ומתי? (לא חובה)<input name="message" maxLength={500} style={field} /></label>
            {error && <p role="alert" style={{ margin: 0, color: '#a11212', fontSize: 15 }}>{error}</p>}
            <button type="submit" disabled={state === 'sending'} style={{ minHeight: 50, border: 'none', borderRadius: 12, background: PINK, color: '#fff', fontSize: 17, fontWeight: 800, fontFamily: 'inherit', cursor: 'pointer', opacity: state === 'sending' ? 0.6 : 1 }}>
              {state === 'sending' ? 'שולח…' : 'חזרו אליי'}
            </button>
          </form>
        )}
      </div>
    </dialog>
  )
}
