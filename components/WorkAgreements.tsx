'use client'
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import SignaturePad from '@/components/SignaturePad'
import { agreementText, dateRange, formatDate, paySummary, tierLines, type AgreementTerms, type EmployeeDetails, type PriceTier } from '@/lib/employment-agreement'

// ─────────────────────────────────────────────────────────────────────────────
// The employee's side of the agreements, on the instructor screen and in the
// coordinator area. Whatever is waiting for a signature opens as a pop-up every
// time the screen loads, until it is signed, commented on or declined. "אחר כך"
// closes it for this visit only: it must never stand between an instructor and
// marking attendance.
//
// Signed documents stay readable from the "ההסכמים שלי" button.
// ─────────────────────────────────────────────────────────────────────────────

type Agreement = {
  id: string; version: number; status: 'sent' | 'changes_requested' | 'signed'
  terms: AgreementTerms; employee_note: string | null; signed_at: string | null; contract_text: string | null
}
type Offer = {
  id: string; title: string; start_date: string; end_date: string; amount: number | null; price_tiers: PriceTier[] | null
  status: 'sent' | 'signed'; employee_name: string; text: string; signed_at: string | null
}

const shekels = (n: number) => `₪${n.toLocaleString('he-IL')}`
const priceLabel = (o: Offer) => o.price_tiers
  ? `${shekels(o.price_tiers[0].amount)} עד ${shekels(o.price_tiers[o.price_tiers.length - 1].amount)}`
  : shekels(o.amount ?? 0)

async function api(method: 'GET' | 'POST', body?: unknown) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return { ok: false, error: 'לא מחובר' }
  try {
    const res = await fetch('/api/my-agreements', {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: body ? JSON.stringify(body) : undefined,
    })
    return await res.json()
  } catch {
    return { ok: false, error: 'אין חיבור לשרת. נסו שוב.' }
  }
}

const FONT = 'Heebo, Arial, sans-serif'
const field: React.CSSProperties = {
  background: '#0d0f0e', border: '1px solid #3a4a3d', borderRadius: 10, color: '#f1f5f1', fontFamily: FONT,
  fontSize: 16, padding: '12px 14px', width: '100%', boxSizing: 'border-box', marginTop: 6,
}
const label: React.CSSProperties = { display: 'block', fontSize: 14, fontWeight: 700, color: '#c9d6cb', marginBottom: 14 }
const primary: React.CSSProperties = {
  minHeight: 52, width: '100%', background: '#b5e853', color: '#0d0f0e', border: 'none', borderRadius: 14,
  fontFamily: FONT, fontWeight: 900, fontSize: 17, cursor: 'pointer',
}
const secondary: React.CSSProperties = {
  minHeight: 46, flex: 1, background: 'transparent', color: '#c9d6cb', border: '1px solid #3a4a3d', borderRadius: 14,
  fontFamily: FONT, fontWeight: 700, fontSize: 15, cursor: 'pointer', padding: '0 12px',
}
const doc: React.CSSProperties = {
  background: '#f7f7f4', color: '#1b1f1c', borderRadius: 12, padding: 16, fontSize: 14, lineHeight: 1.75,
  whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', margin: '14px 0',
}

function Overlay({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div dir="rtl" role="dialog" aria-modal="true" aria-label={title}
      style={{ position: 'fixed', inset: 0, zIndex: 100, background: 'rgba(0,0,0,.78)', overflowY: 'auto', WebkitOverflowScrolling: 'touch', padding: '16px 12px', fontFamily: FONT }}>
      <div style={{ maxWidth: 620, margin: '0 auto', background: '#161b18', border: '1px solid #2c372f', borderRadius: 18, padding: '20px 18px 24px', color: '#f1f5f1' }}>
        <h2 style={{ margin: '0 0 6px', fontSize: 21, fontWeight: 900, lineHeight: 1.35 }}>{title}</h2>
        {children}
      </div>
    </div>
  )
}

/** Name, drawing and the one checkbox: the same for an agreement and an activity. */
function SignBlock({ agreeText, name, setName, agreed, setAgreed, setSignature }: {
  agreeText: string; name: string; setName: (v: string) => void
  agreed: boolean; setAgreed: (v: boolean) => void; setSignature: (v: string | null) => void
}) {
  return (
    <>
      <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 15, lineHeight: 1.6, marginBottom: 14 }}>
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} style={{ width: 22, height: 22, flexShrink: 0 }} />
        {agreeText}
      </label>
      <label style={label}>שם מלא
        <input style={field} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
      </label>
      <div style={{ marginBottom: 16 }}><SignaturePad onChange={setSignature} color="#111111" /></div>
    </>
  )
}

function Errors({ text }: { text: string }) {
  return text ? <p role="alert" style={{ color: '#ff9b8a', fontSize: 15, fontWeight: 700, margin: '0 0 12px' }}>{text}</p> : null
}

function AgreementDialog({ a, onDone, onLater }: { a: Agreement; onDone: (msg: string) => void; onLater: () => void }) {
  const [details, setDetails] = useState<EmployeeDetails>({ id_number: '', address: '', phone: '', other_occupation: '' })
  const [name, setName] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [signature, setSignature] = useState<string | null>(null)
  const [noting, setNoting] = useState(false)
  const [note, setNote] = useState(a.employee_note ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (k: keyof EmployeeDetails) => (e: React.ChangeEvent<HTMLInputElement>) => setDetails({ ...details, [k]: e.target.value })

  async function send(body: Record<string, unknown>, done: string) {
    setBusy(true); setError('')
    const d = await api('POST', { id: a.id, ...body })
    setBusy(false)
    if (d.ok) onDone(done)
    else setError(d.error)
  }

  return (
    <Overlay title="הסכם העבודה שלך מחכה לחתימה">
      <p style={{ color: '#a9b8ac', fontSize: 15, lineHeight: 1.6, margin: '0 0 12px' }}>
        קראו את ההסכם, מלאו את הפרטים שלכם וחתמו. עותק חתום יישלח אליכם למייל.
      </p>
      <div style={{ background: '#1f2a1a', border: '1px solid #3d5226', borderRadius: 12, padding: '12px 16px' }}>
        <strong style={{ fontSize: 15, color: '#b5e853' }}>השכר לפי ההסכם</strong>
        <ul style={{ margin: '6px 0 0', paddingInlineStart: 18, fontSize: 15, lineHeight: 1.7 }}>
          {paySummary(a.terms).map((l) => <li key={l}>{l}</li>)}
        </ul>
      </div>
      <div style={doc}>{agreementText(a.terms, details)}</div>

      {noting ? (
        <>
          <label style={label}>מה תרצו לשנות או לברר?
            <textarea style={{ ...field, minHeight: 120 }} value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} />
          </label>
          <Errors text={error} />
          <button style={primary} disabled={busy} onClick={() => send({ action: 'note_agreement', note }, 'ההערות נשלחו לבני. ההסכם ימתין לתשובה.')}>
            {busy ? 'שולח...' : 'שליחת ההערות לבני'}
          </button>
          <div style={{ display: 'flex', marginTop: 10 }}><button style={secondary} onClick={() => setNoting(false)}>חזרה לחתימה</button></div>
        </>
      ) : (
        <>
          <label style={label}>תעודת זהות<input style={field} inputMode="numeric" dir="ltr" value={details.id_number} onChange={set('id_number')} /></label>
          <label style={label}>כתובת מגורים<input style={field} value={details.address} onChange={set('address')} autoComplete="street-address" /></label>
          <label style={label}>טלפון<input style={field} type="tel" dir="ltr" value={details.phone} onChange={set('phone')} autoComplete="tel" /></label>
          <label style={label}>עבודה או עיסוק נוסף (אם אין, השאירו ריק)<input style={field} value={details.other_occupation} onChange={set('other_occupation')} /></label>
          <SignBlock agreeText="קראתי את ההסכם במלואו, והתנאים מקובלים עליי." {...{ name, setName, agreed, setAgreed, setSignature }} />
          <Errors text={error} />
          <button style={primary} disabled={busy}
            onClick={() => send({ action: 'sign_agreement', details, signed_name: name, agreed, signature }, 'ההסכם נחתם. עותק נשלח אליך למייל.')}>
            {busy ? 'שומר...' : 'חתימה על ההסכם'}
          </button>
          <div style={{ display: 'flex', gap: 10, marginTop: 10 }}>
            <button style={secondary} onClick={() => setNoting(true)}>יש לי הערות</button>
            <button style={secondary} onClick={onLater}>אחר כך</button>
          </div>
        </>
      )}
    </Overlay>
  )
}

function OfferDialog({ o, onDone, onLater }: { o: Offer; onDone: (msg: string) => void; onLater: () => void }) {
  const [name, setName] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [signature, setSignature] = useState<string | null>(null)
  const [declining, setDeclining] = useState(false)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function send(body: Record<string, unknown>, done: string) {
    setBusy(true); setError('')
    const d = await api('POST', { id: o.id, ...body })
    setBusy(false)
    if (d.ok) onDone(done)
    else setError(d.error)
  }

  return (
    <Overlay title={`פעילות חדשה לאישור: ${o.title}`}>
      <p style={{ color: '#a9b8ac', fontSize: 15, margin: '0 0 12px' }}>{dateRange(o.start_date, o.end_date)}</p>
      <p style={{ margin: 0, fontSize: 34, fontWeight: 900, color: '#b5e853' }}>{priceLabel(o)}</p>
      <p style={{ margin: '2px 0 0', color: '#a9b8ac', fontSize: 14 }}>ברוטו, בנוסף לשכר הרגיל{o.price_tiers ? ', לפי מספר הילדים' : ''}</p>
      {o.price_tiers && (
        <ul style={{ margin: '10px 0 0', paddingInlineStart: 18, fontSize: 16, lineHeight: 1.8 }}>
          {tierLines(o.price_tiers).map((l) => <li key={l}>{l}</li>)}
        </ul>
      )}
      <div style={doc}>{o.text}</div>
      {declining ? (
        <>
          <label style={label}>רוצים להוסיף הסבר? (לא חובה)
            <textarea style={{ ...field, minHeight: 90 }} value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} />
          </label>
          <Errors text={error} />
          <button style={{ ...primary, background: '#ff9b8a' }} disabled={busy} onClick={() => send({ action: 'decline_offer', note }, 'התשובה נשלחה לבני.')}>
            {busy ? 'שולח...' : 'לא מאשר/ת את הפעילות'}
          </button>
          <div style={{ display: 'flex', marginTop: 10 }}><button style={secondary} onClick={() => setDeclining(false)}>חזרה</button></div>
        </>
      ) : (
        <>
          <SignBlock agreeText="הפעילות, המועד והסכום מקובלים עליי." {...{ name, setName, agreed, setAgreed, setSignature }} />
          <Errors text={error} />
          <button style={primary} disabled={busy}
            onClick={() => send({ action: 'sign_offer', signed_name: name, agreed, signature }, 'נחתם. הסכום ייכנס לשכר אחרי הפעילות.')}>
            {busy ? 'שומר...' : 'אישור וחתימה'}
          </button>
          <div style={{ display: 'flex', gap: 10, marginTop: 10 }}>
            <button style={secondary} onClick={() => setDeclining(true)}>לא מתאים לי</button>
            <button style={secondary} onClick={onLater}>אחר כך</button>
          </div>
        </>
      )}
    </Overlay>
  )
}

export default function WorkAgreements() {
  const [agreements, setAgreements] = useState<Agreement[]>([])
  const [offers, setOffers] = useState<Offer[]>([])
  const [later, setLater] = useState<string[]>([])
  const [message, setMessage] = useState('')
  const [open, setOpen] = useState(false)
  const [reading, setReading] = useState<string | null>(null)

  const load = useCallback(() => {
    api('GET').then((d) => {
      if (!d.ok) { console.error('[agreements]', d.error); return }
      setAgreements(d.agreements)
      setOffers(d.offers)
    })
  }, [])
  useEffect(() => { load() }, [load])

  const waiting = [
    // With comments sent, the next move is Benny's: no pop-up, still in the list.
    ...agreements.filter((a) => a.status === 'sent').map((a) => a.id),
    ...offers.filter((o) => o.status === 'sent').map((o) => o.id),
  ]
  const nextId = waiting.find((id) => !later.includes(id))
  const agreement = agreements.find((a) => a.id === nextId)
  const offer = offers.find((o) => o.id === nextId)

  const done = (msg: string) => { setMessage(msg); if (nextId) setLater([...later, nextId]); load() }
  const skip = () => { if (nextId) setLater([...later, nextId]) }

  if (!agreements.length && !offers.length) return null

  return (
    <div dir="rtl" style={{ fontFamily: FONT, padding: '0 0 14px' }}>
      {message && <p role="status" style={{ background: '#1f2a1a', color: '#b5e853', borderRadius: 12, padding: '12px 16px', margin: '0 0 10px', fontWeight: 700, fontSize: 15 }}>{message}</p>}
      <button onClick={() => { setOpen(true); setMessage('') }}
        style={{ ...secondary, flex: 'none', borderColor: waiting.length ? '#b5e853' : '#3a4a3d', color: waiting.length ? '#b5e853' : '#c9d6cb' }}>
        ההסכמים שלי{waiting.length ? ` · ${waiting.length} לחתימה` : ''}
      </button>

      {agreement && <AgreementDialog key={agreement.id} a={agreement} onDone={done} onLater={skip} />}
      {offer && <OfferDialog key={offer.id} o={offer} onDone={done} onLater={skip} />}

      {open && !agreement && !offer && (
        <Overlay title="ההסכמים שלי">
          {[
            ...agreements.map((a) => ({
              id: a.id, status: a.status as string, title: `הסכם העסקה, גרסה ${a.version}`, signed_at: a.signed_at,
              text: a.contract_text ?? agreementText(a.terms),
            })),
            ...offers.map((o) => ({ id: o.id, status: o.status as string, title: `${o.title} · ${priceLabel(o)}`, signed_at: o.signed_at, text: o.text })),
          ].map((d) => (
            <div key={d.id} style={{ borderTop: '1px solid #2c372f', padding: '14px 0' }}>
              <div style={{ fontWeight: 800, fontSize: 16 }}>{d.title}</div>
              <div style={{ color: '#a9b8ac', fontSize: 14, margin: '2px 0 10px' }}>
                {d.status === 'signed' && d.signed_at ? `נחתם ב־${formatDate(d.signed_at.slice(0, 10))}`
                  : d.status === 'changes_requested' ? 'ההערות שלך אצל בני' : 'מחכה לחתימה'}
              </div>
              <div style={{ display: 'flex', gap: 10 }}>
                <button style={secondary} onClick={() => setReading(reading === d.id ? null : d.id)}>{reading === d.id ? 'סגירת הנוסח' : 'קריאת הנוסח'}</button>
                {d.status === 'sent' && <button style={{ ...secondary, borderColor: '#b5e853', color: '#b5e853' }} onClick={() => { setOpen(false); setLater(later.filter((x) => x !== d.id)) }}>לחתימה</button>}
              </div>
              {reading === d.id && <div style={doc}>{d.text}</div>}
            </div>
          ))}
          <div style={{ display: 'flex', marginTop: 10 }}><button style={secondary} onClick={() => setOpen(false)}>סגירה</button></div>
        </Overlay>
      )}
    </div>
  )
}
