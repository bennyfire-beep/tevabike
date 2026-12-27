'use client'

import { useState } from 'react'
import { WHATSAPP_OPTIN_LABEL } from '@/lib/whatsapp-optin'
import { BIT_ONLY, BIT_PHONE, CAPACITY, FOOD_ALLERGENS, FOOD_DIETS, PARENT_DECLARATION, PHOTO, WHATSAPP_REQUIRED_LABEL, TEST_PRICE } from '@/lib/open-session'

// Sign-up for /open-session, filled by a parent. The API saves the
// registration and returns an iCredit payment page for the price (final, VAT
// included, session + hamburger); the parent is sent straight there. The place
// is held only once the payment goes through. Nothing is stored in the browser.
// `preview`: shown on a Vercel preview for review; submitting is refused there.

type Form = {
  rider_first_name: string; rider_last_name: string; rider_age: string; rider_group: string
  parent_name: string; parent_phone: string; parent_email: string
  allergies: string; medical_notes: string; photo: 'yes' | 'no' | ''; consent_parent_name: string
}
const EMPTY: Form = {
  rider_first_name: '', rider_last_name: '', rider_age: '', rider_group: '',
  parent_name: '', parent_phone: '', parent_email: '',
  allergies: '', medical_notes: '', photo: '', consent_parent_name: '',
}

export default function RegisterForm({ price, testCode }: { price: number; testCode?: string }) {
  const [f, setF] = useState<Form>(EMPTY)
  const [volunteer, setVolunteer] = useState(false)
  const [food, setFood] = useState<string[]>([])
  const [noAllergy, setNoAllergy] = useState(false)
  const [consent, setConsent] = useState(false)
  const [whatsappConsent, setWhatsappConsent] = useState(false)
  const [whatsappOptin, setWhatsappOptin] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [registered, setRegistered] = useState(false)
  const bit = BIT_ONLY && !testCode

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((p) => ({ ...p, [k]: v }))

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    const phoneOk = (p: string) => p.replace(/\D/g, '').length >= 9
    if (!f.rider_first_name.trim() || !f.rider_last_name.trim()) return setError('חסרים שם פרטי ושם משפחה של הרוכב/ת')
    if (!/^\d{1,2}$/.test(f.rider_age.trim())) return setError('יש למלא גיל')
    if (!f.parent_name.trim()) return setError('חסר שם ההורה')
    if (!phoneOk(f.parent_phone)) return setError('מספר הנייד של ההורה לא תקין')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.parent_email.trim())) return setError('כתובת המייל לא תקינה')
    const extra = f.allergies.trim()
    const allergens = food.filter((x) => !(FOOD_DIETS as readonly string[]).includes(x))
    if (!noAllergy && allergens.length === 0 && !extra) return setError('יש לסמן אלרגיות ורגישויות למזון, או "אין אלרגיות"')
    const diets = food.filter((x) => (FOOD_DIETS as readonly string[]).includes(x))
    const allergies = [noAllergy ? 'אין אלרגיות' : allergens.join(', '), diets.join(', '), extra].filter(Boolean).join(' · ')
    if (!f.medical_notes.trim()) return setError('יש למלא צרכים רפואיים (אפשר לכתוב "אין")')
    if (!f.photo) return setError('יש לבחור אם מאשרים צילום ופרסום')
    if (!consent || !f.consent_parent_name.trim()) return setError('יש לאשר את הצהרת ההורה ולמלא את שם ההורה החותם')
    if (!whatsappConsent) return setError('יש לאשר קבלת תזכורת ופרטים בוואטסאפ')

    setSending(true)
    try {
      const res = await fetch('/api/open-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...f, allergies, volunteer, consent: true, whatsapp_consent: whatsappConsent, whatsapp_optin: whatsappOptin, test: testCode }),
      })
      const data = await res.json().catch(() => null)
      if (res.ok && data?.bit) {
        setRegistered(true)
        document.getElementById('register')?.scrollIntoView()
        return
      }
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

  const chip = 'flex gap-2 items-center rounded-xl border-2 border-[#C9C2B8] px-3 py-2.5 cursor-pointer min-h-11'
  const chipOn = 'border-[var(--brand)] bg-[#D4288A12] font-bold'
  const toggleFood = (a: string) => setFood((p) => (p.includes(a) ? p.filter((x) => x !== a) : [...p, a]))

  const field = (k: keyof Form, text: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label className={label} htmlFor={`os-${k}`}>{text}</label>
      <input id={`os-${k}`} className={input} value={f[k]} onChange={(e) => set(k, e.target.value as never)} {...props} />
    </div>
  )

  const bitPhone = <a href={`tel:${BIT_PHONE.replace('-', '')}`} dir="ltr" className="font-bold underline whitespace-nowrap">{BIT_PHONE}</a>

  if (registered) return (
    <div role="status" className="rounded-3xl bg-white p-6 sm:p-8 space-y-4 shadow-sm text-center">
      <h2 className="text-2xl font-black">ההרשמה התקבלה 🍔</h2>
      <p className="text-lg">נשאר רק להעביר <strong>{price} ₪ בביט</strong> לבני: {bitPhone}</p>
      <p>כתבו בביט את שם הרוכב/ת: <strong>{f.rider_first_name} {f.rider_last_name}</strong></p>
      <p className="text-sm">המקום נשמר אחרי שההעברה מתקבלת. חשבונית תישלח במייל בהמשך.</p>
    </div>
  )

  return (
    <form onSubmit={submit} noValidate className="rounded-3xl bg-white p-5 sm:p-8 space-y-8 shadow-sm">
      <div>
        <h2 className="text-2xl font-black">📝 הרשמת רוכב/ת</h2>
        <p className="mt-1">{price} ₪ לרוכב/ת, כולל הסשן וההמבורגר. סופי וכולל מע״מ. עד {CAPACITY} רוכבים.</p>
      </div>

      <fieldset>
        <legend className={h3}>פרטי הרוכב/ת</legend>
        <div className="grid sm:grid-cols-2 gap-3">
          {field('rider_first_name', 'שם פרטי *', { autoComplete: 'off' })}
          {field('rider_last_name', 'שם משפחה *', { autoComplete: 'off' })}
          {field('rider_age', 'גיל *', { inputMode: 'numeric', dir: 'ltr', maxLength: 2 })}
          {field('rider_group', 'קבוצה בטבע בייק')}
        </div>
      </fieldset>

      <fieldset>
        <legend className={h3}>פרטי ההורה</legend>
        <div className="grid sm:grid-cols-2 gap-3">
          {field('parent_name', 'שם ההורה *', { autoComplete: 'name' })}
          {field('parent_phone', 'נייד ההורה *', { type: 'tel', inputMode: 'tel', dir: 'ltr', autoComplete: 'tel' })}
          <div className="sm:col-span-2">{field('parent_email', 'מייל (לאישור ולחשבונית) *', { type: 'email', dir: 'ltr', autoComplete: 'email' })}</div>
        </div>
        <label className={`mt-4 rounded-2xl p-4 border-2 cursor-pointer flex gap-3 items-start ${volunteer ? 'border-[var(--brand)] bg-[#D4288A12]' : 'border-[#C9C2B8]'}`}>
          <input type="checkbox" className="mt-1 w-5 h-5 shrink-0 accent-[var(--brand)]" checked={volunteer} onChange={(e) => setVolunteer(e.target.checked)} />
          <span>
            <span className="block font-bold">🙌 אני רוצה להתנדב במפגש</span>
            <span className="block text-sm">עזרה במנגל, בהתארגנות או בשטח. ניצור איתך קשר בטלפון שמילאת.</span>
          </span>
        </label>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className={h3}>בריאות ואוכל</legend>
        <p className="text-sm">הפרטים נשמרים אצל הצוות בלבד.</p>
        <div>
          <p className={label} id="os-food">אלרגיות ורגישויות למזון (לארוחת ההמבורגרים) *</p>
          <div role="group" aria-labelledby="os-food" className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <label className={`${chip} ${noAllergy ? chipOn : ''}`}>
              <input type="checkbox" className="w-5 h-5 accent-[var(--brand)]" checked={noAllergy}
                onChange={(e) => { setNoAllergy(e.target.checked); if (e.target.checked) setFood((p) => p.filter((x) => (FOOD_DIETS as readonly string[]).includes(x))) }} />
              אין אלרגיות
            </label>
            {FOOD_ALLERGENS.map((a) => (
              <label key={a} className={`${chip} ${food.includes(a) ? chipOn : ''}`}>
                <input type="checkbox" className="w-5 h-5 accent-[var(--brand)]" checked={food.includes(a)}
                  onChange={() => { toggleFood(a); setNoAllergy(false) }} />
                {a}
              </label>
            ))}
          </div>
          <p className="font-bold mt-3 mb-1.5">העדפות אוכל</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {FOOD_DIETS.map((a) => (
              <label key={a} className={`${chip} ${food.includes(a) ? chipOn : ''}`}>
                <input type="checkbox" className="w-5 h-5 accent-[var(--brand)]" checked={food.includes(a)} onChange={() => toggleFood(a)} />
                {a}
              </label>
            ))}
          </div>
        </div>
        {field('allergies', 'אלרגיה אחרת או פרטים נוספים', { placeholder: 'למשל: אלרגיה חמורה, אפיפן, רגישות לרוטב מסוים' })}
        <div>
          <label className={label} htmlFor="os-medical_notes">צרכים רפואיים, תרופות או מגבלות *</label>
          <textarea id="os-medical_notes" rows={2} className={input} placeholder='אם אין, כתבו "אין"'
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
          <span className="font-bold">{WHATSAPP_REQUIRED_LABEL}</span>
        </label>
        <label className="flex gap-3 items-start cursor-pointer">
          <input type="checkbox" className="mt-0.5 w-5 h-5 shrink-0 accent-[var(--brand)]" checked={whatsappOptin} onChange={(e) => setWhatsappOptin(e.target.checked)} />
          <span>{WHATSAPP_OPTIN_LABEL}</span>
        </label>
      </div>

      {error && <p role="alert" className="font-bold text-[#B42318]">{error}</p>}

      <button type="submit" disabled={sending}
        className="w-full rounded-2xl py-4 text-lg font-black text-white bg-[var(--brand)] hover:bg-[var(--brand-hover)] disabled:opacity-60 focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--dark)]">
        {sending ? (bit ? 'שולחים…' : 'מעבירים לתשלום…') : bit ? 'להרשמה ←' : testCode ? `תשלום בדיקה ${TEST_PRICE} ₪ ←` : `להרשמה ותשלום ${price} ₪ ←`}
      </button>
      <p className={bit ? 'text-center' : 'text-xs text-center'}>
        {bit
          ? <>יש כרגע תקלה בתשלום באשראי. נרשמים כאן, ומעבירים {price} ₪ בביט לבני, {bitPhone}. המקום נשמר אחרי שההעברה מתקבלת.</>
          : 'התשלום בעמוד מאובטח של iCredit. המקום נשמר רק אחרי תשלום מוצלח, וחשבונית מס קבלה נשלחת במייל.'}
      </p>
    </form>
  )
}
