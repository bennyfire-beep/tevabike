'use client'
import { useState, useSyncExternalStore } from 'react'
import { MAX_EMAIL, MAX_FIRST_NAME, MAX_LAST_NAME, parseIsraeliId } from '@/lib/payment-links'

const noop = () => () => {}

const field = 'w-full rounded-lg px-3 py-3 text-base outline-none border focus:border-[#D9A25F] bg-[#0B1628] border-[#33486B] text-[#F4EBDD]'

export default function PayForm({ code, name }: { code: string; name: string }) {
  const [firstDefault, ...rest] = name.trim().split(/\s+/)
  // False until the page's script is running. A tap before that would submit the
  // form the browser's own way: reload the page with the details in the URL.
  const ready = useSyncExternalStore(noop, () => true, () => false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')
    const data = Object.fromEntries(new FormData(e.currentTarget))
    if (!parseIsraeliId(data.id_number)) return setError('מספר תעודת זהות לא תקין. בדקו את הספרות, כולל ספרת הביקורת.')
    setBusy(true)
    try {
      const res = await fetch(`/api/pay/${code}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
      const d = await res.json()
      if (res.ok && d.payUrl) { window.location.assign(d.payUrl); return }
      setError(d.error ?? 'משהו השתבש. נסו שוב.')
    } catch {
      setError('אין חיבור. בדקו את האינטרנט ונסו שוב.')
    }
    setBusy(false)
  }

  return (
    <form onSubmit={submit} className="space-y-4 text-right">
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm space-y-1 block"><span>שם פרטי</span>
          <input name="first_name" required maxLength={MAX_FIRST_NAME} autoComplete="given-name" defaultValue={firstDefault} className={field} /></label>
        <label className="text-sm space-y-1 block"><span>שם משפחה</span>
          <input name="last_name" required maxLength={MAX_LAST_NAME} autoComplete="family-name" defaultValue={rest.join(' ')} className={field} /></label>
      </div>
      <label className="text-sm space-y-1 block"><span>תעודת זהות</span>
        <input name="id_number" dir="ltr" inputMode="numeric" required maxLength={11} autoComplete="off" className={field} /></label>
      <label className="text-sm space-y-1 block"><span>מייל (אליו תישלח החשבונית)</span>
        <input name="email" type="email" dir="ltr" required maxLength={MAX_EMAIL} autoComplete="email" className={field} /></label>
      <label className="text-sm space-y-1 block"><span>נייד</span>
        <input name="phone" type="tel" dir="ltr" required autoComplete="tel" className={field} /></label>
      {error && <p role="alert" className="text-sm font-bold" style={{ color: '#FFB4A8' }}>{error}</p>}
      <button disabled={busy || !ready} className="w-full rounded-xl px-6 py-4 text-lg font-bold disabled:opacity-60" style={{ background: '#D4288A', color: '#fff' }}>
        {busy ? 'פותחים את עמוד התשלום…' : 'לתשלום באשראי'}
      </button>
      <p className="text-xs text-center" style={{ color: '#C9D3E3' }}>פרטי הכרטיס מוזנים בעמוד המאובטח של iCredit ולא נשמרים אצלנו.</p>
    </form>
  )
}
