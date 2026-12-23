import { NextRequest, NextResponse } from 'next/server'
import { adminDb, requireCoordinator } from '@/lib/admin-api'

// ============================================================
// נתיב: app/api/admin/gift-cards/route.ts — רכז/אדמין בלבד
// GET   → כל הכרטיסים ששולמו, עם המימושים
// POST  → מימוש (סכום חיובי) או החזרה ליתרה (סכום שלילי)
// PATCH → ביטול כרטיס שלא מומש. הזיכוי עצמו נעשה ב-iCredit.
// ============================================================

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const fail = (error: string, status: number) => NextResponse.json({ ok: false, error }, { status })

const REASONS: Record<string, string> = {
  card_not_active: 'הכרטיס לא פעיל',
  card_expired: 'תוקף הכרטיס פג',
  over_balance: 'הסכום גבוה מהיתרה בכרטיס',
  over_amount: 'אי אפשר להחזיר יותר ממה שמומש',
  card_used: 'הכרטיס כבר מומש חלקית ואי אפשר לבטל אותו',
}
function refused(message: string) {
  if (REASONS[message]) return fail(REASONS[message], 409)
  console.error('[gift-cards] failed:', message)
  return fail('הפעולה נכשלה', 500)
}

export async function GET(req: NextRequest) {
  const db = adminDb()
  if (!db) return fail('server_misconfigured', 500)
  const denied = await requireCoordinator(req, db)
  if (denied) return denied

  const { data, error } = await db
    .from('gift_cards')
    .select('id, code, created_at, amount, status, buyer_name, buyer_email, buyer_phone, recipient_name, from_name, message, paid_at, expires_at, document_number, document_url, gift_card_redemptions(id, created_at, amount, note)')
    .neq('status', 'pending')
    .order('paid_at', { ascending: false })
    .limit(1000)
  if (error) {
    console.error('[gift-cards] read failed:', error.message)
    return fail('טעינת הכרטיסים נכשלה', 500)
  }
  return NextResponse.json({ ok: true, cards: data })
}

export async function POST(req: NextRequest) {
  const db = adminDb()
  if (!db) return fail('server_misconfigured', 500)
  const denied = await requireCoordinator(req, db)
  if (denied) return denied

  const body = await req.json().catch(() => null)
  const id = String(body?.id ?? '')
  const amount = Number(body?.amount)
  const note = String(body?.note ?? '').trim()
  if (!UUID.test(id)) return fail('מזהה לא תקין', 400)
  if (!Number.isFinite(amount) || amount === 0 || Math.round(amount * 100) / 100 !== amount) return fail('סכום לא תקין', 400)
  if (!note || note.length > 200) return fail('יש לכתוב על מה מומש הכרטיס', 400)

  const { error } = await db.rpc('redeem_gift_card', { p_card: id, p_amount: amount, p_note: note })
  return error ? refused(error.message) : NextResponse.json({ ok: true })
}

export async function PATCH(req: NextRequest) {
  const db = adminDb()
  if (!db) return fail('server_misconfigured', 500)
  const denied = await requireCoordinator(req, db)
  if (denied) return denied

  const body = await req.json().catch(() => null)
  const id = String(body?.id ?? '')
  if (!UUID.test(id)) return fail('מזהה לא תקין', 400)
  const { error } = await db.rpc('cancel_gift_card', { p_card: id })
  return error ? refused(error.message) : NextResponse.json({ ok: true })
}
