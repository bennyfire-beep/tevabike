'use client'

import { useState } from 'react'
import { WHATSAPP_OPTIN_LABEL } from '@/lib/whatsapp-optin'
import { WHATSAPP_CONSENT_LABEL } from '@/lib/whatsapp-consent'
import { BIKES, DOUBLE_WITH, TRANSPORT, VAN_SEATS, type Transport, FOOD_OPTIONS, HEALTH, ROOMS, TEST_PRICE, type Bike, type DoubleWith, type Room } from '@/lib/darom-2027'
import PrivacyNotice from '@/components/PrivacyNotice'

// Sign-up for /darom-2027. On submit the API saves the registration and
// returns an iCredit payment page for the chosen room's price; the rider is
// sent straight there. The spot is held only once the payment goes through.

const C = { brandText: '#F06BB5', /* pink text on dark: 4.5:1 and up */ brand: '#D4288A', greenMid: '#24406B', card: '#162A49', muted: '#C9D3E3' }

type Form = {
  first_name: string; last_name: string; email: string; phone: string
  bike: Bike | ''; transport: Transport | ''; pickup_at: 'misgav' | 'route' | ''; pickup: string; room: Room | ''; double_with: DoubleWith | ''; roommate: string; food: string[]; allergies: string
  health: 'fit' | 'unfit' | ''; medical_notes: string; photo: 'yes' | 'no' | ''
}

const EMPTY: Form = {
  first_name: '', last_name: '', email: '', phone: '', bike: '', transport: '', pickup_at: '', pickup: '', room: '', double_with: '', roommate: '', food: [], allergies: '',
  health: '', medical_notes: '', photo: '',
}

// Room prices come from paid_events (coordinator screen) via the page.
export type RoomPrices = Record<Room, number>

export default function RegisterForm({ testCode, prices, vanSeatsLeft }: { testCode?: string; prices: RoomPrices; vanSeatsLeft: number }) {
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
    if (!f.transport) return setError('יש לבחור הסעה או הגעה עצמאית')
    if (f.transport === 'van' && !f.pickup_at) return setError('יש לבחור מאיפה מצטרפים להסעה')
    if (f.transport === 'van' && f.pickup_at === 'route' && !f.pickup.trim()) return setError('יש לכתוב איפה מצטרפים להסעה')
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
        body: JSON.stringify({ ...f, pickup: f.pickup_at === 'misgav' ? 'משגב' : f.pickup, terms: true, whatsapp_optin: whatsappOptin, whatsapp_consent: whatsappConsent, test: testCode }),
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
        <label className="block">
          <span className="block text-sm font-bold mb-1">שם פרטי *</span>
          <input className={input} style={{ borderColor: C.greenMid }}
            value={f.first_name} onChange={(e) => set('first_name', e.target.value)} />
        </label>
        <label className="block">
          <span className="block text-sm font-bold mb-1">שם משפחה *</span>
          <input className={input} style={{ borderColor: C.greenMid }}
            value={f.last_name} onChange={(e) => set('last_name', e.target.value)} />
        </label>
        <label className="block">
          <span className="block text-sm font-bold mb-1">מייל *</span>
          <input className={input} style={{ borderColor: C.greenMid }} type="email" dir="ltr"
            value={f.email} onChange={(e) => set('email', e.target.value)} />
        </label>
        <label className="block">
          <span className="block text-sm font-bold mb-1">נייד *</span>
          <input className={input} style={{ borderColor: C.greenMid }} inputMode="tel" dir="ltr"
            value={f.phone} onChange={(e) => set('phone', e.target.value)} />
        </label>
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

      <fieldset className="space-y-3">
        <legend className={label}>הסעה *</legend>
        <p className="text-sm" style={{ color: C.muted }}>
          ההסעה שלנו יוצאת ממשגב בשלישי 26.1 בשעה 06:00, הלוך וחזור. אפשר להצטרף גם בכביש 6 או בנקודה בדרך.
          יש {VAN_SEATS} מקומות, לפי סדר התשלום: כל הקודם זוכה.{' '}
          <strong style={{ color: '#F5BF1A' }}>{vanSeatsLeft > 0 ? `נשארו ${vanSeatsLeft} מקומות בהסעה.` : 'ההסעה מלאה.'}</strong>
        </p>
        <div className="grid grid-cols-2 gap-3">
          {(Object.keys(TRANSPORT) as Transport[]).map((k) => {
            const full = k === 'van' && vanSeatsLeft <= 0
            return (
              <button key={k} type="button" disabled={full} onClick={() => set('transport', k)} aria-pressed={f.transport === k}
                className="rounded-2xl p-4 border-2 text-center font-bold disabled:opacity-40" style={choice(f.transport === k)}>
                <span className="block text-2xl mb-1">{k === 'van' ? '🚐' : '🚗'}</span>
                {TRANSPORT[k]}{full ? ' (מלא)' : ''}
              </button>
            )
          })}
        </div>
        {f.transport === 'van' && (
          <div className="rounded-2xl border p-4 space-y-3" style={{ borderColor: C.greenMid }}>
            <p className={label}>מאיפה מצטרפים? *</p>
            <div className="grid sm:grid-cols-2 gap-3">
              <button type="button" onClick={() => set('pickup_at', 'misgav')} aria-pressed={f.pickup_at === 'misgav'}
                className="rounded-xl p-3 border-2 font-bold" style={choice(f.pickup_at === 'misgav')}>ממשגב</button>
              <button type="button" onClick={() => set('pickup_at', 'route')} aria-pressed={f.pickup_at === 'route'}
                className="rounded-xl p-3 border-2 font-bold" style={choice(f.pickup_at === 'route')}>בכביש 6 או בדרך</button>
            </div>
            {f.pickup_at === 'route' && (
              <label className="block">
                <span className="block text-sm font-bold mb-1">איפה? למשל מחלף על כביש 6 *</span>
                <input className={input} style={{ borderColor: C.greenMid }}
                  value={f.pickup} onChange={(e) => set('pickup', e.target.value)} />
              </label>
            )}
            <p className="text-xs" style={{ color: C.muted }}>
              המקום בהסעה נשמר רק אחרי התשלום. את נקודת האיסוף והשעה המדויקת נתאם בקבוצת הוואטסאפ של הטיול.
            </p>
          </div>
        )}
      </fieldset>

      {/* לינה ואוכל */}
      <fieldset>
        <legend className={label}>סוג חדר *</legend>
        <div className="grid sm:grid-cols-2 gap-3">
          {(Object.keys(ROOMS) as Room[]).map((k) => (
            <button key={k} type="button" onClick={() => set('room', k)} aria-pressed={f.room === k}
              className="rounded-2xl p-4 border-2 text-center" style={choice(f.room === k)}>
              <span className="block text-lg font-bold">{ROOMS[k].label}</span>
              <span className="block text-2xl font-black mt-1" style={{ color: C.brandText }}>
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

      <PrivacyNotice
        purpose="להרשמה לטיול, ללינה, לאוכל, לקשר איתכם ולבטיחות"
        missing="לרשום לטיול"
        health
        payment="icredit"
        style={{ color: C.muted, borderColor: '#4A6A9A' }}
      />

      {error && <p role="alert" className="font-bold" style={{ color: '#F87171' }}>{error}</p>}

      <button type="button" onClick={submit} disabled={sending}
        className="w-full rounded-xl py-3.5 text-lg font-bold disabled:opacity-60" style={{ background: C.brand, color: '#fff' }}>
        {sending ? 'מעבירים לתשלום…' : testPayment ? `תשלום בדיקה ${TEST_PRICE} ₪ ←` : f.room ? `להרשמה ותשלום ${prices[f.room].toLocaleString('he-IL')} ₪ ←` : 'להרשמה ותשלום ←'}
      </button>
      <p className="text-xs text-center" style={{ color: C.muted }}>
        התשלום בעמוד מאובטח של iCredit. המקום נשמר רק אחרי תשלום מוצלח, וחשבונית מס קבלה נשלחת במייל.
      </p>
    </div>
  )
}
