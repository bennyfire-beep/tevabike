'use client'
import { useState } from 'react'
import { AGE_BANDS, type Rider, ageGroupOf, isEmail, personNameError, revealsFullName, toBirthDate, usernameError } from '@/lib/tricks/model'
import { type Style, login, signup } from '@/lib/tricks/store'
import { Hills, RiderG, TrickIcon } from './Art'

const COLORS = ['#D4288A', '#1f8a5b', '#e08a00', '#2f6fd6', '#7a45c9']
const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר']
const DAYS = Array.from({ length: 31 }, (_, i) => String(i + 1))
const RANGE = { min: AGE_BANDS[0].min, max: AGE_BANDS[AGE_BANDS.length - 1].max }
/** כמה שנים מעבר לטווח, כדי שמי שלא מתאים יקבל הסבר ולא יבחר שנה לא נכונה. */
const birthYears = (now = new Date()) => Array.from({ length: RANGE.max - RANGE.min + 9 }, (_, i) => String(now.getFullYear() - RANGE.min + 4 - i))

export default function Welcome({ riders, style }: { riders: Rider[]; style: Style }) {
  const [mode, setMode] = useState<'start' | 'signup' | 'login'>('start')
  if (mode === 'signup') return <Signup riders={riders} back={() => setMode('start')} />
  if (mode === 'login') return <Login riders={riders} back={() => setMode('start')} />
  return (
    <section className="tg-start">
      <div className="tg-start-art">
        {style === 'trail'
          ? <Hills height={420} bottom><path d="M0 372Q200 350 390 372V420H0z" fill="#c79a63" /><g transform="translate(96 214) scale(1.2)"><RiderG pose="bunnyhop" ink="#f5f2ee" accent="#ff5bb0" /></g></Hills>
          : <><TrickIcon trick="bunnyhop" size={270} ink="#0C1814" /><i /></>}
      </div>
      <h1>טריק אמיתי נותן לך חיים במשחק</h1>
      <p>מצלמים טריק על האופניים, מדריך מאשר, ואז רוכבים במשחק ועולים בטבלה.</p>
      <div className="tg-stack">
        <button className="tg-btn" onClick={() => setMode('signup')}>רוכב חדש</button>
        {riders.length > 0 && <button className="tg-btn ghost" onClick={() => setMode('login')}>כבר יש לי שם משתמש</button>}
      </div>
    </section>
  )
}

function Signup({ riders, back }: { riders: Rider[]; back: () => void }) {
  const [step, setStep] = useState(1)
  const [name, setName] = useState('')
  const [first, setFirst] = useState('')
  const [last, setLast] = useState('')
  const [born, setBorn] = useState({ day: '', month: '', year: '' })
  const [color, setColor] = useState(COLORS[0])
  const [code, setCode] = useState('')
  const [parent, setParent] = useState('')
  const [email, setEmail] = useState('')
  const [ok, setOk] = useState({ adult: false, film: false, gear: false, voice: false })
  const [err, setErr] = useState('')

  const birthDate = toBirthDate(born.year, born.month, born.day)
  const group = birthDate && ageGroupOf(birthDate)
  const bornError = () => {
    if (!born.day || !born.month || !born.year) return 'צריך לבחור יום, חודש ושנת לידה.'
    if (!birthDate) return 'אין תאריך כזה. בדקו את היום והחודש.'
    return group ? null : `המשחק מיועד לשנתונים של גיל ${RANGE.min} עד ${RANGE.max}.`
  }

  const next = (e: React.FormEvent) => {
    e.preventDefault()
    const bad = usernameError(name, riders.map(r => r.username))
      ?? personNameError(first, 'שם פרטי') ?? personNameError(last, 'שם משפחה')
      ?? (revealsFullName(name, first, last) ? 'שם המשתמש גלוי לכולם. בחרו שם שלא מגלה את השם המלא.' : null)
      ?? bornError() ?? (/^\d{4}$/.test(code) ? null : 'הקוד צריך להיות 4 ספרות.')
    setErr(bad ?? ''); if (!bad) { setStep(2); window.scrollTo(0, 0) }
  }
  const finish = async (e: React.FormEvent) => {
    e.preventDefault()
    const bad = personNameError(parent, 'את שם ההורה') ?? (isEmail(email) ? null : 'כתובת המייל של ההורה לא נראית תקינה.')
    if (bad || !birthDate) return setErr(bad ?? 'חסר תאריך לידה.')
    if (!ok.adult || !ok.film || !ok.gear) return setErr('צריך לאשר את שלושת הסעיפים הראשונים כדי להתחיל.')
    await signup({ username: name, firstName: first, lastName: last, birthDate, color, code, parentName: parent, parentEmail: email, voiceOk: ok.voice })
  }

  if (step === 1) return (
    <form className="tg-form" onChange={() => setErr('')} onSubmit={next}>
      <button type="button" className="tg-back" onClick={back}>חזרה</button>
      <h1>מי רוכב?</h1>
      <label htmlFor="tg-name">שם משתמש</label>
      <input id="tg-name" value={name} onChange={e => setName(e.target.value)} maxLength={14} autoComplete="off" placeholder="לדוגמה: שועל_השביל" aria-describedby="tg-name-h" />
      <small id="tg-name-h">את השם הזה כולם רואים בטבלה. לא כותבים שם מלא.</small>
      <div className="tg-row two">
        <div><label htmlFor="tg-first">שם פרטי</label><input id="tg-first" value={first} onChange={e => setFirst(e.target.value)} maxLength={30} autoComplete="off" /></div>
        <div><label htmlFor="tg-last">שם משפחה</label><input id="tg-last" value={last} onChange={e => setLast(e.target.value)} maxLength={30} autoComplete="off" /></div>
      </div>
      <fieldset aria-describedby="tg-born-h"><legend>תאריך לידה</legend><div className="tg-row three">
        <select aria-label="יום" value={born.day} onChange={e => setBorn({ ...born, day: e.target.value })}><option value="">יום</option>{DAYS.map(d => <option key={d}>{d}</option>)}</select>
        <select aria-label="חודש" value={born.month} onChange={e => setBorn({ ...born, month: e.target.value })}><option value="">חודש</option>{MONTHS.map((m, i) => <option key={m} value={String(i + 1)}>{m}</option>)}</select>
        <select aria-label="שנה" value={born.year} onChange={e => setBorn({ ...born, year: e.target.value })}><option value="">שנה</option>{birthYears().map(y => <option key={y}>{y}</option>)}</select>
      </div></fieldset>
      <small id="tg-born-h" aria-live="polite">{group ? <>קבוצת הגיל שלך: <b>{group}</b>. היא מתעדכנת לבד ב-1 בינואר.</> : 'השם המלא ותאריך הלידה לא מוצגים לרוכבים אחרים.'}</small>
      <fieldset><legend>צבע האופניים</legend><div className="tg-colors">{COLORS.map((c, i) => <button type="button" key={c} aria-label={`צבע ${i + 1}`} aria-pressed={color === c} style={{ background: c }} onClick={() => setColor(c)} />)}<TrickIcon trick="ride" size={84} accent={color} /></div></fieldset>
      <label htmlFor="tg-code">קוד כניסה, 4 ספרות</label>
      <input id="tg-code" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))} inputMode="numeric" type="password" autoComplete="off" />
      {err && <p className="tg-err" role="alert">{err}</p>}
      <button className="tg-btn">המשך להורה</button>
    </form>
  )
  const check = (k: keyof typeof ok, text: string) => (
    <label className="tg-check"><input type="checkbox" checked={ok[k]} onChange={e => setOk({ ...ok, [k]: e.target.checked })} /><span>{text}</span></label>
  )
  return (
    <form className="tg-form" onChange={() => setErr('')} onSubmit={finish}>
      <button type="button" className="tg-back" onClick={() => { setErr(''); setStep(1); window.scrollTo(0, 0) }}>חזרה</button>
      <h1>עכשיו תור ההורה</h1>
      <p>תנו את הטלפון להורה. בלי האישור הזה לא מתחילים.</p>
      <label htmlFor="tg-parent">שם ההורה</label>
      <input id="tg-parent" value={parent} onChange={e => setParent(e.target.value)} maxLength={40} autoComplete="off" />
      <label htmlFor="tg-email">מייל של ההורה</label>
      <input id="tg-email" className="ltr" value={email} onChange={e => setEmail(e.target.value)} type="text" inputMode="email" autoCapitalize="none" spellCheck={false} maxLength={120} autoComplete="off" aria-describedby="tg-email-h" />
      <small id="tg-email-h">של ההורה, לא של הילד. בפיילוט הוא נשמר רק במכשיר הזה, ולא נשלח אליו כלום.</small>
      {check('adult', 'אני ההורה או האפוטרופוס, ואני מאשר/ת להשתתף בפיילוט.')}
      {check('film', 'אפשר לצלם טריקים בתוך המשחק. הסרטון מיועד למדריך בלבד, ונמחק אחרי ההחלטה שלו.')}
      {check('gear', 'הרכיבה תהיה עם קסדה, במקום בטוח, ועם מבוגר בקרבת מקום.')}
      {check('voice', 'לא חובה: אפשר לדבר עם הבוט בקול. הדפדפן ממיר את הדיבור לטקסט, ולפעמים דרך השרתים של Google או Apple.')}
      {err && <p className="tg-err" role="alert">{err}</p>}
      <button className="tg-btn">אישור והתחלה</button>
    </form>
  )
}

function Login({ riders, back }: { riders: Rider[]; back: () => void }) {
  const [id, setId] = useState(riders[0].id)
  const [code, setCode] = useState('')
  const [bad, setBad] = useState(false)
  return (
    <form className="tg-form" onSubmit={async e => { e.preventDefault(); if (!(await login(id, code))) { setBad(true); setCode('') } }}>
      <button type="button" className="tg-back" onClick={back}>חזרה</button>
      <h1>מי חזר לרכוב?</h1>
      <div className="tg-who">{riders.map(r => (
        <button type="button" key={r.id} aria-pressed={id === r.id} onClick={() => setId(r.id)}><TrickIcon trick="ride" size={56} accent={r.color} /><b>{r.username}</b></button>
      ))}</div>
      <label htmlFor="tg-lcode">קוד כניסה</label>
      <input id="tg-lcode" value={code} onChange={e => { setBad(false); setCode(e.target.value.replace(/\D/g, '').slice(0, 4)) }} inputMode="numeric" type="password" autoComplete="off" />
      {bad && <p className="tg-err" role="alert">הקוד לא נכון. נסו שוב.</p>}
      <button className="tg-btn">כניסה</button>
    </form>
  )
}
