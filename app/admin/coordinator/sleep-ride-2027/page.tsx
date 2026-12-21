'use client'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useCoordinator } from '@/lib/coordinator-context'
import { downloadCsv } from '@/lib/csv-export'
import { CAMP_DATES, CAPACITY, MIN_RIDERS, PAGE_PATH, TABLE, TIERS, type Tier } from '@/lib/sleep-ride-2027'

// ============================================================
// מחנה Sleep & Ride — הנרשמים (שולם / לא השלים תשלום), אנשי קשר לחירום,
// אלרגיות וצרכים רפואיים, וייצוא ל-CSV לצוות המחנה.
// נתיב: app/admin/coordinator/sleep-ride-2027/page.tsx · טבלה: sleep_ride_2027_registrations
// ============================================================

type Reg = {
  id: string; created_at: string; status: 'pending' | 'paid' | 'cancelled'; is_test: boolean
  rider_first_name: string; rider_last_name: string; rider_age: string; rider_group: string | null; tier: Tier
  parent_name: string; parent_phone: string; parent_email: string; city: string
  emergency_name: string; emergency_phone: string; allergies: string; medical_notes: string
  photo_consent: boolean; amount: number; paid_at: string | null; document_number: string | null; whatsapp_consent: boolean
}

const STATUS: Record<Reg['status'], { label: string; color: string }> = {
  paid: { label: 'שולם', color: '#b5e853' },
  pending: { label: 'לא השלים תשלום', color: '#f5bf1a' },
  cancelled: { label: 'בוטל', color: '#7a8f7d' },
}
const fmt = (iso: string) => new Date(iso).toLocaleString('he-IL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })

export default function SleepRideAdminPage() {
  const user = useCoordinator()
  const [regs, setRegs] = useState<Reg[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<'paid' | 'pending' | 'all'>('paid')

  const load = useCallback(() => {
    supabase
      .from(TABLE)
      .select('id, created_at, status, is_test, rider_first_name, rider_last_name, rider_age, rider_group, tier, parent_name, parent_phone, parent_email, city, emergency_name, emergency_phone, allergies, medical_notes, photo_consent, amount, paid_at, document_number, whatsapp_consent')
      .order('created_at', { ascending: true })
      .then(({ data }) => { setRegs((data ?? []) as Reg[]); setLoading(false) })
  }, [])
  useEffect(() => { if (user) load() }, [user, load])

  const visible = useMemo(
    () => regs.filter((r) => !r.is_test && r.status !== 'cancelled' && (filter === 'all' || r.status === filter)),
    [regs, filter]
  )
  if (!user) return null

  const paid = regs.filter((r) => !r.is_test && r.status === 'paid')
  const byTier = (t: Tier) => paid.filter((r) => r.tier === t).length

  const csv = () => downloadCsv('sleep-and-ride-2027.csv',
    ['סטטוס', 'רוכב/ת', 'גיל', 'קבוצה', 'תעריף', 'הורה', 'טלפון הורה', 'מייל', 'יישוב', 'חירום', 'טלפון חירום', 'אלרגיות', 'רפואי', 'צילום', 'וואטסאפ', 'סכום', 'חשבונית'],
    visible.map((r) => [STATUS[r.status].label, `${r.rider_first_name} ${r.rider_last_name}`, r.rider_age, r.rider_group ?? '', TIERS[r.tier]?.label ?? r.tier,
      r.parent_name, r.parent_phone, r.parent_email, r.city, r.emergency_name, r.emergency_phone, r.allergies, r.medical_notes,
      r.photo_consent ? 'כן' : 'לא', r.whatsapp_consent ? 'כן' : 'לא', r.amount, r.document_number ?? '']))

  const card = { background: '#141716', border: '1px solid #252b27', borderRadius: 12, padding: 16 }

  return (
    <div dir="rtl" style={{ color: '#e8efe9', display: 'grid', gap: 16 }}>
      <div>
        <h1 style={{ fontSize: 22, fontWeight: 800, margin: 0 }}>🏕️ מחנה Sleep &amp; Ride</h1>
        <p style={{ color: '#7a8f7d', margin: '4px 0 0' }}>{CAMP_DATES} · <a href={PAGE_PATH} target="_blank" style={{ color: '#D4288A' }}>לעמוד המחנה</a></p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 10 }}>
        <div style={card}><div style={{ fontSize: 26, fontWeight: 800 }}>{paid.length}/{CAPACITY}</div><div style={{ color: '#7a8f7d' }}>שילמו (מינימום {MIN_RIDERS})</div></div>
        <div style={card}><div style={{ fontSize: 26, fontWeight: 800 }}>{byTier('member')}</div><div style={{ color: '#7a8f7d' }}>{TIERS.member.label}</div></div>
        <div style={card}><div style={{ fontSize: 26, fontWeight: 800 }}>{byTier('guest')}</div><div style={{ color: '#7a8f7d' }}>{TIERS.guest.label}</div></div>
        <div style={card}><div style={{ fontSize: 26, fontWeight: 800 }}>{paid.reduce((s, r) => s + Number(r.amount), 0).toLocaleString('he-IL')} ₪</div><div style={{ color: '#7a8f7d' }}>שולם</div></div>
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {(['paid', 'pending', 'all'] as const).map((f) => (
          <button key={f} onClick={() => setFilter(f)}
            style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #252b27', background: filter === f ? '#D4288A' : 'transparent', color: '#fff', fontWeight: 700 }}>
            {f === 'paid' ? 'שולם' : f === 'pending' ? 'לא השלים תשלום' : 'הכול'}
          </button>
        ))}
        <button onClick={csv} style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #252b27', background: 'transparent', color: '#fff' }}>⬇️ ייצוא ל-CSV</button>
      </div>

      {loading ? <p>טוען…</p> : visible.length === 0 ? <p style={{ color: '#7a8f7d' }}>אין נרשמים להצגה.</p> : (
        <div style={{ display: 'grid', gap: 10 }}>
          {visible.map((r) => (
            <div key={r.id} style={card}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                <strong>{r.rider_first_name} {r.rider_last_name} · גיל {r.rider_age}{r.rider_group ? ` · ${r.rider_group}` : ''}</strong>
                <span style={{ color: STATUS[r.status].color, fontWeight: 700 }}>{STATUS[r.status].label} · {TIERS[r.tier]?.label} · {r.amount} ₪</span>
              </div>
              <div style={{ color: '#b9c7bc', fontSize: 14, marginTop: 6, lineHeight: 1.8 }}>
                <div>הורה: {r.parent_name} · <a href={`tel:${r.parent_phone}`} style={{ color: '#fff' }}>{r.parent_phone}</a> · {r.parent_email} · {r.city}</div>
                <div>חירום: {r.emergency_name} · <a href={`tel:${r.emergency_phone}`} style={{ color: '#fff' }}>{r.emergency_phone}</a></div>
                <div>אלרגיות: {r.allergies} · רפואי: {r.medical_notes}</div>
                <div>צילום: {r.photo_consent ? 'מאשר' : 'לא מאשר'} · וואטסאפ: {r.whatsapp_consent ? 'מאשר' : 'מייל בלבד'} · נרשם {fmt(r.created_at)}{r.document_number ? ` · חשבונית ${r.document_number}` : ''}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
