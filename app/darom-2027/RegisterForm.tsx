'use client'

import { useState } from 'react'
import { WHATSAPP_OPTIN_LABEL } from '@/lib/whatsapp-optin'
import { WHATSAPP_CONSENT_LABEL } from '@/lib/whatsapp-consent'
import { BIKES, DOUBLE_WITH, FOOD_OPTIONS, HEALTH, ROOMS, TEST_PRICE, type Bike, type DoubleWith, type Room } from '@/lib/darom-2027'

// Sign-up for /darom-2027. On submit the API saves the registration and
// returns an iCredit payment page for the chosen room's price; the rider is
// sent straight there. The spot is held only once the payment goes through.

const C = { brand: '#D4288A', greenMid: '#24406B', card: '#162A49', muted: '#C9D3E3' }

type Form = {
  first_name: string; last_name: string; email: string; phone: string
  bike: Bike | ''; room: Room | ''; double_with: DoubleWith | ''; roommate: string; food: string[]; allergies: string
  health: 'fit' | 'unfit' | ''; medical_notes: string; photo: 'yes' | 'no' | ''
}

const EMPTY: Form = {
  first_name: '', last_name: '', email: '', phone: '', bike: '', room: '', double_with: '', roommate: '', food: [], allergies: '',
  health: '', medical_notes: '', photo: '',
}

// Room prices come from paid_events (coordinator screen) via the page.
export type RoomPrices = Record<Room, number>

export default function RegisterForm({ testCode, prices }: { testCode?: string; prices: RoomPrices }) {
  const testPayment = !!testCode
  const [f, setF] = useState<Form>(EMPTY)
  const [terms, setTerms] = useState(false)
  const [whatsappOptin, setWhatsappOptin] = useState(false)
  const [whatsappConsent, setWhatsappConsent] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((p) => ({ ...p, [k]: v }))
  const toggleFood = (o: string) =>
    set('food', f.food.includes(o) ? f.food.filter((x) => x !== o) : [...f.food, o])

  async function submit() {
    setError('')
    if (!f.first_name.trim() || !f.last_name.trim()) return setError('חסרים שם פרטי ושם משפחה')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) return setError('כתובת מייל לא תקינה')
    if (f.phone.replace(/\D/g, '').length < 9) return setError('מספר נייד לא תקין')
    if (!f.bike) return setError('יש לבחור איזה אופניים')
    if (!f.room) return setError('יש לבחור סוג חדר')
    if (f.room === 'double' && !f.double_with) return setError('בחדר זוגי: יש לבחור עם מי בחדר')
    if (f.room === 'double' && f.double_with === 'known' && !f.roommate.trim()) return setError('יש לכתוב את שם השותף/ה לחדר')
    if (f.food.length === 0) return setError('יש לסמן העדפת אוכל')
    if (!f.allergies.trim()) return setError('יש למלא רגישות או אלרגיה במזון (אפשר לכתוב "אין")')
    if (!f.health) return setError('יש למלא הצהרת בריאות')
    if (f.health === 'unfit') return setError('מי שאינו כשיר לטיול לא יכול להירשם. לשאלות: בני 052-5708084')
    if (!f.medical_notes.trim()) return setError('יש למלא את שדה הבעיה הרפואית (אפשר לכתוב "אין")')
    if (!f.photo) return setError('יש לבחור אם מאשרים צילום ופרסום')
    if (!terms) return setError('יש לאשר את תנאי הביטול והאחריות')

    setSending(true)
    try {
      const res = await fetch('/api/darom-2027', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...f, terms: true, whatsapp_optin: whatsappOptin, whatsapp_consent: whatsappConsent, test: testCode }),
      })
      const data = await res.json()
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

  const input = 'w-full rounded-xl px-4 py-3 bg-black/30 border outline-none focus:border-pink-500'
  const label = 'block font-bold mb-2'
  const choice = (selected: boolean) => ({
    borderColor: selected ? C.brand : C.greenMid,
    background: selected ? `${C.brand}22` : 'transparent',
  })

  return (
    <div className="rounded-2xl border p-5 space-y-6" style={{ background: C.card, borderColor: C.greenMid }}>
      <h2 className="text-xl font-bold">📝 הרשמה ותשלום</h2>

      {/* פרטי הנרשם */}
      <div className="grid sm:grid-cols-2 gap-3">
        <input className={input} style={{ borderColor: C.greenMid }} placeholder="שם פרטי *"
          value={f.first_name} onChange={(e) => set('first_name', e.target.value)} />
        <input className={input} style={{ borderColor: C.greenMid }} placeholder="שם משפחה *"
          value={f.last_name} onChange={(e) => set('last_name', e.target.value)} />
        <input className={input} style={{ borderColor: C.greenMid }} placeholder="מייל *" type="email" dir="ltr"
          value={f.email} onChange={(e) => set('email', e.target.value)} />
        <input className={input} style={{ borderColor: C.greenMid }} placeholder="נייד *" inputMode="tel" dir="ltr"
          value={f.phone} onChange={(e) => set('phone', e.target.value)} />
      </div>

      <fieldset>
        <legend className={label}>עם איזה אופניים רוכבים? *</legend>
        <div className="grid grid-cols-2 gap-3">
          {(Object.keys(BIKES) as Bike[]).map((k) => (
            <button key={k} type="button" onClick={() => set('bike', k)} aria-pressed={f.bike === k}
              className="rounded-2xl p-4 border-2 text-center font-bold" style={choice(f.bike === k)}>
              <span className="block text-2xl mb-1">{k === 'electric' ? '⚡' : '🚵'}</span>
              {BIKES[k]}
            </button>
          ))}
        </div>
      </fieldset>

      {/* לינה ואוכל */}
      <fieldset>
        <legend className={label}>סוג חדר *</legend>
        <div className="grid sm:grid-cols-2 gap-3">
          {(Object.keys(ROOMS) as Room[]).map((k) => (
            <button key={k} type="button" onClick={() => set('room', k)} aria-pressed={f.room === k}
              className="rounded-2xl p-4 border-2 text-center" style={choice(f.room === k)}>
              <span className="block text-lg font-bold">{ROOMS[k].label}</span>
              <span className="block text-2xl font-black mt-1" style={{ color: C.brand }}>
                {prices[k].toLocaleString('he-IL')} ₪
              </span>
            </button>
          ))}
        </div>
      </fieldset>

      {f.room === 'double' && (
        <fieldset className="rounded-2xl border p-4 space-y-3" style={{ borderColor: C.greenMid }}>
          <legend className={label}>עם מי בחדר? *</legend>
          <p className="text-sm" style={{ color: C.muted }}>
            המחיר לאדם. כל אחד נרשם ומשלם בנפרד, גם מי שחולקים חדר.
          </p>
          <div className="grid sm:grid-cols-2 gap-3">
            {(Object.keys(DOUBLE_WITH) as DoubleWith[]).map((k) => (
              <button key={k} type="button" onClick={() => set('double_with', k)} aria-pressed={f.double_with === k}
                className="rounded-xl p-3 border-2 text-center font-bold" style={choice(f.double_with === k)}>
                {DOUBLE_WITH[k]}
              </button>
            ))}
          </div>
          {f.double_with === 'known' && (
            <div>
              <label className={label} htmlFor="roommate">שם השותף/ה לחדר *</label>
              <input id="roommate" className={input} style={{ borderColor: C.greenMid }}
                value={f.roommate} onChange={(e) => set('roommate', e.target.value)} />
              <p className="text-xs mt-1" style={{ color: C.muted }}>חשוב: גם השותף/ה צריך/ה להירשם ולשלם בטופס הזה.</p>
            </div>
          )}
          {f.double_with === 'open' && (
            <p className="text-sm" style={{ color: C.muted }}>נשבץ אותך בחדר עם רוכב/ת נוסף/ת מהטיול, ונעדכן אותך לפני הנסיעה.</p>
          )}
        </fieldset>
      )}

      <fieldset>
        <legend className={label}>העדפות אוכל *</legend>
        <div className="flex flex-wrap gap-2">
          {FOOD_OPTIONS.map((o) => (
            <label key={o} className="flex items-center gap-2 rounded-xl px-4 py-2 border-2 cursor-pointer" style={choice(f.food.includes(o))}>
              <input type="checkbox" className="accent-pink-600" checked={f.food.includes(o)} onChange={() => toggleFood(o)} />
              {o}
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <label className={label} htmlFor="allergies">רגישות או אלרגיה במזון *</label>
        <input id="allergies" className={input} style={{ borderColor: C.greenMid }} placeholder='אם אין, כתבו "אין"'
          value={f.allergies} onChange={(e) => set('allergies', e.target.value)} />
      </div>

      {/* בריאות ואישורים */}
      <fieldset>
        <legend className={label}>הצהרת בריאות *</legend>
        <div className="space-y-2">
          {(Object.keys(HEALTH) as ('fit' | 'unfit')[]).map((k) => (
            <label key={k} className="flex gap-3 items-center" style={{ color: C.muted }}>
              <input type="radio" name="health" className="accent-pink-600" checked={f.health === k} onChange={() => set('health', k)} />
              {HEALTH[k]}
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <label className={label} htmlFor="medical">במקרה של בעיה רפואית, נא פרט *</label>
        <textarea id="medical" rows={3} className={input} style={{ borderColor: C.greenMid }} placeholder='אם אין, כתבו "אין"'
          value={f.medical_notes} onChange={(e) => set('medical_notes', e.target.value)} />
      </div>

      <fieldset>
        <legend className={label}>אישור צילום ופרסום בפייסבוק ובאינסטגרם *</legend>
        <div className="flex gap-6">
          {([['yes', 'מאשר/ת'], ['no', 'לא מאשר/ת']] as const).map(([k, l]) => (
            <label key={k} className="flex gap-2 items-center" style={{ color: C.muted }}>
              <input type="radio" name="photo" className="accent-pink-600" checked={f.photo === k} onChange={() => set('photo', k)} />
              {l}
            </label>
          ))}
        </div>
      </fieldset>

      <label className="flex gap-3 items-start text-sm" style={{ color: C.muted }}>
        <input type="checkbox" className="mt-1 accent-pink-600" checked={terms} onChange={(e) => setTerms(e.target.checked)} />
        <span>קראתי והבנתי את תנאי הביטול והאחריות *</span>
      </label>
      <label className="flex gap-3 items-start text-sm" style={{ color: C.muted }}>
        <input type="checkbox" className="mt-1 accent-pink-600" checked={whatsappConsent} onChange={(e) => setWhatsappConsent(e.target.checked)} />
        <span>{WHATSAPP_CONSENT_LABEL}</span>
      </label>
      <label className="flex gap-3 items-start text-sm" style={{ color: C.muted }}>
        <input type="checkbox" className="mt-1 accent-pink-600" checked={whatsappOptin} onChange={(e) => setWhatsappOptin(e.target.checked)} />
        <span>{WHATSAPP_OPTIN_LABEL}</span>
      </label>

      {error && <p className="font-bold" style={{ color: '#F87171' }}>{error}</p>}

      <button type="button" onClick={submit} disabled={sending}
        className="w-full rounded-xl py-3.5 text-lg font-bold disabled:opacity-60" style={{ background: C.brand, color: '#fff' }}>
        {sending ? 'מעבירים לתשלום…' : testPayment ? `תשלום בדיקה ${TEST_PRICE} ₪ ←` : f.room ? `להרשמה ותשלום ${prices[f.room].toLocaleString('he-IL')} ₪ ←` : 'להרשמה ותשלום ←'}
      </button>
      <p className="text-xs text-center" style={{ color: '#7E948A' }}>
        התשלום בעמוד מאובטח של iCredit. המקום נשמר רק אחרי תשלום מוצלח, וחשבונית מס קבלה נשלחת במייל.
      </p>
    </div>
  )
}
