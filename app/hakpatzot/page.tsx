'use client'

import { useEffect, useState } from 'react'
import {
  CAPACITY,
  PRICE,
  PAY_URL,
  DATES,
  DATE_LABEL,
  HOURS,
  LOCATION,
  MEETING_POINT,
  COVER_IMAGE,
  GROUP_LABEL,
  AREA_LABEL,
  WHATSAPP_CONSENT_LABEL,
} from '@/lib/hakpatzot'

// ============================================================
// הרשמה ליום הקפצות — יער שווייץ, שישי 25.12 (נתונים ב-lib/hakpatzot.ts)
// נתיב: app/hakpatzot/page.tsx · API: app/api/hakpatzot/route.ts
// ============================================================

// Teva Bike brand: purple + white, with the cover's magenta as the accent.
const PURPLE = '#7C3AED'
const PURPLE_DARK = '#3B0F6B'
const PINK = '#E11D8F'
const BG = '#14091F'
const CARD = '#1E1030'
const BORDER = '#3A2456'

const GROUPS = [
  { value: 'mini', label: 'מיני גרביטי' },
  { value: 'full', label: 'גרביטי' },
]
const AREAS = Object.entries(AREA_LABEL).map(([value, label]) => ({ value, label }))

const GEAR = ['קסדת פול פייס', 'מגני ברכיים', 'מגן חזה']

type RosterRow = { first_name: string; last_initial: string; group_type: string; area: string }
type DateStatus = { date: string; count: number; closed: boolean; roster: RosterRow[] }
type Status = { capacity: number; dates: DateStatus[] }

type FormKey = 'first_name' | 'last_name' | 'phone' | 'rider_phone' | 'group_type' | 'area'

export default function HakpatzotPage() {
  const [status, setStatus] = useState<Status | null>(null)
  const [loading, setLoading] = useState(true)

  const [form, setForm] = useState({ first_name: '', last_name: '', phone: '', rider_phone: '', group_type: '', area: '' })
  const [dates, setDates] = useState<string[]>(DATES.length === 1 ? [DATES[0].value] : [])
  const [consent, setConsent] = useState(false)
  const [whatsappOptin, setWhatsappOptin] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState<{ first_name: string; last_name: string; group_type: string; area: string; dates: string[] } | null>(null)

  const set = (k: FormKey, v: string) => setForm((f) => ({ ...f, [k]: v }))

  const toggleDate = (d: string) =>
    setDates((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]))

  async function loadStatus() {
    try {
      const r = await fetch('/api/hakpatzot', { cache: 'no-store' })
      const d = await r.json()
      setStatus(d)
    } catch {
      // best-effort — the form still works, it just won't show live counts
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetch('/api/hakpatzot', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setStatus(d))
      .catch(() => {
        // best-effort — the form still works, it just won't show live counts
      })
      .finally(() => setLoading(false))
  }, [])

  // After a successful registration, send the registrant on to the Arbox
  // payment page (the place is held only after payment).
  useEffect(() => {
    if (!done || !PAY_URL) return
    const t = setTimeout(() => {
      window.location.href = PAY_URL as string
    }, 4000)
    return () => clearTimeout(t)
  }, [done])

  async function submit() {
    setError('')
    if (!form.first_name.trim() || !form.last_name.trim()) {
      setError('חסרים שם פרטי ושם משפחה של הרוכב/ת')
      return
    }
    if (form.phone.replace(/\D/g, '').length < 9) {
      setError('מספר הטלפון של ההורה לא תקין')
      return
    }
    if (form.rider_phone.replace(/\D/g, '').length < 9) {
      setError('מספר הטלפון של הרוכב/ת לא תקין')
      return
    }
    if (dates.length === 0) {
      setError('יש לבחור תאריך')
      return
    }
    if (!form.group_type) {
      setError('יש לבחור קבוצת רכיבה')
      return
    }
    if (!form.area) {
      setError('יש לבחור אזור')
      return
    }
    if (!consent) {
      setError('יש לאשר את הצהרת ההורה על הסיכונים והאחריות')
      return
    }
    if (!whatsappOptin) {
      setError('יש לאשר קבלת הודעות בוואטסאפ')
      return
    }

    setSending(true)
    try {
      const res = await fetch('/api/hakpatzot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, dates, consent: true, whatsapp_optin: true }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data?.error || 'לא הצלחנו לשלוח. נסו שוב.')
        await loadStatus()
        return
      }
      setDone({ ...form, dates })
      await loadStatus()
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch {
      setError('לא הצלחנו לשלוח. בדקו את החיבור ונסו שוב.')
    } finally {
      setSending(false)
    }
  }

  const byDate = (d: string) => status?.dates.find((x) => x.date === d)
  const allClosed = !!status && status.dates.every((d) => d.closed)

  return (
    <div dir="rtl" className="min-h-screen text-white" style={{ background: BG }}>
      <div className="max-w-lg mx-auto">
        {/* cover */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={COVER_IMAGE}
          alt="הרשמה להקפצות יער שווייץ — טבע בייק"
          className="w-full h-auto block"
          width={900}
          height={1124}
        />

        {/* hero */}
        <header
          className="px-6 pt-6 pb-7"
          style={{ background: `linear-gradient(170deg, ${PURPLE_DARK} 0%, ${BG} 100%)` }}
        >
          <p className="text-xs font-bold tracking-[.14em] mb-2" style={{ color: '#F0ABFC' }}>
            טבע בייק · יום הקפצות
          </p>
          <h1 className="text-3xl font-extrabold mb-3">יום הקפצות טבע בייק</h1>
          <p className="text-purple-100/90 text-[15px] leading-relaxed mb-5">
            4 שעות של הקפצות ב{LOCATION}. נהג ההקפצות מעלה אתכם, ואתם רק רוכבים למטה. השאירו פרטים ותפסו מקום.
          </p>
          <ul className="flex flex-wrap gap-2 text-sm">
            {DATES.map((d) => (
              <Chip key={d.value}>📅 {d.label}</Chip>
            ))}
            <Chip>🕗 {HOURS}</Chip>
            <Chip>📍 {LOCATION}</Chip>
            <Chip>💳 {PRICE} ₪ לרוכב</Chip>
            <Chip>🎟️ עד {CAPACITY} רוכבים</Chip>
          </ul>
        </header>

        <main className="px-5 pb-10 space-y-6">
          {/* live meter */}
          {!loading && status && (
            <section aria-live="polite" className="space-y-4">
              {DATES.map((d) => {
                const s = byDate(d.value)
                const count = s?.count ?? 0
                const closed = s?.closed ?? false
                const pct = Math.min(100, Math.round((count / CAPACITY) * 100))
                return (
                  <div key={d.value}>
                    <p className="text-sm font-bold mb-1.5">{d.long}</p>
                    <div className="h-2.5 rounded-full overflow-hidden" style={{ background: BORDER }}>
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${pct}%`,
                          background: closed ? '#C97A3B' : `linear-gradient(90deg, ${PURPLE}, ${PINK})`,
                        }}
                      />
                    </div>
                    <p className="mt-1.5 text-sm font-semibold text-purple-200/70">
                      {count} / {CAPACITY} נרשמו · {closed ? 'המקומות מלאים' : `${CAPACITY - count} מקומות פנויים`}
                    </p>
                  </div>
                )
              })}
            </section>
          )}

          {/* details */}
          <Card>
            <h2 className="text-base font-bold mb-3">פרטי היום</h2>
            <ul className="space-y-2 text-[14.5px] text-purple-50/90">
              <li>📅 {DATES.map((d) => d.long).join(' ו־')} · {HOURS}.</li>
              <li>📍 רכיבה ב{LOCATION}. נקודת מפגש: {MEETING_POINT}.</li>
              <li>🚐 {PRICE} ₪ לרוכב ל־4 שעות הקפצות. נהג הקפצות בלבד, ללא מדריך מלווה.</li>
              <li>🎟️ מוגבל ל־{CAPACITY} רוכבים בלבד, לפי סדר ההרשמה.</li>
              <li>💳 התשלום בקישור של ארבוקס בלבד, וחשבונית מס נשלחת אוטומטית.</li>
              <li className="font-bold" style={{ color: '#F9A8D4' }}>
                ⚠️ המקום נשמר רק לאחר ביצוע התשלום בפועל.
              </li>
            </ul>
          </Card>

          {/* gear */}
          <Card>
            <h2 className="text-base font-bold mb-3">ציוד חובה</h2>
            <ul className="grid grid-cols-3 gap-2 text-center text-sm font-semibold">
              {GEAR.map((g) => (
                <li
                  key={g}
                  className="rounded-lg px-2 py-3"
                  style={{ background: `${PURPLE}26`, border: `1px solid ${PURPLE}66` }}
                >
                  {g}
                </li>
              ))}
            </ul>
          </Card>

          {/* responsibility */}
          <section
            className="rounded-xl p-4 text-[14px] leading-relaxed"
            style={{ background: '#2A0F22', border: `1px solid ${PINK}55` }}
          >
            <h2 className="text-base font-bold mb-2">אחריות</h2>
            <p className="text-pink-50/90">
              טבע בייק מספקת את ההקפצות בלבד. האחריות על הרכיבה עצמה אינה של טבע בייק, ואין ביום הזה מדריך מלווה.
            </p>
          </section>

          {/* form / closed / confirm */}
          {done ? (
            <section className="text-center space-y-4 py-2">
              <h2 className="text-xl font-bold">נרשמתם בהצלחה! 🎉</h2>
              <p className="text-purple-100">
                {done.first_name} {done.last_name} · {GROUP_LABEL[done.group_type]} · {AREA_LABEL[done.area]}
              </p>
              <p className="text-purple-100 font-semibold">{done.dates.map((d) => DATE_LABEL[d]).join(' + ')}</p>
              <p className="text-purple-200/80 text-sm">
                המקום נשמר רק לאחר התשלום. מעבירים אתכם עכשיו לעמוד התשלום של ארבוקס…
              </p>
              {PAY_URL ? (
                <a
                  href={PAY_URL}
                  className="block w-full text-white font-bold py-4 rounded-xl text-lg"
                  style={{ background: `linear-gradient(90deg, ${PURPLE}, ${PINK})` }}
                >
                  מעבר לתשלום · {PRICE * done.dates.length} ₪
                </a>
              ) : (
                <p className="rounded-xl p-4 font-bold" style={{ background: CARD }}>
                  לתשלום: {PRICE * done.dates.length} ₪ · קישור לתשלום יישלח אליכם בוואטסאפ
                </p>
              )}
              <p className="text-xs text-purple-200/60">לא עברתם אוטומטית? לחצו על הכפתור.</p>
            </section>
          ) : !loading && allClosed ? (
            <section className="text-center rounded-xl p-6 space-y-1.5" style={{ background: CARD }}>
              <h2 className="text-lg font-bold">ההרשמה סגורה</h2>
              <p className="text-purple-200/70 text-sm">כל {CAPACITY} המקומות נתפסו. אם יתפנה מקום נעדכן כאן.</p>
            </section>
          ) : (
            <section className="space-y-5">
              <h2 className="text-lg font-bold">טופס הרשמה</h2>
              <Field label="שם פרטי של הרוכב/ת *" value={form.first_name} onChange={(v) => set('first_name', v)} />
              <Field label="שם משפחה של הרוכב/ת *" value={form.last_name} onChange={(v) => set('last_name', v)} />
              <Field label="טלפון של ההורה הרושם *" type="tel" value={form.phone} onChange={(v) => set('phone', v)} />
              <Field label="טלפון של הרוכב/ת *" type="tel" value={form.rider_phone} onChange={(v) => set('rider_phone', v)} />

              {DATES.length > 1 && (
                <div>
                  <label className="block text-sm text-purple-200/80 mb-1.5">תאריך *</label>
                  <div className="grid grid-cols-2 gap-2">
                    {DATES.map((d) => {
                      const full = byDate(d.value)?.closed ?? false
                      return (
                        <Pill key={d.value} active={dates.includes(d.value)} disabled={full} onClick={() => toggleDate(d.value)}>
                          {d.label}
                          {full ? ' · מלא' : ''}
                        </Pill>
                      )
                    })}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-sm text-purple-200/80 mb-1.5">קבוצת רכיבה *</label>
                <div className="grid grid-cols-2 gap-2">
                  {GROUPS.map((g) => (
                    <Pill key={g.value} active={form.group_type === g.value} onClick={() => set('group_type', g.value)}>
                      {g.label}
                    </Pill>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm text-purple-200/80 mb-1.5">אזור *</label>
                <div className="grid grid-cols-3 gap-2">
                  {AREAS.map((a) => (
                    <Pill key={a.value} active={form.area === a.value} onClick={() => set('area', a.value)}>
                      {a.label}
                    </Pill>
                  ))}
                </div>
              </div>

              <Check checked={consent} onChange={setConsent} boxed>
                אני ההורה, ואני מצהיר/ה שידועים לי כל הסיכונים הכרוכים ברכיבה ביום ההקפצות, ושהאחריות אינה על טבע
                בייק. *
              </Check>

              <Check checked={whatsappOptin} onChange={setWhatsappOptin}>
                {WHATSAPP_CONSENT_LABEL} *
              </Check>

              {error && (
                <div className="bg-red-950 border border-red-800 text-red-200 rounded-lg p-3 text-sm">{error}</div>
              )}

              <button
                onClick={submit}
                disabled={sending}
                className="w-full text-white font-bold py-4 rounded-xl text-lg disabled:opacity-50 transition"
                style={{ background: `linear-gradient(90deg, ${PURPLE}, ${PINK})` }}
              >
                {sending ? 'שולח…' : `שליחה ומעבר לתשלום · ${PRICE} ₪`}
              </button>
              <p className="text-xs text-center text-purple-200/60">
                אחרי השליחה תועברו לתשלום בארבוקס. המקום נשמר רק לאחר התשלום.
              </p>
            </section>
          )}

          {/* roster */}
          {!loading &&
            status &&
            DATES.map((d) => {
              const roster = byDate(d.value)?.roster ?? []
              if (roster.length === 0) return null
              return (
                <section key={d.value}>
                  <h2 className="text-base font-bold mb-3">
                    מי כבר נרשם ({roster.length} מתוך {CAPACITY})
                  </h2>
                  <ul className="space-y-2">
                    {roster.map((r, i) => (
                      <li
                        key={i}
                        className="flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-sm flex-wrap"
                        style={{ background: CARD }}
                      >
                        <span className="font-semibold">
                          {r.first_name} {r.last_initial}
                          {r.last_initial ? '׳' : ''}
                        </span>
                        <span className="flex gap-1.5">
                          <span
                            className="text-xs font-bold rounded-full px-2.5 py-1"
                            style={{ background: `${PURPLE}33`, color: '#DDD6FE' }}
                          >
                            {GROUP_LABEL[r.group_type] ?? r.group_type}
                          </span>
                          <span className="text-xs font-bold rounded-full px-2.5 py-1" style={{ background: `${PINK}22`, color: '#F9A8D4' }}>
                            {AREA_LABEL[r.area] ?? r.area}
                          </span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )
            })}

          <p className="text-center text-sm text-purple-200/60 pt-2">
            שאלות? אני כאן לכל שאלה. מתרגשים לראות אתכם על האופניים! 🤘🔥
          </p>
        </main>
      </div>
    </div>
  )
}

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <li className="rounded-full px-3.5 py-1.5" style={{ background: 'rgba(255,255,255,.1)', border: '1px solid rgba(255,255,255,.18)' }}>
      {children}
    </li>
  )
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <section className="rounded-xl p-4" style={{ background: CARD, border: `1px solid ${BORDER}` }}>
      {children}
    </section>
  )
}

function Check({
  checked,
  onChange,
  children,
  boxed = false,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  children: React.ReactNode
  boxed?: boolean
}) {
  return (
    <label
      className={`flex items-start gap-2.5 cursor-pointer text-sm text-purple-50/90 select-none ${boxed ? 'rounded-xl p-4' : ''}`}
      style={boxed ? { background: CARD, border: `1px solid ${BORDER}` } : undefined}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 w-[18px] h-[18px] cursor-pointer shrink-0"
        style={{ accentColor: PURPLE }}
      />
      <span>{children}</span>
    </label>
  )
}

function Field({
  label,
  value,
  onChange,
  type = 'text',
}: {
  label: string
  value: string
  onChange: (v: string) => void
  type?: string
}) {
  return (
    <div>
      <label className="block text-sm text-purple-200/80 mb-1.5">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={40}
        dir={type === 'tel' ? 'ltr' : undefined}
        inputMode={type === 'tel' ? 'tel' : undefined}
        className="w-full rounded-lg px-3 py-3 text-white focus:outline-none focus:border-[#7C3AED]"
        style={{ background: CARD, border: `1px solid ${BORDER}` }}
      />
    </div>
  )
}

function Pill({
  active,
  onClick,
  children,
  disabled = false,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="py-3 px-2 rounded-lg border text-sm font-semibold transition disabled:opacity-40"
      style={
        active
          ? { background: PURPLE, borderColor: PURPLE, color: '#fff' }
          : { background: CARD, borderColor: BORDER, color: '#E9D5FF' }
      }
    >
      {children}
    </button>
  )
}
