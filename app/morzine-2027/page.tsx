'use client'
import { useState, useEffect } from 'react'
import { shrinkImage } from '@/lib/shrink-image'
import {
  EARLY_BIRD_SLOTS, FLIGHT_ESTIMATE, LAST_DAYS_TEXT, YOUTH_OPTIONS, YOUTH_OPTION_LIST,
  type YouthOption, type YouthOptionId,
} from '@/lib/morzine-youth'

// ============================================================
// נתיב: app/morzine-2027/page.tsx
// חופשת רכיבה לנוער במורזין 2027 — עמוד מידע + הרשמה
// שתי אפשרויות (שבועיים / 19 יום). תאריכים ומחירים: lib/morzine-youth.ts
// (חלק המבוגרים יתווסף בהמשך לאותו עמוד)
// ============================================================

const BG = '#1a1f1c'
const PANEL = '#232a26'
const BORDER = '#38443d'
const TEXT = '#e8efe9'
const MUTED = '#7a8f7d'
const PINK = '#ec4899'

const DEPOSIT = 1800

// השרת (Vercel) דוחה בקשה מעל 4.5MB, ושני הקבצים נשלחים יחד
const MAX_UPLOAD_TOTAL = 4.2 * 1024 * 1024

export default function MorzineYouthPage() {
  const [form, setForm] = useState({
    rider_name_he: '', rider_name_en: '', birth_date: '', id_number: '',
    rider_phone: '', parent_phone: '', email: '', address: '',
  })
  const [optionId, setOptionId] = useState<YouthOptionId | null>(null)
  const [passportFile, setPassportFile] = useState<File | null>(null)
  const [facePhoto, setFacePhoto] = useState<File | null>(null)
  const [termsAccepted, setTermsAccepted] = useState(false)
  const [healthDeclared, setHealthDeclared] = useState(false)
  const [insuranceCommitted, setInsuranceCommitted] = useState(false)
  const [showTerms, setShowTerms] = useState(false)

  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  // מחיר עדכני (כולל מחיר השקה ל-8 הנרשמים הראשונים) — נטען מה-API
  const twoWeeks = YOUTH_OPTIONS.two_weeks
  const [twoWeeksPrice, setTwoWeeksPrice] = useState(twoWeeks.price)
  const [earlyBirdSlotsLeft, setEarlyBirdSlotsLeft] = useState(0)

  useEffect(() => {
    fetch('/api/morzine-youth-register')
      .then(r => r.json())
      .then(d => {
        if (d.ok) {
          setTwoWeeksPrice(d.price)
          setEarlyBirdSlotsLeft(d.earlyBirdSlotsLeft)
        }
      })
      .catch(() => {})
  }, [])

  const priceOf = (o: YouthOption) => (o.id === 'two_weeks' ? twoWeeksPrice : o.price)
  // תנאי מחיר ההשקה, צמוד לכל מקום שמציג את המחיר. נעלם כשהמכסה מתמלאת והמחיר עולה
  const launchNote = (o: YouthOption) =>
    o.regularPrice !== null && priceOf(o) < o.regularPrice
      ? `ל-${EARLY_BIRD_SLOTS} הנרשמים הראשונים, אחר כך ${o.regularPrice.toLocaleString()} ₪`
      : null
  const chosen = optionId ? YOUTH_OPTIONS[optionId] : null
  const flightEstimate = FLIGHT_ESTIMATE.out + FLIGHT_ESTIMATE.back

  function set(field: string, value: string) {
    setForm(prev => ({ ...prev, [field]: value }))
  }

  async function submit() {
    setError('')
    if (!optionId) { setError('יש לבחור אפשרות: שבועיים או 19 יום'); return }
    const required = Object.values(form).every(v => v.trim() !== '')
    if (!required) { setError('נא למלא את כל השדות'); return }
    if (!passportFile) { setError('יש להעלות צילום דרכון בתוקף'); return }
    if (!facePhoto) { setError('יש להעלות תמונת פנים לבייק-פס'); return }
    if (!termsAccepted || !healthDeclared || !insuranceCommitted) {
      setError('יש לאשר את שלוש ההצהרות כדי להירשם'); return
    }

    setSending(true)
    try {
      const passport = await shrinkImage(passportFile)
      const face = await shrinkImage(facePhoto)
      if (passport.size + face.size > MAX_UPLOAD_TOTAL) {
        setError('הקבצים גדולים מדי. אפשר לצלם מסך של הדרכון או של התמונה ולהעלות את הצילום.')
        setSending(false); return
      }

      const fd = new FormData()
      Object.entries(form).forEach(([k, v]) => fd.append(k, v))
      fd.append('trip_option', optionId)
      fd.append('terms_accepted', String(termsAccepted))
      fd.append('health_declared', String(healthDeclared))
      fd.append('insurance_committed', String(insuranceCommitted))
      fd.append('passport', passport)
      fd.append('face_photo', face)

      const res = await fetch('/api/morzine-youth-register', { method: 'POST', body: fd })
      const data = await res.json()
      if (!data.ok) { setError(data.error || 'משהו השתבש'); setSending(false); return }
      setDone(true)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch {
      setError('אין חיבור לשרת. נסו שוב.')
    }
    setSending(false)
  }

  const input: React.CSSProperties = {
    width: '100%', background: BG, border: `1px solid ${BORDER}`, borderRadius: 8,
    color: TEXT, fontFamily: 'Heebo, Arial, sans-serif', fontSize: 15,
    padding: '11px 13px', outline: 'none', boxSizing: 'border-box',
  }
  const label: React.CSSProperties = { display: 'block', color: MUTED, fontSize: 13, marginBottom: 6, fontWeight: 600 }
  const h2: React.CSSProperties = { fontSize: 18, fontWeight: 800, margin: '0 0 16px' }
  const grid: React.CSSProperties = {
    display: 'grid', gap: 14, gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', marginBottom: 32,
  }
  const card: React.CSSProperties = {
    background: PANEL, border: `1px solid ${BORDER}`, borderRadius: 12, padding: 18, marginBottom: 16,
  }

  // ---------- מסך אישור ----------
  if (done) {
    return (
      <div dir="rtl" style={{ background: BG, minHeight: '100vh', color: TEXT, fontFamily: 'Heebo, Arial, sans-serif', padding: '48px 20px' }}>
        <div style={{ maxWidth: 560, margin: '0 auto', background: PANEL, border: `1px solid ${BORDER}`, borderRadius: 16, padding: 32, textAlign: 'center' }}>
          <div style={{ fontSize: 44, marginBottom: 8 }}>🚵🏔️</div>
          <h1 style={{ margin: '0 0 8px', fontSize: 26, fontWeight: 800 }}>ההרשמה נקלטה</h1>
          <p style={{ color: MUTED, margin: '0 0 24px', lineHeight: 1.7 }}>
            שלחנו למייל שנרשם את פרטי ההזמנה ואת פרטי החשבון להעברת המקדמה.<br />
            המקום נשמר לאחר קבלת המקדמה.
          </p>
          <div style={{ background: BG, border: `1px solid ${BORDER}`, borderRadius: 12, padding: 18, marginBottom: 22 }}>
            <div style={{ color: MUTED, fontSize: 13 }}>מקדמה לשמירת מקום</div>
            <div style={{ fontSize: 34, fontWeight: 800, color: PINK }}>{DEPOSIT.toLocaleString()} ₪</div>
            <div style={{ color: MUTED, fontSize: 13, marginTop: 10 }}>
              בנק הפועלים (12) · סניף 746 · חשבון 44447 · ע&quot;ש טבע בייק
            </div>
          </div>
          <p style={{ color: MUTED, fontSize: 13 }}>שאלות? בני 052-5708084 · טל 050-5358071</p>
        </div>
      </div>
    )
  }

  return (
    <div dir="rtl" style={{ background: BG, minHeight: '100vh', color: TEXT, fontFamily: 'Heebo, Arial, sans-serif' }}>

      <div style={{ maxWidth: 720, margin: '0 auto', padding: '32px 20px 140px' }}>

        {/* תמונת שער — מורזין 2027 (על התמונה עצמה כתובים תאריכי השבועיים) */}
        <img
          src="/morzine-youth-cover.jpg"
          alt="מורזין 2027 — חופשת רכיבה לנוער — טבע בייק"
          style={{ width: '100%', height: 'auto', display: 'block', borderRadius: 14, marginBottom: 26 }}
        />

        <h1 style={{ fontSize: 26, fontWeight: 800, margin: '0 0 10px' }}>
          חופשת רכיבה לנוער במורזין 2027 🚵🏔️
        </h1>
        <p style={{ fontSize: 14, margin: '0 0 14px' }}>
          <a href="/morzine-adults" style={{ color: PINK, textDecoration: 'underline' }}>מחפשים למבוגרים? לעמוד מורזין VIP</a>
        </p>

        <p style={{ color: TEXT, fontSize: 15, lineHeight: 1.8, margin: '0 0 8px' }}>
          יוצאים לחוויה של פעם בחיים במורזין 2027! רוכב/ת יקר/ה, אנו שמחים שהחלטת לצאת
          לחופשת אופניים בלתי נשכחת בירת האופניים של אירופה.
        </p>
        <p style={{ color: MUTED, fontSize: 13, lineHeight: 1.9, margin: '0 0 24px' }}>
          (התקציר מנוסח בלשון זכר מטעמי נוחות בלבד, אך פונה לכל המינים באופן שווה)
        </p>



        {/* פרטי החופשה */}
        <h2 style={h2}>📅 פרטי החופשה</h2>
        <div style={card}>
          <p style={{ margin: '0 0 8px' }}><b>יעד:</b> מורזין (Morzine), צרפת</p>
          <p style={{ margin: '0 0 8px' }}><b>יציאה:</b> שני 05.07.2027, ואפשר לבחור בין שבועיים ל-19 יום:</p>
          <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', margin: '0 0 12px' }}>
            {YOUTH_OPTION_LIST.map(o => (
              <div key={o.id} style={{ background: BG, border: `1px solid ${BORDER}`, borderRadius: 10, padding: '12px 16px' }}>
                <div style={{ fontWeight: 800, fontSize: 17 }}>{o.title}</div>
                <div dir="ltr" style={{ textAlign: 'right' }}>{o.dates}</div>
                <div style={{ color: MUTED, fontSize: 13 }}>{o.length}</div>
                <div style={{ fontWeight: 700, fontSize: 14 }}>{o.ridingDays} ימי רכיבה</div>
                <div style={{ color: PINK, fontWeight: 800, fontSize: 19, marginTop: 6 }}>{priceOf(o).toLocaleString()} ₪</div>
                {launchNote(o) && <div style={{ color: MUTED, fontSize: 13 }}>{launchNote(o)}</div>}
              </div>
            ))}
          </div>
          <p style={{ margin: '0 0 8px' }}><b>למי שבא ל-19 יום:</b> {LAST_DAYS_TEXT}</p>
          <p style={{ margin: 0 }}>
            <b>תכנית רכיבה:</b> {YOUTH_OPTION_LIST.map(o => `${o.ridingDays} ימי רכיבה ב${o.id === 'two_weeks' ? 'שבועיים' : '-19 יום'}`).join(', ')}.{' '}
            <span style={{ color: MUTED, fontSize: 13 }}>
              (שימו לב: ייתכנו שינויים בלו&quot;ז בהתאם לתנאי מזג האוויר בשטח)
            </span>
          </p>
        </div>

        {/* מה כלול */}
        <h2 style={h2}>🏠 מה החבילה כוללת?</h2>
        <div style={card}>
          <p style={{ margin: '0 0 8px' }}><b>הובלה והדרכה:</b> ליווי צמוד של צוות המועדון במסלולים בשבועיים הראשונים.</p>
          <p style={{ margin: '0 0 8px' }}><b>לינה:</b> מתחם מגורים מפנק ומותאם לרוכבים.</p>
          <p style={{ margin: '0 0 8px' }}><b>לוגיסטיקה:</b> הסעות הלוך ושוב משדה התעופה בז&apos;נבה למגורים במורזין.</p>
          <p style={{ margin: '0 0 8px' }}><b>כרטיסים:</b> &quot;בייק-פס&quot; (Bike Pass) חופשי לרכבלים לאורך כל ימי הרכיבה.</p>
          <p style={{ margin: 0 }}><b>כלכלה מלאה:</b> ארוחות מסודרות לאורך כל השהות.</p>
        </div>

        {/* טיסות ביטוח וציוד */}
        <h2 style={h2}>✈️ טיסות, ביטוח וציוד (דגשים חשובים)</h2>
        <div style={card}>
          <p style={{ margin: '0 0 8px', fontSize: 16 }}>
            <b style={{ color: PINK }}>⚠️ המחיר אינו כולל כרטיס טיסה.</b>
          </p>
          <p style={{ margin: '0 0 8px' }}>
            את כרטיס הטיסה ניתן להזמין דרך סוכנת הנסיעות שלנו ולהצטרף לטיסת הקבוצה (אל על, תל אביב ⇄ ז&apos;נבה).
            ההסעות משדה התעופה בז&apos;נבה למורזין ובחזרה כלולות בחבילה.
          </p>
          <div style={{ background: BG, border: `1px solid ${BORDER}`, borderRadius: 10, padding: '12px 16px', margin: '0 0 8px', fontSize: 14, lineHeight: 1.7 }}>
            <div><b style={{ color: PINK }}>✈️ הלוך — שני 05.07.2027</b></div>
            <div>אל על LY345 · תל אביב (נתב&quot;ג) ← ז&apos;נבה (טיסת בוקר)</div>
            <div style={{ marginTop: 8 }}><b style={{ color: PINK }}>✈️ חזור — {YOUTH_OPTIONS.two_weeks.flightBack} (שבועיים) או {YOUTH_OPTIONS.nineteen_days.flightBack} (19 יום)</b></div>
            <div>אל על LY346 · ז&apos;נבה ← תל אביב (נתב&quot;ג)</div>
            <div style={{ marginTop: 10 }}>
              <b>עלות משוערת:</b> כ-{flightEstimate.toLocaleString()} ₪ לנוסע, הלוך ושוב
              (כ-{FLIGHT_ESTIMATE.out.toLocaleString()} ₪ הלוך וכ-{FLIGHT_ESTIMATE.back.toLocaleString()} ₪ חזור).
            </div>
            <div style={{ color: MUTED, fontSize: 13 }}>
              הערכה בלבד, לפי בדיקה מ-{FLIGHT_ESTIMATE.checkedOn}, בלי תוספת למזוודות ולהטסת אופניים. המחיר הסופי נקבע ביום הזמנת הכרטיס.
            </div>
          </div>
          <p style={{ margin: '0 0 12px', color: MUTED, fontSize: 13 }}>
            שעות הטיסה הסופיות ייקבעו לפי לוח הקיץ של אל על ויימסרו לנרשמים.
          </p>
          <a
            href="https://wa.me/972509947666?text=%D7%94%D7%99%D7%99%20%D7%A2%D7%9C%D7%99%D7%AA%2C%20%D7%90%D7%A0%D7%99%20%D7%A8%D7%95%D7%A6%D7%94%20%D7%9C%D7%94%D7%96%D7%9E%D7%99%D7%9F%20%D7%9B%D7%A8%D7%98%D7%99%D7%A1%20%D7%98%D7%99%D7%A1%D7%94%20%D7%9C%D7%A7%D7%91%D7%95%D7%A6%D7%AA%20%D7%9E%D7%95%D7%A8%D7%96%D7%99%D7%9F%20%D7%A0%D7%95%D7%A2%D7%A8%20%D7%A9%D7%9C%20%D7%98%D7%91%D7%A2%20%D7%91%D7%99%D7%99%D7%A7"
            target="_blank" rel="noopener noreferrer"
            style={{
              display: 'flex', alignItems: 'center', gap: 14, textDecoration: 'none', color: TEXT,
              background: BG, border: `1px solid ${PINK}`, borderRadius: 12, padding: '12px 16px', margin: '0 0 12px',
            }}
          >
            <img src="/ilit-barak.jpg" alt="עלית ברק — סוכנת נסיעות"
              style={{ width: 60, height: 60, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
            <div style={{ lineHeight: 1.5 }}>
              <div style={{ fontWeight: 800 }}>עלית ברק — סוכנת הנסיעות שלנו</div>
              <div style={{ color: MUTED, fontSize: 13 }}>להזמנת כרטיס טיסה והצטרפות לטיסת הקבוצה</div>
              <div style={{ color: PINK, fontWeight: 700, fontSize: 14 }}>💬 <span dir="ltr">050-994-7666</span> · וואטסאפ</div>
            </div>
          </a>
          <p style={{ margin: '0 0 8px' }}>
            <b>ביטוח נסיעות:</b> מחיר החופשה אינו כולל ביטוח נסיעות. <b>יש להסדיר את הביטוח עד 90 יום לפני מועד היציאה.</b>
          </p>
          <p style={{ margin: 0 }}>
            <b>חשוב לציין:</b> המחיר אינו כולל השכרת אופניים או ציוד רכיבה אישי.
          </p>
        </div>

        {/* מה צריך להזמנת הבייק-פס */}
        <h2 style={h2}>🎫 מה צריך מכל רוכב בשביל הבייק-פס?</h2>
        <div style={card}>
          <p style={{ margin: '0 0 12px' }}>
            הבייק-פס הוא כרטיס אישי, ואנחנו מזמינים אותו מראש לכל רוכב. בשביל זה צריך להעלות בטופס ההרשמה שלמטה:
          </p>
          <p style={{ margin: '0 0 8px' }}>
            <b>שם באנגלית ותאריך לידה:</b> בדיוק כמו בדרכון. סוג הכרטיס (ילד עד גיל 15, נוער מגיל 16) נקבע לפי הגיל.
          </p>
          <p style={{ margin: '0 0 8px' }}>
            <b>צילום דרכון:</b> מפעילת הרכבלים מבקשת מסמך מזהה עם תאריך לידה.
          </p>
          <p style={{ margin: '0 0 12px' }}>
            <b>תמונת פנים עדכנית:</b> מישירה מבט למצלמה, בלי משקפי שמש ובלי כובע או קסדה. היא חובה בכל כרטיס של 8 ימים ומעלה.
          </p>
          <p style={{ margin: 0, color: MUTED, fontSize: 13, lineHeight: 1.7 }}>
            הקבצים נשמרים באחסון פרטי שפתוח רק להנהלת טבע בייק, ונמסרים למפעילת הרכבלים רק לצורך הנפקת הכרטיס.
            הדרישות הן לפי תנאי קיץ 2026 של אתר מורזין. אם הן ישתנו לקראת קיץ 2027, נעדכן את הנרשמים.
          </p>
        </div>

        {/* עלויות ותנאי תשלום */}
        <h2 style={h2}>💳 עלויות ותנאי תשלום</h2>
        <div style={card}>
          {earlyBirdSlotsLeft > 0 && (
            <div style={{
              background: 'rgba(236,72,153,0.12)', border: `1px solid ${PINK}`, borderRadius: 12,
              padding: '12px 16px', marginBottom: 14, fontSize: 14, fontWeight: 700, textAlign: 'center',
            }}>
              🔥 רק {EARLY_BIRD_SLOTS} הנרשמים הראשונים לשבועיים נהנים ממחיר השקה: {twoWeeks.price.toLocaleString()} ₪ במקום {twoWeeks.regularPrice?.toLocaleString()} ₪!
              <div style={{ fontSize: 15, fontWeight: 800, color: PINK, marginTop: 6 }}>
                נשארו עוד {earlyBirdSlotsLeft} מקומות בלבד — הירשמו עכשיו לפני שהמחיר עולה
              </div>
              <div style={{ fontSize: 13, fontWeight: 400, color: MUTED, marginTop: 4 }}>
                מקדמה {DEPOSIT.toLocaleString()} ₪ לשריון מקום — בהעברה בנקאית
              </div>
            </div>
          )}
          {YOUTH_OPTION_LIST.map(o => (
            <p key={o.id} style={{ margin: '0 0 8px' }}>
              <b>{o.title}</b> (<span dir="ltr">{o.dates}</span>): {priceOf(o).toLocaleString()} ש&quot;ח{launchNote(o) && ` (${launchNote(o)})`}, <b>לא כולל כרטיס טיסה</b>
            </p>
          ))}
          <p style={{ margin: '0 0 8px' }}>
            <b>דמי רישום והבטחת מקום:</b> {DEPOSIT.toLocaleString()} ש&quot;ח — מקדמה זו אינה ניתנת להחזר.
          </p>
          <p style={{ margin: '0 0 14px' }}><b>יתרת התשלום:</b> יש להסדיר עד 60 יום לפני מועד הטיסה.</p>
          <div style={{ background: BG, border: `1px solid ${BORDER}`, borderRadius: 10, padding: '12px 16px' }}>
            <b style={{ color: TEXT }}>פרטי חשבון להעברת המקדמה:</b><br />
            <span style={{ color: MUTED }}>בנק הפועלים (12) · סניף 746 · מספר חשבון 44447 · ע&quot;ש טבע בייק</span>
          </div>
        </div>

        {/* תקנון */}
        <button
          type="button"
          onClick={() => setShowTerms(v => !v)}
          style={{
            display: 'block', width: '100%', textAlign: 'right', background: PANEL,
            border: `1px solid ${BORDER}`, borderRadius: 12, padding: '14px 18px',
            color: TEXT, fontWeight: 700, fontSize: 15, cursor: 'pointer', marginBottom: 32,
          }}
        >
          {showTerms ? '▲' : '▼'} תנאים כלליים והסדרי ביטול — מומלץ לקרוא
        </button>
        {showTerms && (
          <div style={{ ...card, color: MUTED, fontSize: 13, lineHeight: 1.9, maxHeight: 340, overflowY: 'auto' }}>
            <p><b style={{ color: TEXT }}>דמי ביטול ושינוי</b><br />
              דמי ביטול יכנסו לתוקף עם קבלת הודעת ביטול בכתב מאת הלקוח למייל bennyfire@gmail.com.
              באחריות הלקוח לוודא שהודעת הביטול אכן הגיעה ליעדה ולקבל על כך אישור בכתב.</p>
            <ul style={{ margin: '0 0 12px', paddingRight: 18 }}>
              <li>מ-64 ועד 49 ימים לפני מועד היציאה — 50% מעלות החבילה לנוסע</li>
              <li>מ-48 ועד 29 ימים לפני מועד היציאה — 65% מעלות החבילה לנוסע</li>
              <li>מ-28 ועד 15 ימים לפני מועד היציאה — 75% מעלות החבילה לנוסע</li>
              <li>מ-14 ועד 8 ימים לפני מועד היציאה — 85% מעלות החבילה לנוסע</li>
              <li>מ-7 ימים לפני מועד היציאה ועד ליום היציאה — 100% מעלות החבילה לנוסע</li>
            </ul>
            <p>בנוסף לדמי הביטול הנקובים, ישלמו המבטלים את עלות השינויים בהזמנה שנוצרו בשל ביטולה
              (לדוגמה, הפער במחיר לאדם בין דירה המושכרת לארבעה או חמישה אנשים).</p>
            <p>שינוי שם ניתן לביצוע עד 7 ימים לפני מועד היציאה בעלות שתיגבה על ידי ספקי השירותים והמוצרים
              השונים, ככל שתיגבה, זאת בתנאי שהנוסע/ת המחליף/ה &quot;נכנס/ת לנעליו&quot; של הנוסע המבטל/ת
              על כל מרכיבי החופשה, בתוספת 100 ש&quot;ח דמי טיפול.</p>
            <p><b style={{ color: TEXT }}>בשל הנסיבות הביטחוניות בישראל</b> ואפשרות ביטול מיידית של מרכיבי
              חבילת הנופש על-ידי הספקים עמם טבע בייק מתקשרת, יחולו דמי הביטול הבאים:</p>
            <ul style={{ margin: '0 0 12px', paddingRight: 18 }}>
              <li>ממועד ההזמנה ועד 38 יום לפני מועד היציאה — 70% מעלות החבילה לנוסע</li>
              <li>מ-37 ועד 8 ימים לפני מועד היציאה — 85% מעלות החבילה לנוסע</li>
              <li>מ-7 ימים לפני מועד היציאה ועד ליום היציאה — 100% מעלות החבילה לנוסע</li>
            </ul>
            <p>ביטול של כל מרכיב בחבילה, כמו העברות, בייק-פס או כל חלק אחר, יחויב בדמי ביטול בנפרד:
              עד 60 יום לפני מועד החופשה — 25% ממחיר המרכיב שבוטל, 30–60 יום — 50%, פחות מ-30 יום —
              100%. מכל זיכוי מוסכם ללקוח יופחתו 50 ש&quot;ח דמי טיפול.</p>

            <p><b style={{ color: TEXT }}>השכרת אופניים ו/או ציוד רכיבה אחר</b><br />
              השכרת אופניים וציוד רכיבה אחר אינם חלק מהחבילה. ככל שיש בכך צורך, על הרוכב לשכור את
              האופניים/הציוד בעצמו, על חשבונו ועל אחריותו. תנאי ההשכרה הם כפי שיסוכמו בין הרוכב לחנות
              המשכירה, ולטבע בייק/בני להט אין כל אחריות או השפעה על כך.</p>

            <p><b style={{ color: TEXT }}>כללי</b></p>
            <ul style={{ margin: '0 0 12px', paddingRight: 18 }}>
              <li>איחור בהגעה או עזיבה מוקדמת של החופשה, לרבות במקרה פציעה, אינם מזכים בהחזר כספי כלשהו.</li>
              <li>אובדן ימי רכיבה בשל איחור בטיסות, פגעי מזג אוויר וכדומה לא יזכו בהחזר כספי כלשהו.</li>
              <li>במקרה שלא ניתן לארח את הלקוח מכל סיבה שהיא במקום האירוח שאושר, יוצע מקום אירוח חלופי ברמה זהה.</li>
              <li>באחריות הלקוח לוודא שהדרכון בתוקף לשישה חודשים לפחות ממועד היציאה, וכן שיש ברשותו כל אשרה/מסמך נדרש.</li>
              <li>קבלה/פינוי מקום הלינה: קבלת החדר החל מהשעה 15:00, הפינוי לא יאוחר מהשעה 10:00.</li>
              <li>ההעברות אינן פרטיות, וייתכנו עצירות במקומות הלינה של לקוחות אחרים בהעברה.</li>
              <li>הרוכב מתחייב לרכוב בהתאם לכללי הרכיבה הנהוגים באתר ולהישמע להנחיות המדריכים.</li>
              <li>הרוכב מתחייב לנהוג בהתאם לחוק במהלך הטיסות, הנסיעות והשהות בחו&quot;ל. על קטינים חל איסור צריכת אלכוהול.</li>
              <li>יש לנהוג בכבוד ובנימוס לרוכבים האחרים ולזולת, לכבד את הטבע והסביבה, ולא לפגוע באחר או ברכוש.</li>
              <li>חריגה מהכללים או התנהגות לא הולמת תביא להרחקת הרוכב מהפעילויות ולחזרתו לישראל על חשבונו, ללא זכות להחזר.</li>
            </ul>

            <p><b style={{ color: TEXT }}>אחריות</b><br />
              טבע בייק ו/או בני להט ו/או מי מטעמם אינם נושאים בכל אחריות לפגיעה בגוף, בנפש או ברכוש
              המשתתפים בחופשה. הרוכב או הוריו (במקרה של קטין) מצהירים כי הם מודעים לכך שרכיבה על
              אופניים כרוכה במאמץ פיזי גדול ובסיכון, עד כדי סיכון חיים, ונוטלים על עצמם את הסיכונים
              מרצון ובאופן בלעדי. במקרה חירום יחולו כל ההוצאות על הרוכבים. חובה להצטייד בביטוח
              המתאים לספורט אתגרי הכולל חילוץ אווירי, הטסה רפואית, אשפוז, ניתוחים וטיפול שוטף — רכישת
              הביטוח היא באחריות הרוכב או הוריו. מומלץ להצטייד גם בביטוח מטען.</p>

            <p><b style={{ color: TEXT }}>תנאי והסדרי תשלום</b><br />
              {DEPOSIT.toLocaleString()} ש&quot;ח עד 3 ימי עסקים מיום שליחת טופס ההרשמה. יתרת התשלום
              תועבר עד 60 יום לפני יום הטיסה. סיכום הזמנה וקבלה יישלחו בדואר אלקטרוני עם אישור ההזמנה.</p>
          </div>
        )}

        {/* טופס הרשמה */}
        <h2 id="register" style={{ ...h2, scrollMarginTop: 90 }}>הרשמה</h2>
        <fieldset style={{ border: 'none', padding: 0, margin: '0 0 18px' }}>
          <legend style={{ ...label, padding: 0 }}>לכמה זמן מצטרפים? *</legend>
          <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
            {YOUTH_OPTION_LIST.map(o => (
              <label key={o.id} style={{
                display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer', background: PANEL,
                border: `1px solid ${optionId === o.id ? PINK : BORDER}`, borderRadius: 10, padding: '12px 14px',
              }}>
                <input type="radio" name="trip_option" value={o.id} checked={optionId === o.id} onChange={() => setOptionId(o.id)}
                  style={{ width: 20, height: 20, marginTop: 2, accentColor: PINK, cursor: 'pointer', flexShrink: 0 }} />
                <span style={{ lineHeight: 1.6 }}>
                  <b>{o.title}</b> · {priceOf(o).toLocaleString()} ₪<br />
                  {launchNote(o) && <>{launchNote(o)}<br /></>}
                  <span dir="ltr" style={{ color: MUTED, fontSize: 13 }}>{o.dates}</span><br />
                  <span style={{ color: MUTED, fontSize: 13 }}>{o.ridingDays} ימי רכיבה</span>
                </span>
              </label>
            ))}
          </div>
          {optionId === 'nineteen_days' && (
            <p style={{ color: MUTED, fontSize: 13, lineHeight: 1.7, margin: '10px 0 0' }}>{LAST_DAYS_TEXT}</p>
          )}
        </fieldset>
        <div style={grid}>
          <div><label style={label}>שם מלא (שם פרטי ושם משפחה) *</label>
            <input style={input} value={form.rider_name_he} onChange={e => set('rider_name_he', e.target.value)} /></div>
          <div><label style={label}>שם מלא באנגלית (בדיוק כפי שמופיע בדרכון) *</label>
            <input style={{ ...input, direction: 'ltr' }} value={form.rider_name_en} onChange={e => set('rider_name_en', e.target.value)} /></div>
          <div><label style={label}>תאריך לידה *</label>
            <input style={input} type="date" value={form.birth_date} onChange={e => set('birth_date', e.target.value)} /></div>
          <div><label style={label}>מספר תעודת זהות *</label>
            <input style={input} value={form.id_number} onChange={e => set('id_number', e.target.value)} /></div>
          <div><label style={label}>נייד הרוכב/ת *</label>
            <input style={input} type="tel" value={form.rider_phone} onChange={e => set('rider_phone', e.target.value)} /></div>
          <div><label style={label}>נייד ההורה הרשום *</label>
            <input style={input} type="tel" value={form.parent_phone} onChange={e => set('parent_phone', e.target.value)} /></div>
          <div><label style={label}>מייל (אצל קטין — של ההורה הרשום) *</label>
            <input style={{ ...input, direction: 'ltr' }} type="email" value={form.email} onChange={e => set('email', e.target.value)} /></div>
          <div><label style={label}>כתובת מגורים *</label>
            <input style={input} value={form.address} onChange={e => set('address', e.target.value)} /></div>
          <div style={{ gridColumn: '1 / -1' }}>
            <label style={label}>צילום דרכון בתוקף *</label>
            <input
              type="file" accept="image/*,application/pdf"
              onChange={e => setPassportFile(e.target.files?.[0] ?? null)}
              style={{ ...input, padding: '9px 13px' }}
            />
          </div>
          <div style={{ gridColumn: '1 / -1' }}>
            <label style={label} htmlFor="face-photo">תמונת פנים לבייק-פס *</label>
            <input
              id="face-photo"
              type="file" accept="image/*"
              onChange={e => setFacePhoto(e.target.files?.[0] ?? null)}
              style={{ ...input, padding: '9px 13px' }}
            />
            <div style={{ color: MUTED, fontSize: 13, marginTop: 6 }}>
              תמונה עדכנית של הרוכב/ת, מלפנים, בלי משקפי שמש ובלי כובע.
            </div>
          </div>
        </div>

        {/* הצהרות */}
        <h2 style={{ ...h2, marginBottom: 12 }}>הצהרות — חובה לאישור</h2>
        <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer', marginBottom: 14, fontSize: 14, lineHeight: 1.7 }}>
          <input type="checkbox" checked={termsAccepted} onChange={e => setTermsAccepted(e.target.checked)}
            style={{ width: 20, height: 20, marginTop: 1, accentColor: PINK, cursor: 'pointer', flexShrink: 0 }} />
          <span>אני מסכים/ה לתנאים הכלליים המפורטים לעיל</span>
        </label>
        <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer', marginBottom: 14, fontSize: 14, lineHeight: 1.7 }}>
          <input type="checkbox" checked={healthDeclared} onChange={e => setHealthDeclared(e.target.checked)}
            style={{ width: 20, height: 20, marginTop: 1, accentColor: PINK, cursor: 'pointer', flexShrink: 0 }} />
          <span>אני מצהיר/ה כי אין לי / לילדי הקטין שום מגבלה רפואית שעלולה למנוע ממני/ממנו לבצע את הפעילויות הכרוכות בחופשה</span>
        </label>
        <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer', marginBottom: 28, fontSize: 14, lineHeight: 1.7 }}>
          <input type="checkbox" checked={insuranceCommitted} onChange={e => setInsuranceCommitted(e.target.checked)}
            style={{ width: 20, height: 20, marginTop: 1, accentColor: PINK, cursor: 'pointer', flexShrink: 0 }} />
          <span>
            אני מתחייב/ת כי לפני יציאתי/יציאת ילדי הקטין מהבית לחופשה, ארכוש עבורו ביטוח נסיעות ארוך
            טווח מלא ומקיף, הכולל הרחבה לספורט אתגרי, לרבות איתור וחילוץ אוויר, הטסה רפואית, אשפוז,
            ניתוחים ותיפולים ותרופות שוטפים.
          </span>
        </label>

        {error && (
          <div style={{ background: '#3a1a1a', border: '1px solid #7f2d2d', color: '#fca5a5', borderRadius: 10, padding: '12px 16px', marginBottom: 18, fontSize: 14 }}>
            {error}
          </div>
        )}
      </div>

      {/* סרגל תחתון דביק */}
      <div style={{
        position: 'fixed', bottom: 0, right: 0, left: 0, background: PANEL,
        borderTop: `1px solid ${BORDER}`, padding: '14px 20px',
        display: 'flex', alignItems: 'center', gap: 16, justifyContent: 'center', flexWrap: 'wrap',
      }}>
        <div style={{ minWidth: 150 }}>
          <div style={{ color: MUTED, fontSize: 12 }}>{chosen ? chosen.title : 'מורזין 2027'} · לא כולל כרטיס טיסה</div>
          <div style={{ fontSize: 24, fontWeight: 800, color: PINK }}>
            {chosen ? '' : 'החל מ-'}{priceOf(chosen ?? twoWeeks).toLocaleString()} ₪
          </div>
        </div>
        <button
          onClick={submit}
          disabled={sending}
          style={{
            background: sending ? BORDER : PINK, color: sending ? MUTED : '#1a0410', border: 'none',
            borderRadius: 10, padding: '14px 40px', fontSize: 16, fontWeight: 800,
            fontFamily: 'Heebo, Arial, sans-serif', cursor: sending ? 'default' : 'pointer',
          }}
        >
          {sending ? 'שולח...' : 'שליחת הרשמה'}
        </button>
      </div>
    </div>
  )
}
