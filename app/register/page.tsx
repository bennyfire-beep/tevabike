'use client'

import { useState, useEffect, use } from 'react'
import { WHATSAPP_OPTIN_LABEL } from '@/lib/whatsapp-optin'
import {
  HAIFA_AGES, HAIFA_BRANCH, HAIFA_COORDINATOR, HAIFA_DAY_INDEX, HAIFA_DAY_LABEL, HAIFA_GEAR,
  HAIFA_MEETING_POINT, HAIFA_OPENING, HAIFA_PRICE, HAIFA_RATIO, HAIFA_TIME, HAIFA_WHATSAPP_URL,
} from '@/lib/haifa'
import { FIXED_BRANCHES, KIDS_LAST_CHARGE_LABEL, PAYMENT_OPEN, TEST_CHARGES, TEST_PRICE, TRACK_BRANCH_DAYS, TRACK_PRICES, clubPrice } from '@/lib/club-pricing'

const MATNAS_URL = 'https://hugim.eprmuni.co.il/class-search-results?municipalityCode=41&classes=2181'

// המבצע יורד אוטומטית ב-1 בספטמבר 2026
const PROMO_ENDS = new Date('2026-09-01T00:00:00+03:00')
const promoActive = () => new Date() < PROMO_ENDS

// חוגי ילדים ונוער — כל הסניפים הפעילים.
const BRANCHES = [
  { value: 'משגב', label: 'משגב', day: 'ראשון וחמישי 15:30–17:00' },
  { value: 'ביריה', label: 'ביריה', day: 'שני ורביעי 16:00–17:15' },
  { value: 'מטה אשר', label: 'מטה אשר', day: 'שלישי', external: true },
  { value: 'פרוד-אמירים', label: 'פרוד-אמירים', day: 'רביעי 15:45–17:00' },
  { value: 'צורית-גילון', label: 'צורית-גילון', day: 'שלישי 14:45–15:45' },
  { value: HAIFA_BRANCH, label: 'חיפה 🆕', day: `${HAIFA_DAY_LABEL} ${HAIFA_TIME} · גילאי ${HAIFA_AGES}` },
  { value: 'אחר', label: 'אחר', day: '' },
]

// חוג בית-ספרי חד-מסלולי — יום, מחיר ומדריך קבועים, אין בחירת מסלול/יום.
const GILON_BRANCH = 'צורית-גילון'
const GILON_PRICE = FIXED_BRANCHES[GILON_BRANCH].price
const GILON_INSTRUCTOR = 'ארז דגן'

// מבוגרים — כרגע פעיל רק משגב (ביריה, מטה אשר ופרוד-אמירים הן חוגי ילדים/נוער
// בלבד ולא רלוונטיות למבוגרים). לוח הזמנים המלא מוצג בנפרד, ב-MISGAV_ADULT_SESSIONS.
const ADULT_BRANCHES = [
  { value: 'משגב', label: 'משגב', day: '' },
  { value: 'אחר', label: 'אחר', day: '' },
]

// פירוט האימונים במשגב למבוגרים — הנרשם בוחר אימון אחד מתוך החמישה (radio
// יחיד). dayIndex (0=ראשון..4=חמישי) נשמר בשדה chosen_day הקיים — אותו שדה
// שכבר משמש למסלול "פעם בשבוע" של ילדים — ומגיע במייל האישור דרך DAY_LABEL
// שם, בלי צורך בעמודה נוספת. sent as class_type so the coordinator screen
// (which already renders class_type next to the branch) shows which session.
const MISGAV_ADULT_SESSIONS = [
  { dayIndex: 0, day: "יום א'", type: 'טכני', time: '6:30–8:00' },
  { dayIndex: 1, day: "יום ב'", type: 'כושר ואושר', time: '6:00–7:15' },
  { dayIndex: 2, day: "יום ג'", type: 'כושר נשים', time: '6:00–7:15' },
  { dayIndex: 3, day: "יום ד'", type: 'חשמלי טכני', time: '6:00–7:15' },
  { dayIndex: 4, day: "יום ה'", type: 'נשים טכני', time: '6:00–7:15' },
]

// Summer 2026 tracks. Friday (יומועדון) is cancelled, so the only remaining
// membership_plan value is 'center' — the track is what varies now.
const TRACKS = [
  {
    value: 'once_weekly',
    title: 'פעם בשבוע',
    price: TRACK_PRICES.once_weekly,
    desc: 'אימון קבוע אחד בשבוע — בוחרים יום',
  },
  {
    value: 'twice_weekly',
    title: 'פעמיים בשבוע',
    price: TRACK_PRICES.twice_weekly,
    desc: 'שני הימים — אימון כפול בשבוע',
    best: true,
  },
]

// Fixed-price branches other than Gilon/Haifa (which have their own boxes).
const PROD_BRANCH = 'פרוד-אמירים'

export default function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  // Deep link from a branch page, e.g. /haifa → /register?type=kids&branch=חיפה
  const sp = use(searchParams)
  const qType = sp.type === 'kids' || sp.type === 'adults' ? sp.type : ''
  const qBranch =
    qType === 'kids' && typeof sp.branch === 'string' && BRANCHES.some((b) => b.value === sp.branch)
      ? sp.branch
      : ''
  // Hidden ₪1 test link: /register?test=<CLUB_PAYMENT_TEST_CODE> (checked on the server).
  const testCode = typeof sp.test === 'string' ? sp.test : ''
  const paymentFailed = sp.payment === 'failed'
  const [type, setType] = useState<'' | 'kids' | 'adults'>(qType)
  const [form, setForm] = useState({
    child_name: '',
    child_age: '',
    branch: qBranch,
    city: '',
    class_type: '',
    membership_plan: '',
    track: '',
    chosen_day: '',
    full_name: '',
    phone: '',
    email: '',
    notes: '',
  })
  const [whatsappOptin, setWhatsappOptin] = useState(false)
  const [termsAccepted, setTermsAccepted] = useState(false)
  const [utm, setUtm] = useState<{ utm_source?: string; utm_medium?: string; utm_campaign?: string }>({})

  // Capture campaign tags from the landing URL and keep them for the session,
  // so a registration can be traced back to the ad that produced it even if
  // the visitor browsed a few pages before signing up.
  useEffect(() => {
    const KEY = 'tb_utm'
    try {
      const q = new URLSearchParams(window.location.search)
      const fresh = {
        utm_source:   q.get('utm_source')   || undefined,
        utm_medium:   q.get('utm_medium')   || undefined,
        utm_campaign: q.get('utm_campaign') || undefined,
      }
      if (fresh.utm_source || fresh.utm_medium || fresh.utm_campaign) {
        sessionStorage.setItem(KEY, JSON.stringify(fresh))
        setUtm(fresh)
        return
      }
      const saved = sessionStorage.getItem(KEY)
      if (saved) setUtm(JSON.parse(saved))
    } catch {
      // storage blocked (private browsing) — tracking is optional, carry on
    }
  }, [])

  const [sending, setSending] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')

  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }))
  const isKids = type === 'kids'
  const isMatteAsher = form.branch === 'מטה אשר'
  const isGilon = form.branch === GILON_BRANCH
  // חיפה — כמו גילון: מסלול אחד קבוע (שני, ₪300), אין בחירת מסלול/יום.
  const isHaifa = isKids && form.branch === HAIFA_BRANCH
  const isProd = isKids && form.branch === PROD_BRANCH
  const noTrack = isKids && !!FIXED_BRANCHES[form.branch]
  const trackDays = TRACK_BRANCH_DAYS[form.branch] ?? []
  // Paid on the site with an iCredit standing order (הוראת קבע)?
  const price = type ? clubPrice({ type, branch: form.branch, track: isKids ? form.track : null }) : null
  const payNow = (PAYMENT_OPEN || !!testCode) && !!price
  const promo = promoActive()

  async function submit() {
    setError('')
    const missing = isKids
      ? !form.child_name || !form.full_name || !form.phone || !form.branch || !form.city
      : !form.full_name || !form.phone || !form.branch || !form.city

    if (missing) {
      setError(
        isKids
          ? 'חסרים שדות חובה: שם הילד, יישוב, סניף, שם ההורה וטלפון'
          : 'חסרים שדות חובה: שם מלא, יישוב, סניף וטלפון'
      )
      return
    }
    if (isKids && !noTrack && !form.track) {
      setError('בחרו מסלול הרשמה')
      return
    }
    if (isKids && !noTrack && form.track === 'once_weekly' && !form.chosen_day) {
      setError('בחרו יום קבוע')
      return
    }
    if (payNow && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setError('צריך כתובת מייל תקינה: אליה תישלח החשבונית החודשית')
      return
    }
    if (!isKids && form.branch === 'משגב' && !form.chosen_day) {
      setError('בחרו אימון')
      return
    }
    if (!termsAccepted) {
      setError('יש לאשר את תקנון ההשתתפות')
      return
    }

    // מבוגר שבחר משגב: תואמים את chosen_day לאימון שנבחר, ומעדכנים את
    // class_type לשם האימון (למשל "כושר ואושר") כדי שהרכזת תראה בדיוק
    // לאיזה אימון נרשמו — לא רק לאיזה יום.
    const misgavSession =
      !isKids && form.branch === 'משגב'
        ? MISGAV_ADULT_SESSIONS.find((s) => String(s.dayIndex) === form.chosen_day)
        : null

    setSending(true)
    try {
      const res = await fetch('/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          // Friday is cancelled, so every kids registration is a plain branch
          // membership; the track is what carries the price distinction now.
          membership_plan: isKids ? 'center' : form.membership_plan || null,
          // A twice-weekly student attends both days, so no single chosen day.
          track: isHaifa ? 'once_weekly' : form.track || null,
          chosen_day: isHaifa ? HAIFA_DAY_INDEX : form.track === 'twice_weekly' ? null : form.chosen_day || null,
          class_type: misgavSession ? misgavSession.type : form.class_type,
          amount_monthly: price?.amount ?? (isHaifa ? HAIFA_PRICE : null),
          test_code: testCode || undefined,
          registration_type: type,
          promo_code: promo ? 'BOOST5' : null,
          whatsapp_optin: whatsappOptin,
          ...utm,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'שגיאה בשליחה')
      if (data.payUrl) {
        // On to iCredit's secure page to set up the standing order.
        window.location.href = data.payUrl
        return
      }
      setDone(true)
    } catch (e: any) {
      setError(e.message)
    } finally {
      setSending(false)
    }
  }

  if (done) {
    return (
      <div dir="rtl" className="min-h-screen bg-stone-950 text-stone-100 flex items-center justify-center p-6">
        <div className="max-w-md text-center space-y-4">
          <div className="text-5xl">🚵</div>
          <h1 className="text-2xl font-bold text-lime-400">ההרשמה נקלטה</h1>
          <p className="text-stone-300 leading-relaxed">
            תודה! נבדוק את הפרטים, נשבץ לקבוצה המתאימה ונשלח קישור
            לתשלום והצטרפות לאפליקציית טבע בייק.
          </p>
          <p className="text-sm text-stone-500">בדרך כלל תוך יום עסקים אחד.</p>
          <a href="/" className="inline-block mt-4 text-lime-400 underline">חזרה לאתר</a>
        </div>
      </div>
    )
  }

  return (
    <div dir="rtl" className="min-h-screen bg-stone-950 text-stone-100 py-10 px-4">
      <div className="max-w-lg mx-auto">
        <header className="mb-6">
          <p className="text-lime-400 text-sm tracking-widest mb-2">טבע בייק · שנת פעילות</p>
          <h1 className="text-3xl font-bold">הרשמה לקבוצות</h1>
        </header>

        {promo && (
          <div className="bg-gradient-to-l from-fuchsia-900/60 to-purple-900/40 border border-fuchsia-600 rounded-xl p-4 mb-6">
            <p className="font-bold text-fuchsia-200">⚡ בוסט הרשמה — 5% הנחה</p>
            <p className="text-sm text-fuchsia-100/80 mt-1">
              לחברים קיימים ולמצטרפים חדשים. ההנחה תקפה להרשמות עד 31.8 ותחושב בקישור התשלום.
            </p>
          </div>
        )}

        {paymentFailed && (
          <div className="bg-red-950 border border-red-800 text-red-200 rounded-xl p-4 mb-6 text-sm">
            התשלום לא הושלם. אפשר למלא את הטופס שוב, או לפנות לטל ברקן (050-5358071) ונשלים את ההרשמה יחד.
          </div>
        )}

        {/* בחירת סוג הרשמה */}
        <div className="grid grid-cols-2 gap-3 mb-6">
          <button
            type="button"
            onClick={() => { setType('kids'); set('chosen_day', '') }}
            className={`p-5 rounded-xl border text-right transition ${
              type === 'kids' ? 'bg-lime-400 text-stone-950 border-lime-400' : 'bg-stone-900 border-stone-700 hover:border-stone-500'
            }`}
          >
            <div className="text-2xl mb-1">🧒</div>
            <div className="font-bold">ילדים ונוער</div>
            <div className={`text-xs mt-0.5 ${type === 'kids' ? 'text-stone-800' : 'text-stone-500'}`}>הורה רושם את הילד</div>
          </button>
          <button
            type="button"
            onClick={() => { setType('adults'); set('chosen_day', '') }}
            className={`p-5 rounded-xl border text-right transition ${
              type === 'adults' ? 'bg-lime-400 text-stone-950 border-lime-400' : 'bg-stone-900 border-stone-700 hover:border-stone-500'
            }`}
          >
            <div className="text-2xl mb-1">🚴</div>
            <div className="font-bold">מבוגרים</div>
            <div className={`text-xs mt-0.5 ${type === 'adults' ? 'text-stone-800' : 'text-stone-500'}`}>רושם את עצמי</div>
          </button>
        </div>

        {!type ? (
          <p className="text-center text-stone-500 text-sm">בחרו סוג הרשמה כדי להמשיך</p>
        ) : (
          <div className="space-y-5">
            <Section title={isKids ? 'הרוכב' : 'הפרטים שלך'}>
              {isKids && <Field label="שם מלא של הילד/ה *" value={form.child_name} onChange={(v) => set('child_name', v)} />}
              {!isKids && <Field label="שם מלא *" value={form.full_name} onChange={(v) => set('full_name', v)} />}
              <Field label="גיל" type="number" value={form.child_age} onChange={(v) => set('child_age', v)} />
              <Field label="יישוב מגורים *" value={form.city} onChange={(v) => set('city', v)} placeholder="למשל: שכניה, נהריה, צפת" />
            </Section>

            <Section title="הסניף">
              <div>
                <label className="block text-sm text-stone-400 mb-1.5">איפה נוח לכם להתאמן? *</label>
                <div className="grid grid-cols-2 gap-2">
                  {(isKids ? BRANCHES : ADULT_BRANCHES).map((b) => (
                    <button
                      key={b.value}
                      type="button"
                      onClick={() => {
                        set('branch', b.value)
                        // המסלול הישן שייך רק ל"משגב" אצל מבוגרים — סניף אחר מבטל אותו.
                        if (!isKids && b.value !== 'משגב') set('chosen_day', '')
                        // סניף במחיר קבוע (גילון, פרוד-אמירים, חיפה): מסלול ויום קבועים —
                        // אין בחירה, נקבע אוטומטית. בגילון גם המדריך קבוע.
                        const fixed = isKids ? FIXED_BRANCHES[b.value] : undefined
                        if (fixed) {
                          set('track', 'once_weekly')
                          set('chosen_day', fixed.dayIndex)
                          set('class_type', b.value === GILON_BRANCH ? GILON_INSTRUCTOR : '')
                        } else if (isKids && (FIXED_BRANCHES[form.branch] || form.branch !== b.value)) {
                          // מעבר סניף — מנקים כדי לא לגרור יום/מסלול של סניף אחר.
                          set('track', '')
                          set('chosen_day', '')
                          if (form.branch === GILON_BRANCH) set('class_type', '')
                        }
                      }}
                      className={`py-3 px-2 rounded-lg border text-sm transition ${
                        form.branch === b.value
                          ? 'bg-lime-400 text-stone-950 border-lime-400 font-semibold'
                          : 'bg-stone-900 border-stone-700 text-stone-300 hover:border-stone-500'
                      }`}
                    >
                      <div>{b.label}</div>
                      {b.day && (
                        <div className={`text-[11px] mt-0.5 ${form.branch === b.value ? 'text-stone-700' : 'text-stone-500'}`}>
                          {b.day}
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              </div>

              {/* מבוגרים + משגב — בחירת אימון אחד מתוך החמישה (radio יחיד) */}
              {!isKids && form.branch === 'משגב' && (
                <fieldset className="space-y-2 border-0 p-0 m-0">
                  <legend className="text-sm text-stone-300 font-semibold mb-1.5">באיזה אימון תרצו להשתתף? *</legend>
                  {MISGAV_ADULT_SESSIONS.map((s) => {
                    const selected = form.chosen_day === String(s.dayIndex)
                    return (
                      <label
                        key={s.dayIndex}
                        className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 cursor-pointer transition ${
                          selected
                            ? 'bg-lime-400 text-stone-950 border-lime-400 font-semibold'
                            : 'bg-stone-950 border-stone-700 text-stone-300 hover:border-stone-500'
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <input
                            type="radio"
                            name="misgav-session"
                            value={s.dayIndex}
                            checked={selected}
                            onChange={() => set('chosen_day', String(s.dayIndex))}
                            className="w-4 h-4 accent-lime-700 cursor-pointer shrink-0"
                          />
                          <span>{s.day} · {s.type}</span>
                        </span>
                        <span dir="ltr" className={`text-xs ${selected ? 'text-stone-800' : 'text-stone-500'}`}>{s.time}</span>
                      </label>
                    )
                  })}
                </fieldset>
              )}
            </Section>

            {/* מטה אשר – מעבר ישיר לאתר המתנ"ס */}
            {isMatteAsher ? (
              <a
                href={MATNAS_URL}
                target="_blank"
                rel="noreferrer"
                className="block text-center bg-lime-400 text-stone-950 font-bold py-4 rounded-xl text-lg"
              >
                להרשמה במטה אשר ←
              </a>
            ) : (
              <>
                {isKids && isGilon && (
                  <Section title="פרטי החוג">
                    <div className="rounded-lg border border-stone-700 bg-stone-950 p-4 space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span className="text-stone-400">יום ושעה</span>
                        <span className="font-semibold">שלישי, 14:45–15:45</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-stone-400">מדריך</span>
                        <span className="font-semibold">{GILON_INSTRUCTOR}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-stone-400">מסלול</span>
                        <span className="font-semibold">פעם בשבוע</span>
                      </div>
                      <div className="flex justify-between border-t border-stone-800 pt-2">
                        <span className="text-stone-400">מחיר</span>
                        <span className="font-bold text-lime-400">₪{GILON_PRICE} לחודש</span>
                      </div>
                    </div>
                  </Section>
                )}

                {isProd && (
                  <Section title="פרטי החוג">
                    <div className="rounded-lg border border-stone-700 bg-stone-950 p-4 space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span className="text-stone-400">יום ושעה</span>
                        <span className="font-semibold">{FIXED_BRANCHES[PROD_BRANCH].dayLabel}</span>
                      </div>
                      <div className="flex justify-between border-t border-stone-800 pt-2">
                        <span className="text-stone-400">מחיר</span>
                        <span className="font-bold text-lime-400">₪{FIXED_BRANCHES[PROD_BRANCH].price} לחודש</span>
                      </div>
                    </div>
                  </Section>
                )}

                {isHaifa && (
                  <Section title="קבוצת חיפה">
                    <div className="rounded-lg border border-fuchsia-700 bg-fuchsia-950/40 p-4 space-y-2 text-sm leading-relaxed">
                      <p className="font-semibold text-fuchsia-200">🆕 קבוצת אנדורו חדשה לילדות ולילדים בגילאי {HAIFA_AGES}</p>
                      <div className="flex justify-between gap-3">
                        <span className="text-stone-400">פתיחה</span>
                        <span className="font-semibold">{HAIFA_OPENING}</span>
                      </div>
                      <div className="flex justify-between gap-3">
                        <span className="text-stone-400">יום ושעה</span>
                        <span className="font-semibold">{HAIFA_DAY_LABEL}, <span dir="ltr">{HAIFA_TIME}</span></span>
                      </div>
                      <div className="flex justify-between gap-3">
                        <span className="text-stone-400">מקום מפגש</span>
                        <span className="font-semibold text-left">{HAIFA_MEETING_POINT}</span>
                      </div>
                      <div className="flex justify-between gap-3">
                        <span className="text-stone-400">יחס הדרכה</span>
                        <span className="font-semibold">{HAIFA_RATIO}</span>
                      </div>
                      <div className="flex justify-between gap-3">
                        <span className="text-stone-400">להביא</span>
                        <span className="font-semibold text-left">{HAIFA_GEAR.join(', ')}</span>
                      </div>
                      <div className="flex justify-between gap-3 border-t border-stone-800 pt-2">
                        <span className="text-stone-400">מחיר</span>
                        <span className="font-bold text-lime-400">₪{HAIFA_PRICE} לחודש</span>
                      </div>
                      <p className="text-stone-400 text-xs">{HAIFA_COORDINATOR}, רכז הקבוצה, יחזור אליכם עם תאריך האימון הראשון וקישור לתשלום.</p>
                      <a href={HAIFA_WHATSAPP_URL} target="_blank" rel="noreferrer" className="inline-block text-fuchsia-300 underline">
                        שאלות? שלחו &quot;חיפה&quot; בוואטסאפ לטל ←
                      </a>
                    </div>
                  </Section>
                )}

                {isKids && !noTrack && (
                  <Section title="מסלול הרשמה">
                    <div className="space-y-2">
                      {TRACKS.map((p) => {
                        const selected = form.track === p.value
                        return (
                          <button
                            key={p.value}
                            type="button"
                            onClick={() => {
                              set('track', p.value)
                              if (p.value === 'twice_weekly') set('chosen_day', '')
                            }}
                            className={`w-full text-right p-4 rounded-lg border transition ${
                              selected
                                ? 'bg-lime-400 text-stone-950 border-lime-400'
                                : 'bg-stone-950 border-stone-700 hover:border-stone-500'
                            }`}
                          >
                            <div className="flex justify-between items-start gap-3">
                              <div>
                                <div className="font-bold flex items-center gap-2">
                                  {p.title}
                                  {p.best && (
                                    <span className={`text-[10px] px-2 py-0.5 rounded-full ${selected ? 'bg-stone-900 text-lime-300' : 'bg-lime-400 text-stone-950'}`}>
                                      הכי משתלם
                                    </span>
                                  )}
                                </div>
                                <div className={`text-xs mt-1 ${selected ? 'text-stone-700' : 'text-stone-400'}`}>{p.desc}</div>
                              </div>
                              <div className="text-left whitespace-nowrap">
                                <div className="font-bold text-lg">₪{p.price}</div>
                                <div className={`text-[11px] ${selected ? 'text-stone-700' : 'text-stone-500'}`}>לחודש</div>
                              </div>
                            </div>
                          </button>
                        )
                      })}
                    </div>

                    {/* Once-weekly students commit to one fixed day. */}
                    {form.track === 'once_weekly' && (
                      <div className="pt-1">
                        <div className="text-xs text-stone-400 mb-2">איזה יום? *</div>
                        <div className="grid grid-cols-2 gap-2">
                          {trackDays.map((d) => {
                            const selected = form.chosen_day === d.value
                            return (
                              <button
                                key={d.value}
                                type="button"
                                onClick={() => set('chosen_day', d.value)}
                                className={`p-3 rounded-lg border text-sm font-bold transition ${
                                  selected
                                    ? 'bg-lime-400 text-stone-950 border-lime-400'
                                    : 'bg-stone-950 border-stone-700 hover:border-stone-500'
                                }`}
                              >
                                {d.label}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    )}

                    <p className="text-xs text-stone-500 leading-relaxed">
                      במסלול פעם בשבוע בוחרים יום קבוע אחד ונשארים איתו לאורך השנה.
                    </p>
                  </Section>
                )}

                {/* אצל מבוגר שנרשם למשגב, סוג האימון כבר נקבע מהבחירה למעלה —
                    שדה "ניסיון קודם" חופשי היה רק מבלבל לצד זה. */}
                {!(!isKids && form.branch === 'משגב') && !isGilon && (
                  <Section title="ניסיון">
                    <Field
                      label="ניסיון קודם ברכיבה"
                      value={form.class_type}
                      onChange={(v) => set('class_type', v)}
                      placeholder="מתחיל / רכב שנה / מתקדם"
                    />
                  </Section>
                )}

                <Section title={isKids ? 'ההורה' : 'יצירת קשר'}>
                  {isKids && <Field label="שם ההורה *" value={form.full_name} onChange={(v) => set('full_name', v)} />}
                  <Field label="טלפון *" type="tel" value={form.phone} onChange={(v) => set('phone', v)} />
                  <Field label={payNow ? 'אימייל * (לחשבונית)' : 'אימייל'} type="email" value={form.email} onChange={(v) => set('email', v)} />
                </Section>

                <Section title="הערות">
                  <Field
                    label="בריאות, אלרגיות או כל דבר שכדאי שנדע"
                    value={form.notes}
                    onChange={(v) => set('notes', v)}
                    textarea
                  />
                </Section>

                <label className="flex items-start gap-2.5 cursor-pointer text-sm text-stone-300 select-none">
                  <input
                    type="checkbox"
                    checked={whatsappOptin}
                    onChange={(e) => setWhatsappOptin(e.target.checked)}
                    className="mt-0.5 w-[18px] h-[18px] accent-lime-400 cursor-pointer shrink-0"
                  />
                  <span>{WHATSAPP_OPTIN_LABEL}</span>
                </label>

                <label className="flex items-start gap-2.5 cursor-pointer text-sm text-stone-300 select-none">
                  <input
                    type="checkbox"
                    checked={termsAccepted}
                    onChange={(e) => setTermsAccepted(e.target.checked)}
                    className="mt-0.5 w-[18px] h-[18px] accent-lime-400 cursor-pointer shrink-0"
                  />
                  <span>
                    קראתי ואני מסכים/ה ל
                    <a href="/terms" target="_blank" rel="noopener noreferrer" className="underline text-lime-300 hover:text-lime-200">
                      תקנון ההשתתפות במועדון
                    </a>{' '}*
                  </span>
                </label>

                {payNow && price && (
                  <div className="rounded-xl border border-lime-700 bg-lime-950/30 p-4 text-sm space-y-1">
                    <div className="flex justify-between">
                      <span className="text-stone-300">{price.label}</span>
                      <span className="font-bold text-lime-400">
                        ₪{testCode ? TEST_PRICE : price.amount} לחודש{testCode ? ' (בדיקה)' : ''}
                      </span>
                    </div>
                    <p className="text-xs text-stone-400 leading-relaxed">
                      התשלום בכרטיס אשראי בהוראת קבע חודשית, בעמוד המאובטח של iCredit, ב-1 בכל חודש עבור החודש הקרוב.{' '}
                      {testCode
                        ? `בדיקה: ${TEST_CHARGES} חיובים בלבד.`
                        : isKids
                          ? `החיוב האחרון ב${KIDS_LAST_CHARGE_LABEL}, סוף שנת הפעילות.`
                          : 'החיוב נמשך עד שמבקשים לעצור (הודעה 14 יום מראש).'}{' '}
                      חשבונית מס קבלה נשלחת במייל בכל חיוב. פרטים בתקנון.
                    </p>
                  </div>
                )}

                {error && <div className="bg-red-950 border border-red-800 text-red-200 rounded-lg p-3 text-sm">{error}</div>}

                <button
                  onClick={submit}
                  disabled={sending}
                  className="w-full bg-lime-400 text-stone-950 font-bold py-4 rounded-xl text-lg disabled:opacity-50 hover:bg-lime-300 transition"
                >
                  {sending ? 'שולח…' : payNow ? 'הרשמה ומעבר לתשלום' : 'שליחת הרשמה'}
                </button>

                {!payNow && (
                  <p className="text-xs text-stone-500 text-center">
                    שליחת הטופס אינה מהווה תשלום. קישור התשלום יישלח לאחר שיבוץ לקבוצה.
                  </p>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-stone-900/60 border border-stone-800 rounded-xl p-5 space-y-4">
      <h2 className="text-lime-400 font-semibold text-sm">{title}</h2>
      {children}
    </div>
  )
}

function Field({
  label,
  value,
  onChange,
  type = 'text',
  placeholder,
  textarea,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  type?: string
  placeholder?: string
  textarea?: boolean
}) {
  const cls =
    'w-full bg-stone-950 border border-stone-700 rounded-lg px-3 py-3 text-stone-100 placeholder-stone-600 focus:border-lime-400 focus:outline-none'
  return (
    <div>
      <label className="block text-sm text-stone-400 mb-1.5">{label}</label>
      {textarea ? (
        <textarea rows={3} className={cls} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input type={type} className={cls} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      )}
    </div>
  )
}
