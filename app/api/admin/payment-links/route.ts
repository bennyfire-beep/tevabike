import { NextRequest, NextResponse } from 'next/server'
import { adminDb, requireCoordinator } from '@/lib/admin-api'
import { MAX_AMOUNT, MAX_DESCRIPTION, MIN_AMOUNT, TABLE, parseAmount } from '@/lib/payment-links'
import { newCode } from '@/lib/payment-links-server'

// ============================================================
// נתיב: app/api/admin/payment-links/route.ts
// קישורי תשלום בסכום חופשי. רק רכז/אדמין מחובר.
// GET   → הקישורים האחרונים
// POST  → יוצר קישור { amount, description, customer_name?, customer_phone? }
// PATCH → מבטל קישור שעוד לא שולם { id }
// ============================================================

export const dynamic = 'force-dynamic'

const COLUMNS = 'id, code, created_at, amount, description, status, customer_name, customer_phone, customer_email, paid_at, document_number, document_url'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const fail = (error: string, status: number) => NextResponse.json({ ok: false, error }, { status })
const str = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max)

export async function GET(req: NextRequest) {
  const db = adminDb()
  if (!db) return fail('server_misconfigured', 500)
  const denied = await requireCoordinator(req, db)
  if (denied) return denied
  const { data, error } = await db.from(TABLE).select(COLUMNS).order('created_at', { ascending: false }).limit(200)
  if (error) {
    console.error('[payment-links] list failed:', error.message)
    return fail('טעינת הקישורים נכשלה', 500)
  }
  return NextResponse.json({ ok: true, links: data }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(req: NextRequest) {
  const db = adminDb()
  if (!db) return fail('server_misconfigured', 500)
  const denied = await requireCoordinator(req, db)
  if (denied) return denied

  const body = await req.json().catch(() => null)
  if (!body) return fail('בקשה לא תקינה', 400)
  const amount = parseAmount(body.amount)
  if (amount === null) return fail(`סכום לא תקין (${MIN_AMOUNT} עד ${MAX_AMOUNT.toLocaleString('he-IL')} ₪, עד שתי ספרות אחרי הנקודה)`, 400)
  const description = str(body.description, MAX_DESCRIPTION)
  if (!description) return fail('יש לכתוב עבור מה התשלום. זה מה שיופיע בחשבונית', 400)

  const { data, error } = await db
    .from(TABLE)
    .insert({
      code: newCode(), amount, description,
      customer_name: str(body.customer_name, 50) || null,
      customer_phone: str(body.customer_phone, 20) || null,
    })
    .select(COLUMNS)
    .single()
  if (error) {
    console.error('[payment-links] insert failed:', error.message)
    return fail('יצירת הקישור נכשלה', 500)
  }
  return NextResponse.json({ ok: true, link: data })
}

export async function PATCH(req: NextRequest) {
  const db = adminDb()
  if (!db) return fail('server_misconfigured', 500)
  const denied = await requireCoordinator(req, db)
  if (denied) return denied

  const body = await req.json().catch(() => null)
  if (!UUID.test(String(body?.id ?? ''))) return fail('מזהה לא תקין', 400)
  // Only an open link: a paid one must never turn into 'cancelled'.
  const { data, error } = await db.from(TABLE).update({ status: 'cancelled' }).eq('id', body.id).eq('status', 'open').select('id')
  if (error) {
    console.error('[payment-links] cancel failed:', error.message)
    return fail('הביטול נכשל', 500)
  }
  if (!data?.length) return fail('הקישור כבר שולם או בוטל', 409)
  return NextResponse.json({ ok: true })
}
