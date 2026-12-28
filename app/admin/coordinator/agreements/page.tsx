'use client'
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useCoordinator } from '@/lib/coordinator-context'
import { isSalaryAdmin } from '@/lib/salary-access'
import SignaturePad from '@/components/SignaturePad'
import { lessonPayConfigOf } from '@/lib/lesson-pay'
import { GEFEN_HOURLY_RATE } from '@/lib/attendance'
import { GEFEN_PEOPLE } from '@/lib/gefen-access'
import { agreementText, dateRange, formatDate, paySummary, tierAmount, tierLines, type AgreementTerms, type PriceTier } from '@/lib/employment-agreement'

// ─────────────────────────────────────────────────────────────────────────────
// Employment agreements: one per employee, plus a signed price per activity.
//
// Each employee's card shows what the payroll pays today next to what their
// signed agreement says, and flags any difference. Rates themselves are still
// set on /admin/instructors: signing never changes what the payroll pays.
// ─────────────────────────────────────────────────────────────────────────────

type Role = { id: string; name: string; role: string; branch: string | null; active: boolean | null }
type Pay = {
  admin_role_id: string; hourly_rate: number | null; monthly_base: number | null; rate_per_lesson: number | null
  travel_type: string | null; travel_rate: number | null; lesson_pay_model: string | null
  attendance_rate_low: number | null; attendance_rate_mid: number | null; attendance_rate_high: number | null
  attendance_threshold: number | null; attendance_threshold_2: number | null
}
type Agreement = {
  id: string; admin_role_id: string; version: number
  status: 'draft' | 'sent' | 'changes_requested' | 'signed' | 'cancelled'
  terms: AgreementTerms; employee_note: string | null; signed_at: string | null
}
type Offer = {
  id: string; admin_role_id: string; title: string; details: string; start_date: string; end_date: string
  amount: number | null; price_tiers: PriceTier[] | null; rider_count: number | null; status: 'sent' | 'signed' | 'declined' | 'cancelled'; employee_note: string | null; signed_at: string | null
}
type Data = { canSign: boolean; roles: Role[]; pay: Pay[]; agreements: Agreement[]; offers: Offer[]; overlaps: Record<string, string[]> }
type Doc = { text: string; hash: string | null; ip: string | null; employer: Signer; employee: Signer }
type Signer = { name: string | null; at: string | null; url: string | null }
type Person = { name: string; roleId: string; roles: Role[]; system: AgreementTerms | null }

const FONT = 'Heebo, Arial, sans-serif'
const input: React.CSSProperties = {
  background: '#0d0f0e', border: '1px solid #252b27', borderRadius: 8, color: '#e8efe9',
  fontFamily: FONT, fontSize: 16, padding: '10px 12px', width: '100%', boxSizing: 'border-box', marginTop: 5,
}
const lbl: React.CSSProperties = { display: 'block', color: '#9db0a0', fontSize: 13, fontWeight: 700 }
const card: React.CSSProperties = { background: '#141716', border: '1px solid #252b27', borderRadius: 12, padding: 18, marginBottom: 12 }
const btn: React.CSSProperties = {
  background: '#1a2114', color: '#b5e853', border: '1px solid #2f4020', borderRadius: 8, padding: '10px 16px',
  fontSize: 14, fontWeight: 700, fontFamily: FONT, cursor: 'pointer',
}
const quiet: React.CSSProperties = { ...btn, background: 'transparent', color: '#9db0a0', borderColor: '#252b27' }
const paper: React.CSSProperties = {
  background: '#f7f7f4', color: '#1b1f1c', borderRadius: 10, padding: 18, fontSize: 14, lineHeight: 1.75,
  whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', margin: '14px 0',
}
const grid: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, marginBottom: 14 }

const AG_STATUS = {
  draft: { text: 'טיוטה', color: '#fbbf24' }, sent: { text: 'מחכה לחתימת העובד', color: '#81d4fa' },
  changes_requested: { text: 'העובד שלח הערות', color: '#ff8f6b' }, signed: { text: 'חתום', color: '#b5e853' },
  cancelled: { text: 'בוטל', color: '#7a8f7d' },
}
const OFFER_STATUS = {
  sent: { text: 'מחכה לחתימה', color: '#81d4fa' }, signed: { text: 'חתום', color: '#b5e853' },
  declined: { text: 'לא אושר', color: '#ff8f6b' }, cancelled: { text: 'בוטל', color: '#7a8f7d' },
}

async function api(method: 'GET' | 'POST', query = '', body?: unknown) {
  const { data: { session } } = await supabase.auth.getSession()
  try {
    const res = await fetch('/api/admin/agreements' + query, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token ?? ''}` },
      body: body ? JSON.stringify(body) : undefined,
    })
    return await res.json()
  } catch {
    return { ok: false, error: 'אין חיבור לשרת. נסו שוב.' }
  }
}

const num = (v: number | null | undefined) => (v == null ? null : Number(v))

/** What the payroll pays this person today, in the shape of an agreement. */
function systemTerms(name: string, roles: Role[], pays: Pay[]): AgreementTerms | null {
  const main = roles.find((r) => r.role === 'instructor') ?? roles[0]
  const own = pays.filter((p) => roles.some((r) => r.id === p.admin_role_id))
  if (!own.length) return null
  const p = own.find((x) => x.admin_role_id === main.id)
  const teaches = main.role === 'instructor' && !!p
  const cfg = lessonPayConfigOf(p)
  const banded = teaches && cfg.model === 'by_attendance'
  return {
    employee_name: name,
    role_title: roles.some((r) => r.role === 'coordinator') ? (teaches ? 'רכז ומדריך אופניים' : 'רכז') : 'מדריך אופניים',
    branches: `סניפי טבע בייק${main.branch ? `: ${main.branch}` : ''}`,
    start_date: '',
    training_model: !teaches ? 'none' : cfg.model,
    training_rate: teaches && !banded ? cfg.flat : null,
    rate_low: banded ? cfg.low : null, rate_mid: banded ? cfg.mid : null, rate_high: banded ? cfg.high : null,
    threshold: banded ? cfg.threshold : null, threshold_2: banded ? cfg.threshold2 : null,
    gefen_rate: GEFEN_PEOPLE.some((g) => g.paid && g.name === name) ? GEFEN_HOURLY_RATE : null,
    hourly_rate: teaches ? num(p?.hourly_rate) : null,
    monthly_base: own.reduce((s, x) => s + Number(x.monthly_base ?? 0), 0) || null,
    travel: p?.travel_type === 'per_km' ? `${Number(p.travel_rate ?? 0)} ₪ לק"מ` : '',
    future_training_rate: null,
    personal_terms: '',
  }
}

const EMPTY_TERMS = (name: string): AgreementTerms => ({
  employee_name: name, role_title: 'מדריך אופניים', branches: 'סניפי טבע בייק', start_date: '', training_model: 'flat',
  training_rate: null, rate_low: null, rate_mid: null, rate_high: null, threshold: null, threshold_2: null,
  gefen_rate: null, hourly_rate: null, monthly_base: null, travel: '', future_training_rate: null, personal_terms: '',
})

/** Pay lines that differ between the signed agreement and the payroll. */
function differences(signed: AgreementTerms, system: AgreementTerms | null): string[] {
  if (!system) return ['אין לעובד שכר מוגדר במערכת']
  const rows: [string, unknown, unknown][] = [
    ['בסיס חודשי', signed.monthly_base, system.monthly_base],
    ['שיטת השכר לאימון', signed.training_model, system.training_model],
    ['אימון', signed.training_rate, system.training_rate],
    ['מדרגה נמוכה', signed.rate_low, system.rate_low], ['מדרגה אמצעית', signed.rate_mid, system.rate_mid],
    ['מדרגה גבוהה', signed.rate_high, system.rate_high],
    ['גבול ראשון', signed.threshold, system.threshold], ['גבול שני', signed.threshold_2, system.threshold_2],
    ['גפן', signed.gefen_rate, system.gefen_rate], ['שעה', signed.hourly_rate, system.hourly_rate],
  ]
  const MODEL: Record<string, string> = { flat: 'קבוע', by_attendance: 'לפי נוכחות', none: 'ללא אימונים' }
  const show = (v: unknown) => (v == null ? 'לא מוגדר' : MODEL[String(v)] ?? String(v))
  const out = rows.filter(([, a, b]) => (a || null) !== (b || null)).map(([k, a, b]) => `${k}: בהסכם ${show(a)}, במערכת ${show(b)}`)
  if (!!signed.travel !== !!system.travel) out.push(`נסיעות: בהסכם ${signed.travel || 'אין'}, במערכת ${system.travel || 'אין'}`)
  return out
}

function PayList({ title, lines }: { title: string; lines: string[] }) {
  return (
    <div>
      <div style={lbl}>{title}</div>
      {lines.length
        ? <ul style={{ margin: '6px 0 0', paddingInlineStart: 18, fontSize: 14, lineHeight: 1.7 }}>{lines.map((l) => <li key={l}>{l}</li>)}</ul>
        : <p style={{ margin: '6px 0 0', color: '#7a8f7d', fontSize: 14 }}>אין</p>}
    </div>
  )
}

function Editor({ person, initial, onSaved, onClose }: {
  person: Person; initial: AgreementTerms; onSaved: (msg: string) => void; onClose: () => void
}) {
  const [t, setT] = useState(initial)
  const [preview, setPreview] = useState(false)
  const [signature, setSignature] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const text = (k: 'employee_name' | 'role_title' | 'branches' | 'travel', title: string) => (
    <label style={lbl}>{title}<input style={input} value={t[k]} onChange={(e) => setT({ ...t, [k]: e.target.value })} /></label>
  )
  const amount = (k: keyof AgreementTerms, title: string) => (
    <label style={lbl}>{title}
      <input style={input} type="number" inputMode="decimal" min={0} dir="ltr" value={(t[k] as number | null) ?? ''}
        onChange={(e) => setT({ ...t, [k]: e.target.value === '' ? null : Number(e.target.value) })} />
    </label>
  )

  async function save(action: 'save_agreement' | 'send_agreement') {
    setBusy(true); setError('')
    const d = await api('POST', '', { action, admin_role_id: person.roleId, terms: t, signature })
    setBusy(false)
    if (d.ok) onSaved(action === 'send_agreement' ? `ההסכם מחכה ל${person.name} באפליקציה.` : 'הטיוטה נשמרה.')
    else setError(d.error)
  }

  return (
    <div style={{ borderTop: '1px solid #252b27', marginTop: 16, paddingTop: 16 }}>
      <div style={grid}>
        {text('employee_name', 'שם מלא')}{text('role_title', 'תפקיד')}{text('branches', 'מקומות עבודה')}
        <label style={lbl}>תחילת עבודה<input style={input} type="date" value={t.start_date} onChange={(e) => setT({ ...t, start_date: e.target.value })} /></label>
      </div>
      <div style={grid}>
        <label style={lbl}>שכר לאימון
          <select style={input} value={t.training_model} onChange={(e) => setT({ ...t, training_model: e.target.value as AgreementTerms['training_model'] })}>
            <option value="flat">סכום קבוע</option><option value="by_attendance">לפי נוכחות</option><option value="none">לא מדריך אימונים</option>
          </select>
        </label>
        {t.training_model === 'flat' && amount('training_rate', '₪ לאימון')}
        {t.training_model === 'by_attendance' && <>
          {amount('rate_low', '₪ מדרגה נמוכה')}{amount('threshold', 'מכמה נוכחים עולים')}
          {amount('rate_mid', '₪ מדרגה אמצעית')}{amount('threshold_2', 'מכמה נוכחים עולים שוב')}{amount('rate_high', '₪ מדרגה גבוהה')}
        </>}
        {t.training_model !== 'none' && amount('future_training_rate', '₪ לאימון בעתיד, באישורך')}
      </div>
      <div style={grid}>
        {amount('gefen_rate', '₪ בית ספר, ל־45 דק׳ (קבוע)')}{amount('hourly_rate', '₪ לשעת עבודה')}{amount('monthly_base', '₪ בסיס חודשי')}{text('travel', 'נסיעות')}
      </div>
      <label style={{ ...lbl, marginBottom: 14 }}>תנאים אישיים (שורה לכל תנאי)
        <textarea style={{ ...input, minHeight: 90 }} value={t.personal_terms} maxLength={6000} onChange={(e) => setT({ ...t, personal_terms: e.target.value })} />
      </label>

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button style={btn} onClick={() => setPreview(!preview)}>{preview ? 'סגירת הנוסח' : 'קריאת הנוסח המלא וחתימה'}</button>
        <button style={quiet} disabled={busy} onClick={() => save('save_agreement')}>שמירת טיוטה</button>
        <button style={quiet} onClick={onClose}>סגירה</button>
      </div>
      {preview && (
        <>
          <div style={paper}>{agreementText({ ...t, start_date: t.start_date || '____-__-__' })}</div>
          <p style={{ ...lbl, marginBottom: 8 }}>החתימה שלך בשם טבע בייק</p>
          <div style={{ maxWidth: 460 }}><SignaturePad onChange={setSignature} color="#111111" /></div>
          <button style={{ ...btn, background: '#b5e853', color: '#0d0f0e', marginTop: 12 }} disabled={busy || !signature} onClick={() => save('send_agreement')}>
            {busy ? 'שולח...' : `חתימה ושליחה ל${person.name}`}
          </button>
        </>
      )}
      {error && <p role="alert" style={{ color: '#ff8f6b', fontWeight: 700, fontSize: 14 }}>{error}</p>}
    </div>
  )
}

function OfferForm({ people, onSaved }: { people: Person[]; onSaved: (msg: string) => void }) {
  const [f, setF] = useState({ title: '', details: '', start_date: '', end_date: '' })
  const [amounts, setAmounts] = useState<Record<string, string>>({})
  const [tiers, setTiers] = useState<{ riders: string; amount: string }[] | null>(null)
  const [signature, setSignature] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const chosen = Object.entries(amounts).map(([id, amount]) => ({ id, amount }))

  async function send() {
    setBusy(true); setError('')
    const d = await api('POST', '', { action: 'send_offers', ...f, people: chosen, price_tiers: tiers, signature })
    setBusy(false)
    if (d.ok) onSaved('נשלח. החלון ייפתח לעובדים בכניסה הבאה לאפליקציה.')
    else setError(d.error)
  }

  return (
    <div style={card}>
      <div style={grid}>
        <label style={lbl}>שם הפעילות<input style={input} value={f.title} maxLength={120} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
        <label style={lbl}>מתאריך<input style={input} type="date" value={f.start_date} onChange={(e) => setF({ ...f, start_date: e.target.value })} /></label>
        <label style={lbl}>עד תאריך<input style={input} type="date" value={f.end_date} min={f.start_date} onChange={(e) => setF({ ...f, end_date: e.target.value })} /></label>
      </div>
      <button style={{ ...quiet, marginBottom: 14 }} onClick={() => {
        setF({
          title: 'Sleep & Ride', start_date: '2027-01-21', end_date: '2027-01-22',
          details: 'הובלת המחנה: בניית התוכנית והלו״ז, תוכן מקצועי, ציוד, הכנת אוכל משותפת, לינה במועדון, בטיחות ותפעול.',
        })
        setTiers(['15', '16', '17', '18'].map((riders) => ({ riders, amount: '' })))
      }}>
        מילוי לפי Sleep & Ride, 21–22.1
      </button>
      <label style={{ ...lbl, marginBottom: 14 }}>מה כולל התפקיד (לא חובה)
        <textarea style={{ ...input, minHeight: 70 }} value={f.details} maxLength={1000} onChange={(e) => setF({ ...f, details: e.target.value })} />
      </label>
      <label style={{ ...lbl, marginBottom: 14 }}>איך נקבע המחיר
        <select style={input} value={tiers ? 'tiers' : 'fixed'} onChange={(e) => setTiers(e.target.value === 'tiers' ? [{ riders: '', amount: '' }] : null)}>
          <option value="fixed">סכום קבוע לכל עובד</option><option value="tiers">לפי מספר הילדים שהשתתפו</option>
        </select>
      </label>
      {tiers && (
        <div style={{ marginBottom: 14 }}>
          {tiers.map((t, i) => (
            <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 8 }}>
              <input aria-label={`מספר ילדים, שורה ${i + 1}`} placeholder="ילדים" style={{ ...input, marginTop: 0 }} type="number" min={1} value={t.riders}
                onChange={(e) => setTiers(tiers.map((x, j) => (j === i ? { ...x, riders: e.target.value } : x)))} />
              <input aria-label={`סכום, שורה ${i + 1}`} placeholder="₪ ברוטו" style={{ ...input, marginTop: 0 }} type="number" min={1} value={t.amount}
                onChange={(e) => setTiers(tiers.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} />
              <button aria-label={`הסרת שורה ${i + 1}`} style={quiet} disabled={tiers.length === 1} onClick={() => setTiers(tiers.filter((_, j) => j !== i))}>✕</button>
            </div>
          ))}
          <button style={quiet} onClick={() => setTiers([...tiers, { riders: '', amount: '' }])}>הוספת שורה</button>
          <p style={{ ...lbl, fontWeight: 400, marginTop: 8 }}>השורה האחרונה היא המקסימום. כל עובד שתבחרו יקבל את אותה טבלה.</p>
        </div>
      )}
      <p style={{ ...lbl, marginBottom: 6 }}>{tiers ? 'מי עובד' : 'מי עובד, וכמה כל אחד מקבל (₪ ברוטו לכל הפעילות)'}</p>
      {people.map((p) => (
        <div key={p.roleId} style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 48 }}>
          <label style={{ flex: 1, display: 'flex', gap: 10, alignItems: 'center', fontSize: 15 }}>
            <input type="checkbox" style={{ width: 20, height: 20 }} checked={p.roleId in amounts}
              onChange={(e) => { const next = { ...amounts }; if (e.target.checked) next[p.roleId] = ''; else delete next[p.roleId]; setAmounts(next) }} />
            {p.name}
          </label>
          {!tiers && p.roleId in amounts && (
            <input aria-label={`סכום עבור ${p.name}`} style={{ ...input, width: 120, marginTop: 0 }} type="number" inputMode="decimal" min={1} dir="ltr"
              value={amounts[p.roleId]} onChange={(e) => setAmounts({ ...amounts, [p.roleId]: e.target.value })} />
          )}
        </div>
      ))}
      <p style={{ ...lbl, margin: '14px 0 8px' }}>החתימה שלך בשם טבע בייק</p>
      <div style={{ maxWidth: 460 }}><SignaturePad onChange={setSignature} color="#111111" /></div>
      {error && <p role="alert" style={{ color: '#ff8f6b', fontWeight: 700, fontSize: 14 }}>{error}</p>}
      <button style={{ ...btn, background: '#b5e853', color: '#0d0f0e', marginTop: 12 }} disabled={busy || !signature || !chosen.length} onClick={send}>
        {busy ? 'שולח...' : 'חתימה ושליחה לעובדים'}
      </button>
    </div>
  )
}

/** A price by number of riders: shows the table, and records how many took part. */
function RiderCount({ o, canSign, onSaved }: { o: Offer & { price_tiers: PriceTier[] }; canSign: boolean; onSaved: (msg: string) => void }) {
  const [count, setCount] = useState(o.rider_count == null ? '' : String(o.rider_count))
  const [error, setError] = useState('')
  const ended = o.end_date <= new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' })
  const pay = o.rider_count == null ? null : tierAmount(o.price_tiers, o.rider_count)
  async function save() {
    setError('')
    const d = await api('POST', '', { action: 'set_rider_count', id: o.id, rider_count: count })
    if (d.ok) onSaved('מספר הילדים נשמר.')
    else setError(d.error)
  }
  return (
    <div style={{ marginTop: 8, fontSize: 14, lineHeight: 1.7 }}>
      <div style={{ color: '#9db0a0' }}>{tierLines(o.price_tiers).join(' · ')}</div>
      {o.status === 'signed' && ended && (
        <>
          {o.rider_count == null
            ? <strong style={{ color: '#ff8f6b' }}>עוד לא בשכר: חסר כמה ילדים השתתפו.</strong>
            : pay == null
              ? <strong style={{ color: '#ff8f6b' }}>{o.rider_count} ילדים: לא סוכם מחיר למספר הזה, ולכן לא נכנס כלום לשכר.</strong>
              : <strong style={{ color: '#4cdb7a' }}>{o.rider_count} ילדים, לתשלום ₪{pay.toLocaleString('he-IL')}</strong>}
          {canSign && (
            <div style={{ display: 'flex', gap: 10, marginTop: 8, maxWidth: 320 }}>
              <input aria-label="כמה ילדים השתתפו" placeholder="כמה השתתפו" style={{ ...input, marginTop: 0 }} type="number" min={0} value={count} onChange={(e) => setCount(e.target.value)} />
              <button style={btn} disabled={count === ''} onClick={save}>שמירה</button>
            </div>
          )}
          {error && <p role="alert" style={{ color: '#ff8f6b', margin: '6px 0 0' }}>{error}</p>}
        </>
      )}
    </div>
  )
}

export default function AgreementsPage() {
  const user = useCoordinator()
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [newOffer, setNewOffer] = useState(false)
  const [doc, setDoc] = useState<{ id: string; doc: Doc } | null>(null)
  const allowed = isSalaryAdmin(user?.email)

  const load = useCallback(() => {
    api('GET').then((d) => { if (d.ok) { setData(d); setError('') } else setError(d.error) })
  }, [])
  useEffect(() => { if (allowed) load() }, [allowed, load])

  if (!user) return null
  if (!allowed) return <p style={{ padding: 60, textAlign: 'center', color: '#a8a29e' }}>המסך זמין להנהלה בלבד.</p>

  const saved = (msg: string) => { setMessage(msg); setEditing(null); setNewOffer(false); load() }
  async function act(body: Record<string, unknown>, confirmText: string, done: string) {
    if (!window.confirm(confirmText)) return
    const d = await api('POST', '', body)
    if (d.ok) saved(done)
    else setError(d.error)
  }
  async function show(id: string, kind: 'agreement' | 'offer') {
    if (doc?.id === id) { setDoc(null); return }
    const d = await api('GET', `?doc=${id}&kind=${kind}`)
    if (d.ok) setDoc({ id, doc: d })
    else setError(d.error)
  }

  // One card per person: someone who is coordinator and instructor has two rows.
  const people: Person[] = []
  for (const r of data?.roles ?? []) {
    // The owner has no employment agreement with himself.
    if (r.active === false || r.name.trim() === 'בני להט' || r.name === 'Admin') continue
    const name = r.name.trim()
    const p = people.find((x) => x.name === name)
    if (p) p.roles.push(r)
    else people.push({ name, roleId: r.id, roles: [r], system: null })
  }
  for (const p of people) {
    p.roleId = (p.roles.find((r) => r.role === 'instructor') ?? p.roles[0]).id
    p.system = systemTerms(p.name, p.roles, data?.pay ?? [])
  }
  const nameOf = (id: string) => data?.roles.find((r) => r.id === id)?.name ?? ''

  const documentView = (id: string) => doc?.id === id && (
    <>
      <div style={paper}>{doc.doc.text}</div>
      <div style={grid}>
        {([['טבע בייק', doc.doc.employer], ['העובד', doc.doc.employee]] as const).map(([who, s]) => (
          <div key={who}>
            <div style={lbl}>{who}{s.name ? `: ${s.name}` : ''}</div>
            {/* A short-lived signed URL, so next/image has nothing to optimise. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {s.url ? <img src={s.url} alt={`חתימת ${s.name}`} style={{ background: '#fff', borderRadius: 8, width: '100%', maxWidth: 240, marginTop: 6 }} /> : <p style={{ color: '#7a8f7d', fontSize: 14 }}>עוד לא נחתם</p>}
          </div>
        ))}
      </div>
      {doc.doc.hash && <p dir="ltr" style={{ color: '#7a8f7d', fontSize: 11, overflowWrap: 'anywhere' }}>SHA-256 {doc.doc.hash}{doc.doc.ip ? ` · IP ${doc.doc.ip}` : ''}</p>}
    </>
  )

  return (
    <div style={{ padding: 20, maxWidth: 860, margin: '0 auto', fontFamily: FONT }}>
      <h2 style={{ margin: '0 0 4px', fontSize: 20, fontWeight: 800 }}>הסכמי עבודה</h2>
      <p style={{ color: '#9db0a0', fontSize: 14, margin: '0 0 18px', lineHeight: 1.6 }}>
        הסכם אישי לכל עובד, ומחיר חתום מראש לכל פעילות מיוחדת. נוסח ההסכם עוד לא נבדק על ידי עורך דין.
      </p>
      {error && <p role="alert" style={{ ...card, color: '#ff8f6b', fontWeight: 700 }}>{error}</p>}
      {message && <p role="status" style={{ ...card, color: '#b5e853', fontWeight: 700 }}>{message}</p>}
      {!data && !error && <p style={{ color: '#7a8f7d' }}>טוען...</p>}

      {data && <>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '0 0 12px' }}>
          <h3 style={{ margin: 0, fontSize: 17, flex: 1 }}>פעילויות מיוחדות</h3>
          {data.canSign && <button style={btn} onClick={() => setNewOffer(!newOffer)}>{newOffer ? 'סגירה' : 'פעילות חדשה'}</button>}
        </div>
        {newOffer && <OfferForm people={people} onSaved={saved} />}
        {!data.offers.length && !newOffer && <p style={{ ...card, color: '#9db0a0', fontSize: 14 }}>עוד לא נשלחו פעילויות לחתימה.</p>}
        {data.offers.map((o) => (
          <div key={o.id} style={card}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'baseline' }}>
              <strong style={{ fontSize: 16 }}>{nameOf(o.admin_role_id)} · {o.title}</strong>
              {o.amount != null && <span style={{ color: '#4cdb7a', fontWeight: 800 }}>₪{o.amount.toLocaleString('he-IL')}</span>}
              <span style={{ color: '#9db0a0', fontSize: 14 }}>{dateRange(o.start_date, o.end_date)}</span>
              <span style={{ color: OFFER_STATUS[o.status].color, fontSize: 14, fontWeight: 700 }}>{OFFER_STATUS[o.status].text}</span>
            </div>
            {o.price_tiers && <RiderCount key={String(o.rider_count)} o={{ ...o, price_tiers: o.price_tiers }} canSign={data.canSign} onSaved={saved} />}
            {o.employee_note && <p style={{ margin: '8px 0 0', fontSize: 14 }}>״{o.employee_note}״</p>}
            {data.overlaps[o.id] && (
              <p style={{ margin: '8px 0 0', fontSize: 14, color: '#ff8f6b', lineHeight: 1.6 }}>
                באותם ימים דווחה גם פעילות לפי שעה: {data.overlaps[o.id].join(', ')}. אם זו אותה עבודה, מחקו את הדיווח כדי שלא תשולם פעמיים.
              </p>
            )}
            <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
              <button style={quiet} onClick={() => show(o.id, 'offer')}>{doc?.id === o.id ? 'סגירה' : 'הנוסח והחתימות'}</button>
              {data.canSign && o.status !== 'cancelled' && (
                <button style={quiet} onClick={() => act({ action: 'cancel_offer', id: o.id }, `לבטל את "${o.title}" של ${nameOf(o.admin_role_id)}? הסכום יירד מהשכר.`, 'הפעילות בוטלה.')}>ביטול</button>
              )}
            </div>
            {documentView(o.id)}
          </div>
        ))}

        <h3 style={{ fontSize: 17, margin: '28px 0 12px' }}>העובדים</h3>
        {people.map((p) => {
          const mine = data.agreements.filter((a) => p.roles.some((r) => r.id === a.admin_role_id))
          const latest = mine.find((a) => a.status !== 'cancelled')
          const signed = mine.find((a) => a.status === 'signed')
          const diffs = signed ? differences(signed.terms, p.system) : []
          const future = (latest ?? signed)?.terms.future_training_rate
          const status = latest ? AG_STATUS[latest.status] : { text: 'אין הסכם במערכת', color: '#ff8f6b' }
          return (
            <div key={p.roleId} style={card}>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'baseline', marginBottom: 12 }}>
                <strong style={{ fontSize: 17 }}>{p.name}</strong>
                <span style={{ color: status.color, fontWeight: 700, fontSize: 14 }}>
                  {status.text}{latest?.status === 'signed' && latest.signed_at ? ` ב־${formatDate(latest.signed_at.slice(0, 10))}` : ''}
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 16 }}>
                <PayList title="משולם היום במערכת" lines={p.system ? paySummary(p.system) : []} />
                {signed && <PayList title="לפי ההסכם החתום" lines={paySummary(signed.terms)} />}
                <PayList title="בעתיד" lines={future ? [`אימון: ${future} ₪, רק אחרי שתאשר`] : []} />
              </div>
              {diffs.length > 0 && (
                <div style={{ color: '#ff8f6b', fontSize: 14, lineHeight: 1.7, marginTop: 12 }}>
                  <strong>ההסכם והמערכת לא זהים:</strong>
                  <ul style={{ margin: '4px 0 0', paddingInlineStart: 18 }}>{diffs.map((d) => <li key={d}>{d}</li>)}</ul>
                </div>
              )}
              {latest?.status === 'changes_requested' && latest.employee_note && (
                <p style={{ background: '#1c140d', borderRadius: 8, padding: '10px 14px', fontSize: 14, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>הערות העובד: {latest.employee_note}</p>
              )}
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 14 }}>
                {data.canSign && (
                  <button style={btn} onClick={() => setEditing(editing === p.roleId ? null : p.roleId)}>
                    {!latest ? 'הכנת הסכם' : latest.status === 'draft' ? 'המשך הטיוטה' : 'גרסה חדשה'}
                  </button>
                )}
                {mine.filter((a) => a.status !== 'cancelled' && a.status !== 'draft').map((a) => (
                  <button key={a.id} style={quiet} onClick={() => show(a.id, 'agreement')}>{doc?.id === a.id ? 'סגירה' : `גרסה ${a.version} · ${AG_STATUS[a.status].text}`}</button>
                ))}
                {data.canSign && latest && latest.status !== 'signed' && (
                  <button style={quiet} onClick={() => act({ action: 'cancel_agreement', id: latest.id }, `לבטל את ההסכם שטרם נחתם של ${p.name}?`, 'ההסכם בוטל.')}>ביטול</button>
                )}
              </div>
              {mine.map((a) => <div key={a.id}>{documentView(a.id)}</div>)}
              {editing === p.roleId && (
                <Editor key={latest?.id ?? 'new'} person={p} initial={latest?.terms ?? p.system ?? EMPTY_TERMS(p.name)} onSaved={saved} onClose={() => setEditing(null)} />
              )}
            </div>
          )
        })}
      </>}
    </div>
  )
}
