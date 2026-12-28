import { NextRequest, NextResponse } from 'next/server'
import { whatsappServiceClient } from '@/lib/whatsapp-server'
import { SALARY_ADMINS } from '@/lib/salary-access'
import { EMPLOYER_NAME, agreementText, offerText, validIsraeliId, type AgreementTerms, type EmployeeDetails } from '@/lib/employment-agreement'
import { contractHash, ilTime, notMigrated, sameName, sendMail, signatureBytes, signerOf, storeSignature } from '@/lib/agreement-server'

// The employee's own agreements and activity prices: read, comment, sign.
//
// Whose documents these are comes from the verified access token, never from
// the request. Every query below is limited to the caller's own admin_roles
// ids. Someone who is coordinator and instructor has two rows; both are theirs.

export const dynamic = 'force-dynamic'

const bad = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status })

/** Benny gets every signature, decline and comment. */
const OWNER = [SALARY_ADMINS[0]]

async function me(req: NextRequest) {
  const db = whatsappServiceClient()
  if (!db) return { ok: false as const, response: bad('השרת לא מוגדר נכון', 500) }
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim()
  const { data: u } = token ? await db.auth.getUser(token) : { data: null }
  if (!u?.user) return { ok: false as const, response: bad('לא מחובר', 401) }
  const { data: rows } = await db.from('admin_roles').select('id, name').eq('user_id', u.user.id)
  if (!rows?.length) return { ok: false as const, response: bad('המשתמש אינו מקושר לעובד', 403) }
  return {
    ok: true as const, db, email: u.user.email ?? '',
    ids: rows.map((r) => r.id as string),
    names: new Map(rows.map((r) => [r.id as string, String(r.name ?? '').trim()])),
  }
}

export async function GET(req: NextRequest) {
  const m = await me(req)
  if (!m.ok) return m.response
  const [agreements, offers] = await Promise.all([
    m.db.from('employment_agreements').select('id, version, status, terms, employee_note, signed_at, contract_text')
      .in('admin_role_id', m.ids).in('status', ['sent', 'changes_requested', 'signed']).order('version', { ascending: false }),
    m.db.from('activity_offers').select('id, admin_role_id, title, details, start_date, end_date, amount, price_tiers, status, signed_at, contract_text')
      .in('admin_role_id', m.ids).in('status', ['sent', 'signed']).order('start_date', { ascending: false }).limit(60),
  ])
  const err = agreements.error ?? offers.error
  if (notMigrated(err)) return NextResponse.json({ ok: true, agreements: [], offers: [] })
  if (err) {
    console.error('[my-agreements] GET', err.message)
    return bad('שגיאה בטעינת ההסכמים', 500)
  }
  return NextResponse.json({
    ok: true,
    agreements: agreements.data,
    offers: (offers.data ?? []).map(({ admin_role_id, contract_text, ...o }) => {
      const terms = { ...o, amount: o.amount == null ? null : Number(o.amount), employee_name: m.names.get(admin_role_id) ?? '' }
      return { ...terms, text: contract_text ?? offerText(terms) }
    }),
  }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(req: NextRequest) {
  const m = await me(req)
  if (!m.ok) return m.response
  const { db, ids } = m
  let body: Record<string, unknown>
  try { body = await req.json() } catch { return bad('בקשה לא תקינה') }
  const id = String(body.id ?? '')
  const now = new Date().toISOString()
  const gone = () => bad('המסמך השתנה או בוטל. רעננו את המסך.', 409)
  const copyTo = [...new Set([...OWNER, m.email].filter(Boolean))]

  try {
    if (body.action === 'note_agreement') {
      const note = String(body.note ?? '').trim().slice(0, 2000)
      if (note.length < 2) return bad('כתבו מה תרצו לשנות')
      const { data, error } = await db.from('employment_agreements')
        .update({ status: 'changes_requested', employee_note: note, employee_note_at: now })
        .eq('id', id).in('admin_role_id', ids).in('status', ['sent', 'changes_requested']).select('terms')
      if (error) throw error
      if (!data?.length) return gone()
      const name = (data[0].terms as AgreementTerms).employee_name
      await sendMail(OWNER, `הערות להסכם העסקה: ${name}`, `הערות של ${name} להסכם:\n\n${note}`)
      return NextResponse.json({ ok: true })
    }

    if (body.action === 'decline_offer') {
      const note = String(body.note ?? '').trim().slice(0, 1000)
      const { data, error } = await db.from('activity_offers')
        .update({ status: 'declined', employee_note: note || null })
        .eq('id', id).in('admin_role_id', ids).eq('status', 'sent').select('title, admin_role_id')
      if (error) throw error
      if (!data?.length) return gone()
      const name = m.names.get(data[0].admin_role_id) ?? ''
      await sendMail(OWNER, `לא אושר: ${data[0].title}, ${name}`, `הפעילות "${data[0].title}" לא אושרה על ידי ${name}.${note ? `\n\n${note}` : ''}`)
      return NextResponse.json({ ok: true })
    }

    if (body.action !== 'sign_agreement' && body.action !== 'sign_offer') return bad('פעולה לא מוכרת')

    const sig = signatureBytes(body.signature)
    const signed_name = String(body.signed_name ?? '').trim().slice(0, 80)
    if (body.agreed !== true) return bad('יש לסמן שקראתם ושהתנאים מקובלים עליכם')
    if (!sig) return bad('חסרה חתימה')
    const signer = signerOf(req)
    const signedLines = (employerAt: string) =>
      `\n\nנחתם דיגיטלית\nטבע בייק: ${EMPLOYER_NAME}, ${ilTime(employerAt)}\nהעובד: ${signed_name}, ${ilTime(now)}`

    if (body.action === 'sign_agreement') {
      const { data: row, error } = await db.from('employment_agreements')
        .select('id, admin_role_id, terms, employer_signed_at')
        .eq('id', id).in('admin_role_id', ids).in('status', ['sent', 'changes_requested']).maybeSingle()
      if (error) throw error
      if (!row) return gone()
      const terms = row.terms as AgreementTerms
      const d = (body.details ?? {}) as Record<string, unknown>
      const details: EmployeeDetails = {
        id_number: String(d.id_number ?? '').replace(/\D/g, '').slice(0, 9),
        address: String(d.address ?? '').trim().slice(0, 160),
        phone: String(d.phone ?? '').trim().slice(0, 20),
        other_occupation: String(d.other_occupation ?? '').trim().slice(0, 160) || 'אין',
      }
      if (!validIsraeliId(details.id_number)) return bad('מספר תעודת הזהות לא תקין')
      if (details.address.length < 4) return bad('חסרה כתובת')
      if (details.phone.replace(/\D/g, '').length < 9) return bad('מספר הטלפון לא תקין')
      if (!sameName(signed_name, terms.employee_name)) return bad(`יש לכתוב את השם כפי שהוא בהסכם: ${terms.employee_name}`)

      const text = agreementText(terms, details) + signedLines(row.employer_signed_at)
      const contract_hash = contractHash(text, [signed_name, now, signer.signer_ip], sig)
      const signature_path = await storeSignature(db, `employee/${row.admin_role_id}`, sig)
      const { data: done, error: upErr } = await db.from('employment_agreements').update({
        status: 'signed', employee_details: details, signed_name, signed_at: now, signature_path, ...signer, contract_text: text, contract_hash,
      }).eq('id', row.id).in('status', ['sent', 'changes_requested']).select('id')
      if (upErr) throw upErr
      if (!done?.length) return gone()
      await sendMail(copyTo, `הסכם העסקה חתום: ${terms.employee_name}`, 'ההסכם נחתם על ידי שני הצדדים. זה עותק מלא שלו.', text, contract_hash)
      return NextResponse.json({ ok: true })
    }

    const { data: o, error } = await db.from('activity_offers').select('*')
      .eq('id', id).in('admin_role_id', ids).eq('status', 'sent').maybeSingle()
    if (error) throw error
    if (!o) return gone()
    const name = m.names.get(o.admin_role_id) ?? ''
    if (!sameName(signed_name, name)) return bad(`יש לכתוב את השם המלא: ${name}`)
    const text = offerText({ ...o, employee_name: name, amount: o.amount == null ? null : Number(o.amount) }) + signedLines(o.employer_signed_at)
    const contract_hash = contractHash(text, [signed_name, now, signer.signer_ip], sig)
    const signature_path = await storeSignature(db, `employee/${o.admin_role_id}`, sig)
    const { data: done, error: upErr } = await db.from('activity_offers').update({
      status: 'signed', signed_name, signed_at: now, signature_path, ...signer, contract_text: text, contract_hash,
    }).eq('id', o.id).eq('status', 'sent').select('id')
    if (upErr) throw upErr
    if (!done?.length) return gone()
    await sendMail(copyTo, `נחתם: ${o.title}, ${name}`, 'התוספת נחתמה על ידי שני הצדדים. זה עותק מלא שלה.', text, contract_hash)
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('[my-agreements] POST', e)
    return bad('השמירה נכשלה. נסו שוב.', 500)
  }
}
