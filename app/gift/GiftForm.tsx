'use client'
import { useState, useSyncExternalStore } from 'react'
import { MAX_EMAIL, MAX_FIRST_NAME, MAX_LAST_NAME, shekels } from '@/lib/payment-links'
import { MAX_GIFT, MAX_GIFT_MESSAGE, MAX_GIFT_NAME, MIN_GIFT, PRESETS, parseGiftAmount } from '@/lib/gift-cards'
import GiftCardFace from './GiftCardFace'

const noop = () => () => {}
const field = 'w-full rounded-lg px-3 py-3 text-base outline-none border focus:border-[#D4288A] bg-[#0C1814] border-[#38574A] text-[#F5F2EE]'

export default function GiftForm({ failed }: { failed: boolean }) {
  // False until the page's script is running, so an early tap cannot submit
  // the form the browser's own way, with the details in the URL.
  const ready = useSyncExternalStore(noop, () => true, () => false)
  const [amount, setAmount] = useState<string>('300')
  const [custom, setCustom] = useState(false)
  const [to, setTo] = useState('')
  const [from, setFrom] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(failed ? 'התשלום לא עבר. אפשר לנסות שוב.' : '')
  const value = parseGiftAmount(amount)

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')
    if (value === null) return setError(`אפשר לבחור סכום בשקלים שלמים, בין ${MIN_GIFT} ל-${MAX_GIFT}`)
    const data = { ...Object.fromEntries(new FormData(e.currentTarget)), amount: value }
    setBusy(true)
    try {
      const res = await fetch('/api/gift', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
      const d = await res.json()
      if (res.ok && d.payUrl) { window.location.assign(d.payUrl); return }
      setError(d.error ?? 'משהו השתבש. נסו שוב.')
    } catch {
      setError('אין חיבור. בדקו את האינטרנט ונסו שוב.')
    }
    setBusy(false)
  }

  const chip = (on: boolean) => ({ background: on ? '#D4288A' : '#152A1E', borderColor: on ? '#D4288A' : '#38574A', color: '#fff' })

  return (
    <div className="grid gap-8 md:grid-cols-2 md:items-start">
      <div className="md:sticky md:top-24">
        <GiftCardFace amount={value ?? 0} to={to || 'למי המתנה?'} from={from || '…'} message={message} />
      </div>

      <form onSubmit={submit} className="space-y-5 text-right">
        <fieldset>
          <legend className="text-sm font-bold mb-2">סכום</legend>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <button key={p} type="button" aria-pressed={!custom && value === p} onClick={() => { setCustom(false); setAmount(String(p)) }}
                className="rounded-lg border px-4 py-3 font-bold" style={chip(!custom && value === p)}>{shekels(p)}</button>
            ))}
            <button type="button" aria-pressed={custom} onClick={() => { setCustom(true); setAmount('') }}
              className="rounded-lg border px-4 py-3 font-bold" style={chip(custom)}>סכום אחר</button>
          </div>
          {custom && (
            <label className="text-sm space-y-1 block mt-3"><span>כמה? ({MIN_GIFT} עד {shekels(MAX_GIFT)})</span>
              <input autoFocus inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} className={field} /></label>
          )}
        </fieldset>

        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm space-y-1 block"><span>למי המתנה</span>
            <input name="recipient_name" required maxLength={MAX_GIFT_NAME} value={to} onChange={(e) => setTo(e.target.value)} className={field} /></label>
          <label className="text-sm space-y-1 block"><span>ממי</span>
            <input name="from_name" required maxLength={MAX_GIFT_NAME} value={from} onChange={(e) => setFrom(e.target.value)} className={field} /></label>
        </div>
        <label className="text-sm space-y-1 block"><span>ברכה (לא חובה)</span>
          <textarea name="message" rows={3} maxLength={MAX_GIFT_MESSAGE} value={message} onChange={(e) => setMessage(e.target.value)} className={field} /></label>

        <h2 className="font-bold pt-2">פרטי הקונה, לחשבונית</h2>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm space-y-1 block"><span>שם פרטי</span>
            <input name="first_name" required maxLength={MAX_FIRST_NAME} autoComplete="given-name" className={field} /></label>
          <label className="text-sm space-y-1 block"><span>שם משפחה</span>
            <input name="last_name" required maxLength={MAX_LAST_NAME} autoComplete="family-name" className={field} /></label>
        </div>
        <label className="text-sm space-y-1 block"><span>מייל (אליו יישלח הכרטיס)</span>
          <input name="email" type="email" dir="ltr" required maxLength={MAX_EMAIL} autoComplete="email" className={field} /></label>
        <label className="text-sm space-y-1 block"><span>נייד</span>
          <input name="phone" type="tel" dir="ltr" required autoComplete="tel" className={field} /></label>

        {error && <p role="alert" className="font-bold" style={{ color: '#FFB4A8' }}>{error}</p>}
        <button disabled={busy || !ready} className="w-full rounded-xl px-6 py-4 text-lg font-bold disabled:opacity-60" style={{ background: '#D4288A', color: '#fff' }}>
          {busy ? 'פותחים את עמוד התשלום…' : value ? `לתשלום ${shekels(value)}` : 'לתשלום'}
        </button>
        <p className="text-xs text-center" style={{ color: '#9FB3A8' }}>פרטי הכרטיס מוזנים בעמוד המאובטח של iCredit ולא נשמרים אצלנו.</p>
      </form>
    </div>
  )
}
