import { NextRequest, NextResponse } from 'next/server'
import { requireCoordinator, whatsappServiceClient } from '@/lib/whatsapp-server'
import { isBenny, isSalaryAdmin } from '@/lib/salary-access'
import { AGREEMENT_VERSION, EMPLOYER_NAME, agreementText, offerText, parseTerms, parseTiers, validYmd, type AgreementTerms } from '@/lib/employment-agreement'
import { notMigrated, signatureBytes, signatureUrl, storeSignature } from '@/lib/agreement-server'

// Benny's side of the employment agreements. Both salary admins can look; only
// Benny can write, because every write here is his signature or withdraws it.

export const dynamic = 'force-dynamic'

const bad = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status })

async function auth(req: NextRequest) {
  const db = whatsappServiceClient()
  if (!db) return { ok: false as const, response: bad('השרת לא מוגדר נכון', 500) }
  const res = await requireCoordinator(req, db)
  if (!res.ok) return { ok: false as const, response: res.response }
  if (!isSalaryAdmin(res.caller.email)) return { ok: false as const, response: bad('אין הרשאה', 403) }
  return { ok: true as const, db, caller: res.caller }
}

export async function GET(req: NextRequest) {
  const a = await auth(req)
  if (!a.ok) return a.response
  const { db, caller } = a

  // One document, as text, with both signatures.
  const doc = req.nextUrl.searchParams.get('doc')
  if (doc) {
    const isOffer = req.nextUrl.searchParams.get('kind') === 'offer'
    const { data: row, error } = await db.from(isOffer ? 'activity_offers' : 'employment_agreements')
      .select('*, admin_roles(name)').eq('id', doc).maybeSingle()
    if (error || !row) return bad('המסמך לא נמצא', 404)
    const text = row.contract_text ?? (isOffer
      ? offerText({ ...row, employee_name: row.admin_roles?.name ?? '', amount: row.amount == null ? null : Number(row.amount) })
      : agreementText(row.terms as AgreementTerms))
    return NextResponse.json({
      ok: true, text, hash: row.contract_hash, ip: row.signer_ip,
      employer: { name: row.employer_signed_name, at: row.employer_signed_at, url: await signatureUrl(db, row.employer_signature_path) },
      employee: { name: row.signed_name, at: row.signed_at, url: await signatureUrl(db, row.signature_path) },
    }, { headers: { 'Cache-Control': 'no-store' } })
  }

  const [roles, pay, agreements, offers] = await Promise.all([
    db.from('admin_roles').select('id, name, role, branch, active').in('role', ['instructor', 'coordinator']).order('name'),
    db.from('staff_pay').select('admin_role_id, hourly_rate, monthly_base, rate_per_lesson, travel_type, travel_rate, lesson_pay_model, attendance_rate_low, attendance_rate_mid, attendance_rate_high, attendance_threshold, attendance_threshold_2'),
    db.from('employment_agreements').select('id, admin_role_id, version, status, terms, employee_note, signed_at').order('version', { ascending: false }),
    db.from('activity_offers').select('id, admin_role_id, title, details, start_date, end_date, amount, price_tiers, rider_count, status, employee_note, signed_at').order('start_date', { ascending: false }).limit(300),
  ])
  if (notMigrated(agreements.error)) return bad('הטבלאות של ההסכמים עוד לא הוקמו במסד הנתונים', 503)
  const err = roles.error ?? pay.error ?? agreements.error ?? offers.error
  if (err) { console.error('[admin/agreements] GET', err.message); return bad('שגיאה בטעינה', 500) }

  // A special activity reported by the hour on the same days as a signed price
  // may be the same work, paid twice. Shown to Benny, never dropped silently.
  const signed = (offers.data ?? []).filter((o) => o.status === 'signed')
  const overlaps: Record<string, string[]> = {}
  if (signed.length) {
    const { data: sessions, error: sErr } = await db.from('class_sessions')
      .select('activity_name, class_name, session_date, instructor_id, instructor_ids')
      .eq('type', 'special').or('is_gefen.is.null,is_gefen.eq.false')
      .gte('session_date', signed.map((o) => o.start_date).sort()[0])
      .lte('session_date', signed.map((o) => o.end_date).sort().at(-1))
    if (sErr) { console.error('[admin/agreements] overlaps', sErr.message); return bad('שגיאה בטעינה', 500) }
    for (const o of signed) {
      const hits = (sessions ?? []).filter((s) => s.session_date >= o.start_date && s.session_date <= o.end_date
        && (s.instructor_id === o.admin_role_id || ((s.instructor_ids ?? []) as string[]).includes(o.admin_role_id)))
      if (hits.length) overlaps[o.id] = hits.map((s) => `${s.activity_name ?? s.class_name} (${s.session_date})`)
    }
  }

  return NextResponse.json({
    ok: true, canSign: isBenny(caller.email),
    roles: roles.data, pay: pay.data, agreements: agreements.data, overlaps,
    offers: (offers.data ?? []).map((o) => ({ ...o, amount: o.amount == null ? null : Number(o.amount) })),
  }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(req: NextRequest) {
  const a = await auth(req)
  if (!a.ok) return a.response
  const { db, caller } = a
  if (!isBenny(caller.email)) return bad('רק בני יכול לשלוח ולחתום על הסכמים', 403)

  let body: Record<string, unknown>
  try { body = await req.json() } catch { return bad('בקשה לא תקינה') }
  const now = new Date().toISOString()

  try {
    if (body.action === 'save_agreement' || body.action === 'send_agreement') {
      const send = body.action === 'send_agreement'
      const parsed = parseTerms(body.terms)
      if (!parsed.ok) return bad(parsed.error)
      const sig = send ? signatureBytes(body.signature) : null
      if (send && !sig) return bad('חסרה החתימה שלך')

      const roleId = String(body.admin_role_id ?? '')
      const { data: role } = await db.from('admin_roles').select('id').eq('id', roleId).maybeSingle()
      if (!role) return bad('העובד לא נמצא', 404)

      const { data: versions, error: vErr } = await db.from('employment_agreements')
        .select('id, version, status').eq('admin_role_id', roleId).order('version', { ascending: false }).limit(1)
      if (vErr) throw vErr
      const latest = versions?.[0]
      const fields = {
        terms: parsed.terms, template_version: AGREEMENT_VERSION, status: send ? 'sent' : 'draft',
        ...(sig ? {
          employer_signed_name: EMPLOYER_NAME, employer_signed_at: now,
          employer_signature_path: await storeSignature(db, `employer/${roleId}`, sig),
        } : {}),
      }

      if (latest?.status === 'draft') {
        const { data, error } = await db.from('employment_agreements').update(fields)
          .eq('id', latest.id).eq('status', 'draft').select('id')
        if (error) throw error
        if (!data?.length) return bad('ההסכם השתנה בינתיים. רעננו ונסו שוב.', 409)
      } else {
        // What was already sent is frozen: withdraw it and write a new version.
        // The status filter means a signature that lands in between is kept.
        if (latest && ['sent', 'changes_requested'].includes(latest.status)) {
          const { data, error } = await db.from('employment_agreements').update({ status: 'cancelled' })
            .eq('id', latest.id).in('status', ['sent', 'changes_requested']).select('id')
          if (error) throw error
          if (!data?.length) return bad('ההסכם השתנה בינתיים. רעננו ונסו שוב.', 409)
        }
        const { error } = await db.from('employment_agreements')
          .insert({ admin_role_id: roleId, version: (latest?.version ?? 0) + 1, ...fields })
        if (error) throw error
      }
      return NextResponse.json({ ok: true })
    }

    if (body.action === 'cancel_agreement') {
      const { data, error } = await db.from('employment_agreements').update({ status: 'cancelled' })
        .eq('id', String(body.id ?? '')).in('status', ['draft', 'sent', 'changes_requested']).select('id')
      if (error) throw error
      return data?.length ? NextResponse.json({ ok: true }) : bad('אי אפשר לבטל הסכם חתום', 409)
    }

    if (body.action === 'send_offers') {
      const title = String(body.title ?? '').trim().slice(0, 120)
      const details = String(body.details ?? '').trim().slice(0, 1000)
      const start_date = String(body.start_date ?? '')
      const end_date = String(body.end_date || body.start_date || '')
      const people = (Array.isArray(body.people) ? body.people : []) as { id?: unknown; amount?: unknown }[]
      if (title.length < 2) return bad('חסר שם הפעילות')
      if (!validYmd(start_date) || !validYmd(end_date) || end_date < start_date) return bad('התאריכים לא תקינים')
      if (!people.length || people.length > 30) return bad('יש לבחור לפחות עובד אחד')
      // One price table for everyone chosen, or a fixed sum per person.
      const price_tiers = body.price_tiers == null ? null : parseTiers(body.price_tiers)
      if (body.price_tiers != null && !price_tiers) return bad('טבלת המחירים לא תקינה. לכל שורה צריך מספר ילדים וסכום, בלי כפילויות.')
      const rows = people.map((p) => ({ id: String(p.id ?? ''), amount: price_tiers ? null : Math.round(Number(p.amount) * 100) / 100 }))
      if (rows.some((r) => r.amount !== null && !(r.amount > 0 && r.amount <= 100_000))) return bad('חסר סכום לאחד העובדים')
      if (new Set(rows.map((r) => r.id)).size !== rows.length) return bad('עובד נבחר פעמיים')
      const { data: found } = await db.from('admin_roles').select('id').in('id', rows.map((r) => r.id))
      if ((found ?? []).length !== rows.length) return bad('אחד העובדים לא נמצא', 404)
      const sig = signatureBytes(body.signature)
      if (!sig) return bad('חסרה החתימה שלך')
      const employer_signature_path = await storeSignature(db, 'employer/offers', sig)
      const { error } = await db.from('activity_offers').insert(rows.map((r) => ({
        admin_role_id: r.id, amount: r.amount, price_tiers, title, details, start_date, end_date,
        employer_signed_name: EMPLOYER_NAME, employer_signed_at: now, employer_signature_path,
      })))
      if (error) throw error
      return NextResponse.json({ ok: true })
    }

    // After the activity: how many took part decides which agreed price is paid.
    if (body.action === 'set_rider_count') {
      const count = Number(body.rider_count)
      if (body.rider_count === '' || !Number.isInteger(count) || count < 0 || count > 1000) return bad('מספר הילדים לא תקין')
      const { data, error } = await db.from('activity_offers').update({ rider_count: count })
        .eq('id', String(body.id ?? '')).eq('status', 'signed').not('price_tiers', 'is', null).select('id')
      if (error) throw error
      return data?.length ? NextResponse.json({ ok: true }) : bad('הפעילות לא נמצאה או שעוד לא נחתמה', 404)
    }

    if (body.action === 'cancel_offer') {
      const { data, error } = await db.from('activity_offers').update({ status: 'cancelled' })
        .eq('id', String(body.id ?? '')).in('status', ['sent', 'signed', 'declined']).select('id')
      if (error) throw error
      return data?.length ? NextResponse.json({ ok: true }) : bad('הפעילות לא נמצאה', 404)
    }

    return bad('פעולה לא מוכרת')
  } catch (e) {
    console.error('[admin/agreements] POST', e)
    return bad('השמירה נכשלה. נסו שוב.', 500)
  }
}
