'use client'

import { useState } from 'react'
import { WHATSAPP_OPTIN_LABEL } from '@/lib/whatsapp-optin'
import { FOOD_OPTIONS, ROOMS, TEST_PAYMENT, type Room } from '@/lib/yanuar-badarom'

// Sign-up for /yanuar-badarom: rider details, room, food, health and consents.
// On submit the server saves the registration and answers with an iCredit
// payment page for the room's price; the rider is sent straight there.

const C = { brand: '#D4288A', greenMid: '#1F3D2A', card: '#152A1E', muted: '#D8E2DC' }

export default function RegisterForm({ showTest = false }: { showTest?: boolean }) {
  const [form, setForm] = useState({
    first_name: '', last_name: '', email: '', phone: '', roommate: '', food_other: '', allergies: '', medical_notes: '',
  })
  const [room, setRoom] = useState<Room | 'test' | ''>('')
  const [food, setFood] = useState<string[]>([])
  const [health, setHealth] = useState<'' | 'ok' | 'no'>('')
  const [photo, setPhoto] = useState<'' | 'yes' | 'no'>('')
  const [terms, setTerms] = useState(false)
  const [whatsappOptin, setWhatsappOptin] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [noLink, setNoLink] = useState(false)

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm({ ...form, [k]: e.target.value })
  const toggleFood = (f: string) => setFood(food.includes(f) ? food.filter((x) => x !== f) : [...food, f])

  async function submit() {
    setError('')
    if (!form.first_name.trim() || !form.last_name.trim()) return setError('חסרים שם פרטי ושם משפחה')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) return setError('כתובת מייל לא תקינה')
    if (form.phone.replace(/\D/g, '').length < 9) return setError('מספר טלפון לא תקין')
    if (!room) return setError('יש לבחור סוג חדר')
    if (food.length === 0 && !form.food_other.trim()) return setError('יש לבחור העדפת אוכל')
    if (!form.allergies.trim()) return setError('יש למלא רגישות או אלרגיה (או לכתוב "אין")')
    if (!health) return setError('יש למלא הצהרת בריאות')
    if (health === 'no') return setError('ההרשמה פתוחה רק למי שכשיר/ה לרכיבה. לשאלות: 052-5708084')
    if (!form.medical_notes.trim()) return setError('יש למלא פירוט רפואי (או לכתוב "אין")')
    if (!photo) return setError('יש לבחור לגבי צילום ופרסום')
    if (!terms) return setError('יש לאשר את תנאי הביטול והאחריות')

    setSending(true)
    try {
      const res = await fetch('/api/yanuar-badarom', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form, room, food, health_ok: true, photo_consent: photo === 'yes', terms: true, whatsapp_optin: whatsappOptin,
        }),
      })
      const data = await res.json()
      if (!res.ok) return setError(data?.error || 'לא הצלחנו לשלוח. נסו שוב.')
      if (data.payUrl) {
        window.location.href = data.payUrl
        return
      }
      setNoLink(true)
    } catch {
      setError('לא הצלחנו לשלוח. בדקו את החיבור ונסו שוב.')
    } finally {
      setSending(false)
    }
  }

  if (noLink) {
    return (
      <div className="rounded-2xl border-2 p-6 text-center" style={{ borderColor: C.brand, background: `${C.brand}14` }}>
        <p className="text-2xl font-black mb-2">ההרשמה נשמרה</p>
        <p style={{ color: C.muted }}>עמוד התשלום לא נפתח כרגע. בני ישלח לך קישור לתשלום בוואטסאפ.</p>
      </div>
    )
  }

  const input = 'w-full rounded-xl px-4 py-3 bg-black/30 border outline-none focus:border-pink-500'
  const chip = (on: boolean) => ({ borderColor: on ? C.brand : C.greenMid, background: on ? `${C.brand}22` : 'transparent' })

  return (
    <div className="rounded-2xl border p-5 space-y-6" style={{ background: C.card, borderColor: C.greenMid }}>
      <h2 className="text-xl font-bold">📝 הרשמה ותשלום</h2>

      <div className="grid sm:grid-cols-2 gap-3">
        <input className={input} style={{ borderColor: C.greenMid }} placeholder="שם פרטי" value={form.first_name} onChange={set('first_name')} />
        <input className={input} style={{ borderColor: C.greenMid }} placeholder="שם משפחה" value={form.last_name} onChange={set('last_name')} />
        <input className={input} style={{ borderColor: C.greenMid }} placeholder="מייל" type="email" dir="ltr" value={form.email} onChange={set('email')} />
        <input className={input} style={{ borderColor: C.greenMid }} placeholder="טלפון נייד" inputMode="tel" dir="ltr" value={form.phone} onChange={set('phone')} />
      </div>

      <fieldset className="grid sm:grid-cols-2 gap-3">
        <legend className="font-bold mb-2">סוג חדר</legend>
        {(Object.keys(ROOMS) as Room[]).map((k) => (
          <button key={k} type="button" onClick={() => setRoom(k)} aria-pressed={room === k}
            className="rounded-2xl p-4 border-2 text-center" style={chip(room === k)}>
            <span className="block text-lg font-bold">{ROOMS[k].label}</span>
            <span className="block text-2xl font-black mt-1" style={{ color: C.brand }}>{ROOMS[k].price.toLocaleString('he-IL')} ₪</span>
            <span className="block text-xs mt-1" style={{ color: C.muted }}>לאדם, כולל מע&quot;מ</span>
          </button>
        ))}
        {showTest && (
          <button type="button" onClick={() => setRoom('test')} aria-pressed={room === 'test'}
            className="rounded-2xl p-4 border-2 border-dashed text-center sm:col-span-2" style={chip(room === 'test')}>
            <span className="block text-lg font-bold">🧪 {TEST_PAYMENT.label}</span>
            <span className="block text-2xl font-black mt-1" style={{ color: C.brand }}>{TEST_PAYMENT.price} ₪</span>
            <span className="block text-xs mt-1" style={{ color: C.muted }}>תשלום אמיתי בעמוד ה-iCredit שלך, רק בגרסת הבדיקה</span>
          </button>
        )}
      </fieldset>
      <input className={input} style={{ borderColor: C.greenMid }} placeholder="עם מי בחדר? (לא חובה)" value={form.roommate} onChange={set('roommate')} />

      <fieldset>
        <legend className="font-bold mb-2">העדפות אוכל</legend>
        <div className="flex flex-wrap gap-2">
          {FOOD_OPTIONS.map((f) => (
            <button key={f} type="button" onClick={() => toggleFood(f)} aria-pressed={food.includes(f)}
              className="rounded-full px-4 py-2 border-2" style={chip(food.includes(f))}>{f}</button>
          ))}
        </div>
        <input className={`${input} mt-3`} style={{ borderColor: C.greenMid }} placeholder="אחר" value={form.food_other} onChange={set('food_other')} />
      </fieldset>
      <input className={input} style={{ borderColor: C.greenMid }} placeholder='רגישות או אלרגיה במזון (או "אין")' value={form.allergies} onChange={set('allergies')} />

      <fieldset className="space-y-2">
        <legend className="font-bold mb-2">הצהרת בריאות</legend>
        {([['ok', 'אני בריא/ה וכשיר/ה לרכוב במדבר'], ['no', 'איני כשיר/ה לצאת לטיול']] as const).map(([v, label]) => (
          <label key={v} className="flex gap-3 items-center" style={{ color: C.muted }}>
            <input type="radio" name="health" className="accent-pink-600" checked={health === v} onChange={() => setHealth(v)} />
            <span>{label}</span>
          </label>
        ))}
      </fieldset>
      <textarea className={input} style={{ borderColor: C.greenMid }} rows={2} placeholder='במקרה של בעיה רפואית, נא פרט (או "אין")' value={form.medical_notes} onChange={set('medical_notes')} />

      <fieldset className="space-y-2">
        <legend className="font-bold mb-2">צילום ופרסום בפייסבוק ובאינסטגרם</legend>
        {([['yes', 'מאשר/ת לצלם ולפרסם'], ['no', 'לא מאשר/ת']] as const).map(([v, label]) => (
          <label key={v} className="flex gap-3 items-center" style={{ color: C.muted }}>
            <input type="radio" name="photo" className="accent-pink-600" checked={photo === v} onChange={() => setPhoto(v)} />
            <span>{label}</span>
          </label>
        ))}
      </fieldset>

      <label className="flex gap-3 items-start text-sm" style={{ color: C.muted }}>
        <input type="checkbox" className="mt-1 accent-pink-600" checked={terms} onChange={(e) => setTerms(e.target.checked)} />
        <span>קראתי והבנתי את תנאי הביטול והאחריות שבדף.</span>
      </label>
      <label className="flex gap-3 items-start text-sm" style={{ color: C.muted }}>
        <input type="checkbox" className="mt-1 accent-pink-600" checked={whatsappOptin} onChange={(e) => setWhatsappOptin(e.target.checked)} />
        <span>{WHATSAPP_OPTIN_LABEL}</span>
      </label>

      {error && <p className="font-bold" style={{ color: '#F87171' }}>{error}</p>}

      <button type="button" onClick={submit} disabled={sending}
        className="w-full rounded-xl py-3.5 text-lg font-bold disabled:opacity-60" style={{ background: C.brand, color: '#fff' }}>
        {sending ? 'שולח…' : room ? `להרשמה ולתשלום ${(room === 'test' ? TEST_PAYMENT.price : ROOMS[room].price).toLocaleString('he-IL')} ₪ ←` : 'להרשמה ולתשלום ←'}
      </button>
      <p className="text-xs text-center" style={{ color: '#7E948A' }}>התשלום בכרטיס אשראי בעמוד מאובטח של iCredit. חשבונית מס קבלה נשלחת אוטומטית למייל.</p>
    </div>
  )
}
