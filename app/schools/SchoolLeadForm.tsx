'use client'
import { useState, useId } from 'react'
import { SCHOOLS_ROLE_SUGGESTIONS } from '@/lib/schools'
import PrivacyNotice from '@/components/PrivacyNotice'

// Short enquiry form for /schools: name, school, role, phone, message.
// Posts to /api/school-leads (service role → school_leads).

const PURPLE = '#C2187F'   // flyer magenta, AA on white for text and on it for white text
const INK = '#0B1F1A'

export default function SchoolLeadForm() {
  const [fullName, setFullName] = useState('')
  const [school, setSchool]     = useState('')
  const [role, setRole]         = useState('')
  const [phone, setPhone]       = useState('')
  const [message, setMessage]   = useState('')
  const [website, setWebsite]   = useState('')   // honeypot
  const [sending, setSending]   = useState(false)
  const [done, setDone]         = useState(false)
  const [error, setError]       = useState('')
  const roleListId = useId()

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (sending) return
    setError('')
    if (!fullName.trim() || !school.trim()) { setError('נא למלא שם ובית ספר'); return }
    if (phone.replace(/\D/g, '').length < 9) { setError('נא למלא מספר טלפון תקין'); return }

    let utm: Record<string, string> = {}
    try { utm = JSON.parse(sessionStorage.getItem('tb_utm') || '{}') } catch { /* no campaign tags */ }

    setSending(true)
    try {
      const r = await fetch('/api/school-leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ full_name: fullName, school, role, phone, message, website, ...utm }),
      })
      const j = await r.json().catch(() => ({})) as { ok?: boolean; error?: string }
      if (!r.ok || !j.ok) { setError(j.error || 'השליחה נכשלה, נסו שוב'); return }
      setDone(true)
    } catch {
      setError('השליחה נכשלה, בדקו את החיבור ונסו שוב')
    } finally {
      setSending(false)
    }
  }

  if (done) {
    return (
      <div role="status" style={{ background: '#fff', borderRadius: 20, padding: '36px 24px', textAlign: 'center', color: INK }}>
        <div aria-hidden="true" style={{ fontSize: 44, marginBottom: 8 }}>🚵</div>
        <p style={{ fontSize: 20, fontWeight: 800, margin: '0 0 6px' }}>תודה, קיבלנו!</p>
        <p style={{ fontSize: 16, margin: 0, color: '#33413D' }}>נחזור אליכם בהקדם.</p>
      </div>
    )
  }

  const field: React.CSSProperties = {
    width: '100%', boxSizing: 'border-box', minHeight: 50,
    border: '1.5px solid #F0C6DC', borderRadius: 12, padding: '10px 14px',
    fontFamily: 'inherit', fontSize: 16, color: INK, background: '#fff',
  }
  const label: React.CSSProperties = { display: 'block', fontSize: 15, fontWeight: 700, color: INK, marginBottom: 6 }

  return (
    <form onSubmit={onSubmit} noValidate style={{ position: 'relative', background: '#fff', borderRadius: 20, padding: '24px 20px', color: INK }}>
      <div className="grid gap-3.5 sm:grid-cols-2">
        <div>
          <label htmlFor="sl-name" style={label}>שם <span aria-hidden="true">*</span></label>
          <input id="sl-name" value={fullName} onChange={e => setFullName(e.target.value)} required autoComplete="name" style={field} />
        </div>
        <div>
          <label htmlFor="sl-school" style={label}>בית ספר <span aria-hidden="true">*</span></label>
          <input id="sl-school" value={school} onChange={e => setSchool(e.target.value)} required autoComplete="organization" style={field} />
        </div>
        <div>
          <label htmlFor="sl-role" style={label}>תפקיד</label>
          <input id="sl-role" value={role} onChange={e => setRole(e.target.value)} list={roleListId} autoComplete="organization-title" style={field} />
          <datalist id={roleListId}>
            {SCHOOLS_ROLE_SUGGESTIONS.map(r => <option key={r} value={r} />)}
          </datalist>
        </div>
        <div>
          <label htmlFor="sl-phone" style={label}>טלפון <span aria-hidden="true">*</span></label>
          <input id="sl-phone" type="tel" inputMode="tel" dir="ltr" value={phone} onChange={e => setPhone(e.target.value)} required autoComplete="tel" style={{ ...field, textAlign: 'right' }} />
        </div>
      </div>

      <div style={{ marginTop: 14 }}>
        <label htmlFor="sl-message" style={label}>הודעה</label>
        <textarea id="sl-message" value={message} onChange={e => setMessage(e.target.value)} rows={4} style={{ ...field, resize: 'vertical', lineHeight: 1.6 }} />
      </div>

      {/* Honeypot — hidden from people and from assistive tech. */}
      <div aria-hidden="true" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', clipPath: 'inset(50%)', whiteSpace: 'nowrap' }}>
        <label htmlFor="sl-website">אתר</label>
        <input id="sl-website" tabIndex={-1} autoComplete="off" value={website} onChange={e => setWebsite(e.target.value)} />
      </div>

      <PrivacyNotice
        purpose="כדי לחזור אליכם בנוגע לפעילות בבית הספר"
        missing="לחזור אליכם"
        style={{ marginTop: 14, borderColor: '#F0C6DC' }}
      />

      {error && <p role="alert" style={{ color: '#B91C1C', fontSize: 15, fontWeight: 700, margin: '14px 0 0' }}>{error}</p>}

      <button
        type="submit"
        disabled={sending}
        style={{ marginTop: 18, width: '100%', minHeight: 54, border: 'none', borderRadius: 14, background: sending ? '#E59BC4' : PURPLE, color: '#fff', fontFamily: 'inherit', fontWeight: 800, fontSize: 18, cursor: sending ? 'default' : 'pointer' }}
      >
        {sending ? 'שולח...' : 'שליחה'}
      </button>
    </form>
  )
}
