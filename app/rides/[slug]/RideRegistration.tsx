'use client'

import { useEffect, useState, useId } from 'react'
import { WHATSAPP_OPTIN_LABEL } from '@/lib/whatsapp-optin'
import {
  LEVELS, RENTAL_PRICE, SUBSCRIPTION_PRICE, MEMBER_PRICE, TRIPS_PER_MONTH, priceFor, type RiderType,
} from '@/lib/ride-sessions'
import PrivacyNotice from '@/components/PrivacyNotice'

// ============================================================
// טופס הרשמה לטיול רכיבה — מנוי חודשי (פתוח לכולם), או טיול בודד לרוכב/ת
// טבע בייק. המחיר הסופי נקבע בשרת (app/api/rides/route.ts) לפי הטלפון:
// רוכבי טבע בייק מאומתים מול riders, ולמנוי הטיול השני בחודש כלול.
// ============================================================

const PINK = '#D4288A'
// Pink text on the dark background: PINK itself is under 4.5:1 there.
const PINK_TEXT = '#F06BB5'

type Props = {
  slug: string
  title: string
  dateLabel: string
  capacity: number
  /** Hebrew month name of the trip, e.g. 'אוקטובר' — what the subscription covers. */
  monthName: string
}

type Done = {
  first_name: string; rider_type: RiderType; price: number; included: boolean
  wantsRental: boolean; payUrl: string | null; rentalPayUrl: string | null
}

export default function RideRegistration({ slug, title, dateLabel, capacity, monthName }: Props) {
  const [status, setStatus] = useState<{ count: number; closed: boolean } | null>(null)
  const [riderType, setRiderType] = useState<RiderType>('subscriber')
  const [form, setForm] = useState({ first_name: '', last_name: '', phone: '', email: '', level: '', notes: '' })
  const [wantsRental, setWantsRental] = useState(false)
  const [rentalHeight, setRentalHeight] = useState('')
  const [consent, setConsent] = useState(false)
  const [whatsappOptin, setWhatsappOptin] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [notMember, setNotMember] = useState(false)
  const [done, setDone] = useState<Done | null>(null)

  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }))

  // best-effort — the form still works, it just won't show live counts
  const fetchStatus = (): Promise<{ count: number; closed: boolean } | null> =>
    fetch('/api/rides', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => (d.sessions ?? []).find((x: { slug: string }) => x.slug === slug) ?? null)
      .catch(() => null)

  async function loadStatus() {
    const mine = await fetchStatus()
    if (mine) setStatus({ count: mine.count, closed: mine.closed })
  }

  useEffect(() => {
    fetchStatus().then((mine) => {
      if (mine) setStatus({ count: mine.count, closed: mine.closed })
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug])

  async function submit() {
    setError('')
    setNotMember(false)
    if (!form.first_name.trim() || !form.last_name.trim()) return setError('חסרים שם פרטי ושם משפחה')
    if (form.phone.replace(/\D/g, '').length < 9) return setError('מספר טלפון לא תקין')
    if (!form.level) return setError('יש לבחור רמת רכיבה')
    if (wantsRental) {
      const h = Number(rentalHeight)
      if (!(h >= 100 && h <= 220)) return setError('לשכירת אופניים צריך גובה בס״מ (100–220)')
    }
    if (!consent) return setError('יש לאשר את הצהרת הבריאות והאחריות')

    setSending(true)
    try {
      const res = await fetch('/api/rides', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug, ...form, rider_type: riderType, consent: true, whatsapp_optin: whatsappOptin,
          wants_rental: wantsRental, rental_height_cm: wantsRental ? Number(rentalHeight) : null,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data?.error || 'לא הצלחנו לשלוח. נסו שוב.')
        setNotMember(Boolean(data?.notMember))
        if (data?.closed) await loadStatus()
        return
      }
      setDone({ first_name: form.first_name, rider_type: data.rider_type, price: data.price, included: Boolean(data.included), wantsRental: Boolean(data.wants_rental), payUrl: data.payUrl ?? null, rentalPayUrl: data.rentalPayUrl ?? null })
      await loadStatus()
    } catch {
      setError('לא הצלחנו לשלוח. בדקו את החיבור ונסו שוב.')
    } finally {
      setSending(false)
    }
  }

  const count = status?.count ?? 0
  const closed = status?.closed ?? false
  const pct = Math.min(100, Math.round((count / capacity) * 100))

  return (
    <div className="bg-stone-900 border border-stone-800 rounded-2xl p-5 space-y-5">
      {/* pricing */}
      <div className="space-y-2">
        <PriceCard
          active={!done && riderType === 'subscriber'}
          onClick={() => { setRiderType('subscriber'); setNotMember(false) }}
          label={`מנוי חודשי · ${TRIPS_PER_MONTH} טיולים ב${monthName}`}
          price={SUBSCRIPTION_PRICE}
          unit="לחודש"
          badge="הכי משתלם"
          disabled={!!done}
        />
        <PriceCard
          active={!done && riderType === 'member'}
          onClick={() => { setRiderType('member'); setNotMember(false) }}
          label="רוכבי טבע בייק · טיול בודד"
          price={MEMBER_PRICE}
          unit="לטיול"
          disabled={!!done}
        />
      </div>

      {/* live meter */}
      {status && (
        <div aria-live="polite">
          <div className="h-2.5 rounded-full bg-stone-800 overflow-hidden">
            <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: closed ? '#C97A3B' : PINK }} />
          </div>
          <p className="mt-1.5 text-sm font-semibold text-stone-400">
            {count} / {capacity} נרשמו · {closed ? 'ההרשמה סגורה' : `${capacity - count} מקומות פנויים`}
          </p>
        </div>
      )}

      {done ? (
        <section className="text-center space-y-3 py-1">
          <h2 className="text-xl font-bold">נרשמת בהצלחה! 🎉</h2>
          <p className="text-stone-300 text-sm">
            {done.first_name}, שמרנו לך מקום ב{title} · {dateLabel}
          </p>
          {done.included ? (
            <p className="bg-stone-800 rounded-xl p-4 font-bold">
              ✅ הטיול כלול במנוי החודשי שלך ל{monthName} — אין צורך בתשלום נוסף.
            </p>
          ) : (
            <>
          <p className="text-stone-400 text-sm">
            {done.rider_type === 'subscriber'
              ? `נרשמת למנוי החודשי של ${monthName} — הוא כולל את שני הטיולים של החודש. לטיול השני פשוט נרשמים שוב עם אותו מספר טלפון, בלי תשלום נוסף.`
              : 'זיהינו אותך כרוכב/ת טבע בייק 🤘'}{' '}
            כדי לשריין את המקום סופית יש להשלים תשלום.
          </p>
          {done.payUrl ? (
            <a
              href={done.payUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="block w-full text-white font-bold py-4 rounded-xl text-lg"
              style={{ background: PINK }}
            >
              מעבר לתשלום · {done.price} ₪
            </a>
          ) : (
            <p className="bg-stone-800 rounded-xl p-4 font-bold">
              לתשלום: {done.price} ₪ · קישור לתשלום יישלח אליך בוואטסאפ
            </p>
          )}
            </>
          )}
          {done.wantsRental && (
            <div className="bg-stone-800 rounded-xl p-3 space-y-2.5">
              <p className="text-sm text-stone-300">🚲 ביקשת אופניים חשמליים בהשכרה — {RENTAL_PRICE} ₪, בתשלום נפרד.</p>
              {done.rentalPayUrl && (
                <a
                  href={done.rentalPayUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block w-full font-bold py-3 rounded-xl border"
                  style={{ borderColor: PINK, color: PINK_TEXT }}
                >
                  תשלום על השכרת האופניים · {RENTAL_PRICE} ₪
                </a>
              )}
            </div>
          )}
          {!done.included && <p className="text-xs text-stone-400">המקום נשמר אך ורק לאחר ביצוע תשלום בפועל.</p>}
        </section>
      ) : closed ? (
        <section className="text-center bg-stone-800 rounded-xl p-5 space-y-1.5">
          <h2 className="text-lg font-bold">ההרשמה סגורה</h2>
          <p className="text-stone-400 text-sm">אם יתפנה מקום נעדכן כאן. טיולים נוספים בעמוד טיולי הרכיבה.</p>
        </section>
      ) : (
        <section className="space-y-4">
          {riderType === 'member' && (
            <p className="text-xs text-stone-400 leading-relaxed">
              רוכבי טבע בייק — הזינו את הטלפון שאיתו נרשמתם לחוג (או של ההורה), והמחיר של {MEMBER_PRICE} ₪ יחול אוטומטית.
            </p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label="שם פרטי *" value={form.first_name} onChange={(v) => set('first_name', v)} />
            <Field label="שם משפחה *" value={form.last_name} onChange={(v) => set('last_name', v)} />
          </div>
          <Field label="טלפון *" type="tel" value={form.phone} onChange={(v) => set('phone', v)} />
          <Field label="אימייל (לאישור הרשמה ותזכורת לפני הטיול)" type="email" value={form.email} onChange={(v) => set('email', v)} />

          <div>
            <p id="grp-1" className="block text-sm text-stone-400 mb-1.5">רמת רכיבה *</p>
            <div role="group" aria-labelledby="grp-1" className="grid grid-cols-3 gap-2">
              {LEVELS.map((l) => (
                <Pill key={l.value} active={form.level === l.value} onClick={() => set('level', l.value)}>
                  {l.label}
                </Pill>
              ))}
            </div>
          </div>

          <div className="bg-stone-950 rounded-xl p-3.5 space-y-3">
            <label className="flex items-start gap-2.5 cursor-pointer text-sm text-stone-300 select-none">
              <input
                type="checkbox"
                checked={wantsRental}
                onChange={(e) => setWantsRental(e.target.checked)}
                className="mt-0.5 w-[18px] h-[18px] cursor-pointer shrink-0"
                style={{ accentColor: PINK }}
              />
              <span>
                <b className="text-stone-100">🚲 צריך/ה אופניים חשמליים בהשכרה</b>
                <span className="block text-stone-400 text-xs mt-0.5">{RENTAL_PRICE} ₪ לטיול, בתשלום נפרד ממחיר הטיול</span>
              </span>
            </label>
            {wantsRental && (
              <Field label="גובה הרוכב/ת בס״מ * (להתאמת מידת האופניים)" type="number" value={rentalHeight} onChange={setRentalHeight} />
            )}
          </div>

          <div>
            <label htmlFor="notes" className="block text-sm text-stone-400 mb-1.5">הערות (רגישויות, שאלות, הגעה עם חבר/ה)</label>
            <textarea id="notes"
              value={form.notes}
              onChange={(e) => set('notes', e.target.value)}
              maxLength={500}
              rows={2}
              className="w-full bg-stone-950 border border-stone-700 rounded-lg px-3 py-2.5 text-stone-100 focus:outline-none focus:border-[#D4288A]"
            />
          </div>

          <label className="flex items-start gap-2.5 cursor-pointer text-sm text-stone-300 select-none bg-stone-950 rounded-xl p-3.5">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5 w-[18px] h-[18px] cursor-pointer shrink-0"
              style={{ accentColor: PINK }}
            />
            <span>
              אני מצהיר/ה שמצבי הבריאותי מאפשר השתתפות ברכיבת שטח, ידוע לי על הסיכונים הכרוכים בפעילות ואני נושא/ת
              באחריות המלאה לכך (לקטינים — באישור הורה).
            </span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer text-sm text-stone-300 select-none">
            <input
              type="checkbox"
              checked={whatsappOptin}
              onChange={(e) => setWhatsappOptin(e.target.checked)}
              className="mt-0.5 w-[18px] h-[18px] cursor-pointer shrink-0"
              style={{ accentColor: PINK }}
            />
            <span>{WHATSAPP_OPTIN_LABEL}</span>
          </label>

          <PrivacyNotice
            purpose="להרשמה לטיול, לקשר איתכם ולבטיחות"
            missing="לרשום לטיול"
            health
            payment="arbox"
            className="text-stone-300"
            style={{ borderColor: '#57534e' }}
          />

          {error && (
            <div role="alert" className="bg-red-950 border border-red-800 text-red-200 rounded-lg p-3 text-sm space-y-2">
              <p>{error}</p>
              {notMember && (
                <button
                  type="button"
                  onClick={() => { setRiderType('subscriber'); setNotMember(false); setError('') }}
                  className="underline font-bold"
                >
                  להירשם למנוי החודשי ({SUBSCRIPTION_PRICE} ₪)
                </button>
              )}
            </div>
          )}

          <button
            onClick={submit}
            disabled={sending}
            className="w-full text-white font-bold py-4 rounded-xl text-lg disabled:opacity-50 transition"
            style={{ background: PINK }}
          >
            {sending ? 'שולח…' : `הרשמה · ${priceFor(riderType)} ₪`}
          </button>
        </section>
      )}
    </div>
  )
}

function PriceCard({ active, onClick, label, price, unit, badge, disabled }: {
  active: boolean; onClick: () => void; label: string; price: number; unit: string; badge?: string; disabled: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      className="relative w-full rounded-xl border p-3 text-center transition disabled:cursor-default"
      style={active ? { background: `${PINK}22`, borderColor: PINK } : { background: '#0c0a09', borderColor: '#44403c' }}
    >
      {badge && (
        <span className="absolute -top-2.5 left-3 text-[10px] font-bold text-white rounded-full px-2 py-0.5" style={{ background: PINK }}>
          {badge}
        </span>
      )}
      <span className="block text-xs text-stone-400 mb-0.5">{label}</span>
      <span className="block text-2xl font-extrabold">{price} ₪</span>
      <span className="block text-[11px] text-stone-400">{unit}</span>
    </button>
  )
}

function Field({ label, value, onChange, type = 'text' }: {
  label: string; value: string; onChange: (v: string) => void; type?: string
}) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="block text-sm text-stone-400 mb-1.5">{label}</label>
      <input id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={type === 'email' ? 120 : 40}
        dir={type === 'tel' || type === 'email' || type === 'number' ? 'ltr' : undefined}
        inputMode={type === 'number' ? 'numeric' : undefined}
        className="w-full bg-stone-950 border border-stone-700 rounded-lg px-3 py-3 text-stone-100 focus:outline-none focus:border-[#D4288A]"
      />
    </div>
  )
}

function Pill({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className="py-3 px-2 rounded-lg border text-sm font-semibold transition"
      style={active ? { background: PINK, borderColor: PINK, color: '#fff' } : { background: '#0c0a09', borderColor: '#44403c', color: '#d6d3d1' }}
    >
      {children}
    </button>
  )
}
