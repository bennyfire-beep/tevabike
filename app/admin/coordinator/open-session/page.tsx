'use client'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useCoordinator } from '@/lib/coordinator-context'
import { downloadCsv } from '@/lib/csv-export'
import { CAPACITY, DATE_LABEL, EDITION, PAGE_PATH, TABLE, VOLUNTEERS_TABLE } from '@/lib/open-session'

// ============================================================
// Open Session & Burger — הנרשמים (שולם / לא השלים תשלום) והורים מתנדבים,
// לפי מהדורה (תאריך). ייצוא CSV לצוות.
// נתיב: app/admin/coordinator/open-session/page.tsx
// טבלאות: open_session_registrations, open_session_volunteers
// ============================================================

type Reg = {
  id: string; created_at: string; edition: string; status: 'pending' | 'paid' | 'cancelled'; is_test: boolean
  rider_first_name: string; rider_last_name: string; rider_age: string; rider_group: string | null
  parent_name: string; parent_phone: string; parent_email: string; parent_volunteer: boolean
  allergies: string; medical_notes: string; photo_consent: boolean; amount: number
  document_number: string | null; icredit_sale_id: string | null; whatsapp_consent: boolean
}
type Vol = { id: string; created_at: string; edition: string; parent_name: string; parent_phone: string; rider_name: string | null; note: string | null }

const STATUS: Record<Reg['status'], { label: string; color: string }> = {
  paid: { label: 'שולם', color: '#b5e853' },
  pending: { label: 'לא השלים תשלום', color: '#f5bf1a' },
  cancelled: { label: 'התשלום נכשל', color: '#7a8f7d' },
}
const fmt = (iso: string) => new Date(iso).toLocaleString('he-IL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })
const fmtEdition = (d: string) => d.split('-').reverse().join('.')

type Filter = 'paid' | 'pending' | 'cancelled' | 'no_invoice' | 'all'
const FILTERS: [Filter, string][] = [['paid', 'שולם'], ['pending', 'לא השלים תשלום'], ['cancelled', 'התשלום נכשל'], ['no_invoice', 'חסרה חשבונית'], ['all', 'הכול']]
const noInvoice = (r: Reg) => r.status === 'paid' && !r.document_number

export default function OpenSessionAdminPage() {
  const user = useCoordinator()
  const [regs, setRegs] = useState<Reg[]>([])
  const [vols, setVols] = useState<Vol[]>([])
  const [loading, setLoading] = useState(true)
  const [edition, setEdition] = useState(EDITION)
  const [filter, setFilter] = useState<Filter>('paid')
  const [busy, setBusy] = useState('')

  const load = useCallback(() => {
    Promise.all([
      supabase.from(TABLE)
        .select('id, created_at, edition, status, is_test, rider_first_name, rider_last_name, rider_age, rider_group, parent_name, parent_phone, parent_email, parent_volunteer, allergies, medical_notes, photo_consent, amount, document_number, icredit_sale_id, whatsapp_consent')
        .order('created_at', { ascending: true }),
      supabase.from(VOLUNTEERS_TABLE).select('id, created_at, edition, parent_name, parent_phone, rider_name, note').order('created_at', { ascending: true }),
    ]).then(([r, v]) => {
      setRegs((r.data ?? []) as Reg[])
      setVols((v.data ?? []) as Vol[])
      setLoading(false)
    })
  }, [])
  useEffect(() => { if (user) load() }, [user, load])

  const editions = useMemo(
    () => [...new Set([EDITION, ...regs.map((r) => r.edition), ...vols.map((v) => v.edition)])].sort().reverse(),
    [regs, vols]
  )
  const inEdition = useMemo(() => regs.filter((r) => r.edition === edition && !r.is_test), [regs, edition])
  const visible = inEdition.filter((r) => filter === 'all' || (filter === 'no_invoice' ? noInvoice(r) : r.status === filter))
  const paid = inEdition.filter((r) => r.status === 'paid')

  // Volunteers: the short form, plus paid registrations whose parent ticked the box.
  const volunteers = useMemo(() => [
    ...vols.filter((v) => v.edition === edition).map((v) => ({ key: v.id, name: v.parent_name, phone: v.parent_phone, rider: v.rider_name ?? '', note: v.note ?? '', source: 'טופס מתנדבים', at: v.created_at })),
    ...paid.filter((r) => r.parent_volunteer).map((r) => ({ key: r.id, name: r.parent_name, phone: r.parent_phone, rider: `${r.rider_first_name} ${r.rider_last_name}`, note: '', source: 'סימון בהרשמה', at: r.created_at })),
  ], [vols, paid, edition])

  if (!user) return null

  // Payments outside the site (Bit). A row iCredit confirmed is never touched.
  async function save(r: Reg, patch: Record<string, unknown>) {
    setBusy(r.id)
    const { data, error } = await supabase.from(TABLE).update(patch).eq('id', r.id).eq('status', r.status).is('icredit_sale_id', null).select('id')
    if (error || !data?.length) alert('השמירה נכשלה. לרענן את העמוד ולנסות שוב.')
    setBusy('')
    load()
  }
  const who = (r: Reg) => `${r.rider_first_name} ${r.rider_last_name}`
  const markPaid = (r: Reg) => {
    const twin = paid.some((p) => who(p).trim() === who(r).trim())
    if (confirm(`${twin ? `שימו לב: ${who(r)} כבר מופיע/ה כמי ששילם/ה.\n` : ''}לסמן ש${who(r)} שילם/ה ${r.amount} ₪ בביט?`))
      save(r, { status: 'paid', paid_at: new Date().toISOString(), paid_amount: r.amount })
  }
  const unmark = (r: Reg) => {
    if (confirm(`לבטל את סימון התשלום של ${who(r)}?`)) save(r, { status: 'pending', paid_at: null, paid_amount: null })
  }
  const addInvoice = (r: Reg) => {
    const n = prompt(`מספר החשבונית מרווחית עבור ${who(r)}:`)?.trim()
    if (n) save(r, { document_number: n.slice(0, 40) })
  }

  const csv = () => downloadCsv(`open-session-${edition}.csv`,
    ['סטטוס', 'רוכב/ת', 'גיל', 'קבוצה', 'הורה', 'טלפון הורה', 'מייל', 'מתנדב/ת', 'אלרגיות', 'רפואי', 'צילום', 'וואטסאפ', 'סכום', 'חשבונית'],
    visible.map((r) => [STATUS[r.status].label, `${r.rider_first_name} ${r.rider_last_name}`, r.rider_age, r.rider_group ?? '',
      r.parent_name, r.parent_phone, r.parent_email, r.parent_volunteer ? 'כן' : 'לא', r.allergies, r.medical_notes,
      r.photo_consent ? 'כן' : 'לא', r.whatsapp_consent ? 'כן' : 'לא', r.amount, r.document_number ?? '']))
  const csvVol = () => downloadCsv(`open-session-volunteers-${edition}.csv`,
    ['שם', 'טלפון', 'ילד/ה', 'במה יעזור/תעזור', 'מקור'],
    volunteers.map((v) => [v.name, v.phone, v.rider, v.note, v.source]))

  const card = { background: '#141716', border: '1px solid #252b27', borderRadius: 12, padding: 16 }
  const pill = (on: boolean) => ({ padding: '8px 14px', borderRadius: 8, border: '1px solid #252b27', background: on ? '#D4288A' : 'transparent', color: '#fff', fontWeight: 700 })

  return (
    <div dir="rtl" style={{ color: '#e8efe9', display: 'grid', gap: 16 }}>
      <div>
        <h1 style={{ fontSize: 22, fontWeight: 800, margin: 0 }}>🍔 Open Session &amp; Burger</h1>
        <p style={{ color: '#7a8f7d', margin: '4px 0 0' }}>
          המפגש הבא: {DATE_LABEL} · <a href={PAGE_PATH} target="_blank" style={{ color: '#D4288A' }}>לעמוד המפגש</a>
        </p>
      </div>

      {editions.length > 1 && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {editions.map((e) => <button key={e} onClick={() => setEdition(e)} style={pill(edition === e)}>{fmtEdition(e)}</button>)}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 10 }}>
        <div style={card}><div style={{ fontSize: 26, fontWeight: 800 }}>{paid.length}/{CAPACITY}</div><div style={{ color: '#7a8f7d' }}>שילמו</div></div>
        <div style={card}><div style={{ fontSize: 26, fontWeight: 800 }}>{volunteers.length}</div><div style={{ color: '#7a8f7d' }}>הורים מתנדבים</div></div>
        <div style={card}><div style={{ fontSize: 26, fontWeight: 800 }}>{paid.reduce((s, r) => s + Number(r.amount), 0).toLocaleString('he-IL')} ₪</div><div style={{ color: '#7a8f7d' }}>שולם</div></div>
      </div>

      <h2 style={{ fontSize: 18, fontWeight: 800, margin: '8px 0 0' }}>🙌 הורים מתנדבים</h2>
      {loading ? <p>טוען…</p> : volunteers.length === 0 ? <p style={{ color: '#7a8f7d' }}>עדיין אין מתנדבים.</p> : (
        <div style={{ display: 'grid', gap: 8 }}>
          {volunteers.map((v) => (
            <div key={v.key} style={card}>
              <strong>{v.name}</strong> · <a href={`tel:${v.phone}`} style={{ color: '#fff' }}>{v.phone}</a>
              <div style={{ color: '#b9c7bc', fontSize: 14, marginTop: 4 }}>
                {v.rider && <>ילד/ה: {v.rider} · </>}{v.note && <>{v.note} · </>}{v.source} · {fmt(v.at)}
              </div>
            </div>
          ))}
          <button onClick={csvVol} style={{ ...pill(false), justifySelf: 'start' }}>⬇️ מתנדבים ל-CSV</button>
        </div>
      )}

      <h2 style={{ fontSize: 18, fontWeight: 800, margin: '8px 0 0' }}>🚵 רוכבים</h2>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {FILTERS.map(([f, label]) => (
          <button key={f} onClick={() => setFilter(f)} style={pill(filter === f)}>
            {label} ({inEdition.filter((r) => f === 'all' || (f === 'no_invoice' ? noInvoice(r) : r.status === f)).length})
          </button>
        ))}
        <button onClick={csv} style={pill(false)}>⬇️ ייצוא ל-CSV</button>
      </div>

      {loading ? <p>טוען…</p> : visible.length === 0 ? <p style={{ color: '#7a8f7d' }}>אין נרשמים להצגה.</p> : (
        <div style={{ display: 'grid', gap: 10 }}>
          {visible.map((r) => (
            <div key={r.id} style={card}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                <strong>{r.rider_first_name} {r.rider_last_name} · גיל {r.rider_age}{r.rider_group ? ` · ${r.rider_group}` : ''}</strong>
                <span style={{ color: STATUS[r.status].color, fontWeight: 700 }}>{STATUS[r.status].label} · {r.amount} ₪</span>
              </div>
              <div style={{ color: '#b9c7bc', fontSize: 14, marginTop: 6, lineHeight: 1.8 }}>
                <div>הורה: {r.parent_name} · <a href={`tel:${r.parent_phone}`} style={{ color: '#fff' }}>{r.parent_phone}</a> · {r.parent_email}{r.parent_volunteer ? ' · 🙌 מתנדב/ת' : ''}</div>
                <div>אלרגיות: {r.allergies} · רפואי: {r.medical_notes}</div>
                <div>צילום: {r.photo_consent ? 'מאשר' : 'לא מאשר'} · וואטסאפ: {r.whatsapp_consent ? 'מאשר' : 'מייל בלבד'} · נרשם {fmt(r.created_at)}{r.document_number ? ` · חשבונית ${r.document_number}` : ''}</div>
              </div>
              {!r.icredit_sale_id && (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                  {r.status !== 'paid'
                    ? <button disabled={busy === r.id} onClick={() => markPaid(r)} style={pill(true)}>✓ שילם בביט</button>
                    : !r.document_number && <>
                        <button disabled={busy === r.id} onClick={() => addInvoice(r)} style={pill(true)}>הוספת מספר חשבונית</button>
                        <button disabled={busy === r.id} onClick={() => unmark(r)} style={pill(false)}>ביטול הסימון</button>
                      </>}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
