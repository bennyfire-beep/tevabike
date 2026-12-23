'use client'

import { useEffect, useState } from 'react'
import { WHATSAPP_OPTIN_LABEL } from '@/lib/whatsapp-optin'
import { WHATSAPP_CONSENT_LABEL } from '@/lib/whatsapp-consent'
import { CAPACITY, EVENT_SLUG, PARENT_DECLARATION, PHOTO, TEST_PRICE, TIERS, type Tier } from '@/lib/sleep-ride-2027'
import PrivacyNotice from '@/components/PrivacyNotice'

// Sign-up for /sleep-and-ride-2027, filled by a parent. On submit the API
// saves the registration and returns an iCredit payment page for the tier's
// price (final, VAT included); the parent is sent straight there. The place
// is held only once the payment goes through.
//
// Only the chosen tier is remembered (sessionStorage), so a parent who comes
// back after a failed payment finds it selected. No personal detail is stored
// in the browser.

type Form = {
  rider_first_name: string; rider_last_name: string; rider_age: string; rider_group: string
  parent_name: string; parent_phone: string; parent_email: string; city: string
  emergency_name: string; emergency_phone: string; allergies: string; medical_notes: string
  photo: 'yes' | 'no' | ''; consent_parent_name: string
}
const EMPTY: Form = {
  rider_first_name: '', rider_last_name: '', rider_age: '', rider_group: '',
  parent_name: '', parent_phone: '', parent_email: '', city: '',
  emergency_name: '', emergency_phone: '', allergies: '', medical_notes: '',
  photo: '', consent_parent_name: '',
}
const TIER_KEY = `tevabike:tier:${EVENT_SLUG}`

export type TierPrices = Record<Tier, number>

export default function RegisterForm({ prices, testCode }: { prices: TierPrices; testCode?: string }) {
  const [f, setF] = useState<Form>(EMPTY)
  const [tier, setTier] = useState<Tier | ''>('')
  const [consent, setConsent] = useState(false)
  const [whatsappConsent, setWhatsappConsent] = useState(false)
  const [whatsappOptin, setWhatsappOptin] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')

  // Restore the tier picked earlier in this tab (e.g. after a failed payment).
  useEffect(() => {
    let saved: string | null = null
    try { saved = sessionStorage.getItem(TIER_KEY) } catch { /* storage blocked */ }
    if (saved === 'member' || saved === 'guest') queueMicrotask(() => setTier(saved))
  }, [])

  const pickTier = (t: Tier) => {
    setTier(t)
    try { sessionStorage.setItem(TIER_KEY, t) } catch { /* storage blocked */ }
  }
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((p) => ({ ...p, [k]: v }))

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    const phoneOk = (p: string) => p.replace(/\D/g, '').length >= 9
    if (!f.rider_first_name.trim() || !f.rider_last_name.trim()) return setError('חסרים שם פרטי ושם משפחה של הרוכב/ת')
    if (!/^\d{1,2}$/.test(f.rider_age.trim())) return setError('יש למלא גיל')
    if (!tier) return setError('יש לבחור תעריף')
    if (!f.parent_name.trim()) return setError('חסר שם ההורה')
    if (!phoneOk(f.parent_phone)) return setError('מספר הנייד של ההורה לא תקין')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.parent_email.trim())) return setError('כתובת המייל לא תקינה')
    if (!f.city.trim()) return setError('חסר יישוב')
    if (!f.emergency_name.trim() || !phoneOk(f.emergency_phone)) return setError('יש למלא איש קשר לחירום וטלפון')
    if (!f.allergies.trim()) return setError('יש למלא אלרגיות ורגישויות למזון (אפשר לכתוב "אין")')
    if (!f.medical_notes.trim()) return setError('יש למלא צרכים רפואיים (אפשר לכתוב "אין")')
    if (!f.photo) return setError('יש לבחור אם מאשרים צילום ופרסום')
    if (!consent || !f.consent_parent_name.trim()) return setError('יש לאשר את הצהרת ההורה ולמלא את שם ההורה החותם')

    setSending(true)
    try {
      const res = await fetch('/api/sleep-and-ride-2027', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...f, tier, consent: true, whatsapp_consent: whatsappConsent, whatsapp_optin: whatsappOptin, test: testCode }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.payUrl) {
        setError(data?.error || 'לא הצלחנו לשלוח. נסו שוב.')
        setSending(false)
        return
      }
      window.location.href = data.payUrl
    } catch {
      setError('לא הצלחנו לשלוח. בדקו את החיבור ונסו שוב.')
      setSending(false)
    }
  }

  const input = 'w-full rounded-xl px-4 py-3 bg-white border-2 border-[#C9C2B8] outline-none focus:border-[var(--brand)]'
  const label = 'block font-bold mb-1.5'
  const h3 = 'text-lg font-black mb-3'

  const field = (k: keyof Form, text: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label className={label} htmlFor={`sr-${k}`}>{text}</label>
      <input id={`sr-${k}`} className={input} value={f[k]} onChange={(e) => set(k, e.target.value as never)} {...props} />
    </div>
  )

  return (
    <form onSubmit={submit} noValidate className="rounded-3xl bg-white p-5 sm:p-8 space-y-8 shadow-sm">
      <h2 className="text-2xl font-black">📝 הרשמה למחנה</h2>

      <fieldset>
        <legend className={h3}>תעריף למשתתף *</legend>
        <div className="grid sm:grid-cols-2 gap-3">
          {(Object.keys(TIERS) as Tier[]).map((k) => (
            <label key={k} className={`rounded-2xl p-4 border-2 cursor-pointer flex items-center gap-3 ${tier === k ? 'border-[var(--brand)] bg-[#D4288A12]' : 'border-[#C9C2B8]'}`}>
              <input type="radio" name="tier" value={k} checked={tier === k} onChange={() => pickTier(k)} className="w-5 h-5 accent-[var(--brand)]" />
              <span>
                <span className="block font-bold">{TIERS[k].label}</span>
                <span className="block text-2xl font-black text-[#A81E6C]">{prices[k]} ₪</span>
              </span>
            </label>
          ))}
        </div>
        <p className="text-sm mt-2">שני המחירים למשתתף, סופיים וכוללים מע״מ. עד {CAPACITY} משתתפים.</p>
      </fieldset>

      <fieldset>
        <legend className={h3}>פרטי הרוכב/ת</legend>
        <div className="grid sm:grid-cols-2 gap-3">
          {field('rider_first_name', 'שם פרטי *', { autoComplete: 'off' })}
          {field('rider_last_name', 'שם משפחה *', { autoComplete: 'off' })}
          {field('rider_age', 'גיל *', { inputMode: 'numeric', dir: 'ltr', maxLength: 2 })}
          {field('rider_group', 'קבוצה בטבע בייק (אם יש)')}
        </div>
      </fieldset>

      <fieldset>
        <legend className={h3}>פרטי ההורה</legend>
        <div className="grid sm:grid-cols-2 gap-3">
          {field('parent_name', 'שם ההורה *', { autoComplete: 'name' })}
          {field('parent_phone', 'נייד ההורה *', { type: 'tel', inputMode: 'tel', dir: 'ltr', autoComplete: 'tel' })}
          {field('parent_email', 'מייל (לאישור ולחשבונית) *', { type: 'email', dir: 'ltr', autoComplete: 'email' })}
          {field('city', 'יישוב *', { autoComplete: 'address-level2' })}
        </div>
      </fieldset>

      <fieldset>
        <legend className={h3}>איש קשר נוסף לחירום</legend>
        <div className="grid sm:grid-cols-2 gap-3">
          {field('emergency_name', 'שם *')}
          {field('emergency_phone', 'טלפון *', { type: 'tel', inputMode: 'tel', dir: 'ltr' })}
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className={h3}>בריאות ואוכל</legend>
        <p className="text-sm">אנחנו צריכים את הפרטים כדי לשמור על הבטיחות. מי רואה אותם כתוב בסוף הטופס.</p>
        {field('allergies', 'אלרגיות ורגישויות למזון *', { placeholder: 'אם אין, כתבו "אין"' })}
        <div>
          <label className={label} htmlFor="sr-medical_notes">צרכים רפואיים, תרופות או מגבלות *</label>
          <textarea id="sr-medical_notes" rows={3} className={input} placeholder='אם אין, כתבו "אין"'
            value={f.medical_notes} onChange={(e) => set('medical_notes', e.target.value)} />
        </div>
      </fieldset>

      <fieldset>
        <legend className={h3}>אישור צילום ופרסום ברשתות של טבע בייק *</legend>
        <div className="flex gap-6">
          {(Object.keys(PHOTO) as ('yes' | 'no')[]).map((k) => (
            <label key={k} className="flex gap-2 items-center cursor-pointer min-h-11">
              <input type="radio" name="photo" className="w-5 h-5 accent-[var(--brand)]" checked={f.photo === k} onChange={() => set('photo', k)} />
              {PHOTO[k]}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className={h3}>הצהרת הורה *</legend>
        <div className="rounded-2xl bg-[var(--off-white)] p-4 text-sm leading-7 space-y-1.5">
          {PARENT_DECLARATION.map((p) => <p key={p}>{p}</p>)}
        </div>
        <div className="mt-3">{field('consent_parent_name', 'שם ההורה החותם *')}</div>
        <label className="flex gap-3 items-start mt-3 cursor-pointer">
          <input type="checkbox" className="mt-1 w-5 h-5 shrink-0 accent-[var(--brand)]" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>קראתי והבנתי את כל האמור לעיל ואני מאשר/ת *</span>
        </label>
      </fieldset>

      <div className="space-y-3 text-sm">
        <label className="flex gap-3 items-start cursor-pointer">
          <input type="checkbox" className="mt-0.5 w-5 h-5 shrink-0 accent-[var(--brand)]" checked={whatsappConsent} onChange={(e) => setWhatsappConsent(e.target.checked)} />
          <span>{WHATSAPP_CONSENT_LABEL.replace('על הטיול', 'על המחנה')}</span>
        </label>
        <label className="flex gap-3 items-start cursor-pointer">
          <input type="checkbox" className="mt-0.5 w-5 h-5 shrink-0 accent-[var(--brand)]" checked={whatsappOptin} onChange={(e) => setWhatsappOptin(e.target.checked)} />
          <span>{WHATSAPP_OPTIN_LABEL}</span>
        </label>
      </div>

      <div className="rounded-2xl bg-[var(--off-white)] p-4 flex items-center justify-between gap-3" aria-live="polite">
        <span className="font-bold">לתשלום</span>
        <span className="text-2xl font-black">{tier ? `${prices[tier]} ₪` : 'בחרו תעריף'}</span>
      </div>

      <PrivacyNotice
        purpose="להרשמה למחנה, לתשלום, לקשר איתכם ולבטיחות"
        missing="לרשום למחנה"
        health
        payment="icredit"
      />

      {error && <p role="alert" className="font-bold text-[#B42318]">{error}</p>}

      <button type="submit" disabled={sending}
        className="w-full rounded-2xl py-4 text-lg font-black text-white bg-[var(--brand)] hover:bg-[var(--brand-hover)] disabled:opacity-60 focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--dark)]">
        {sending ? 'מעבירים לתשלום…' : testCode ? `תשלום בדיקה ${TEST_PRICE} ₪ ←` : tier ? `להרשמה ותשלום ${prices[tier]} ₪ ←` : 'להרשמה ותשלום ←'}
      </button>
      <p className="text-xs text-center">
        התשלום בעמוד מאובטח של iCredit. המקום נשמר רק אחרי תשלום מוצלח, וחשבונית מס קבלה נשלחת במייל.
      </p>
    </form>
  )
}
