import { NextRequest, NextResponse } from 'next/server'
import { adminDb, requireCoordinator } from '@/lib/admin-api'
import { getStock } from '@/lib/tshirt-stock-server'

// ============================================================
// נתיב: app/api/admin/tshirt-stock/route.ts
// מלאי הביגוד בפאנל הניהול. רק רכז/אדמין מחובר.
// GET → המלאי הנוכחי. PUT { items: [{ product_slug, size, available }] }
// → קובע כמה אפשר למכור מעכשיו. מה שכבר נמכר לא נספר פעמיים.
// ============================================================

export const dynamic = 'force-dynamic'

const SIZES = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL']
const fail = (error: string, status: number) => NextResponse.json({ ok: false, error }, { status })

export async function GET(req: NextRequest) {
  const db = adminDb()
  if (!db) return fail('server_misconfigured', 500)
  const denied = await requireCoordinator(req, db)
  if (denied) return denied
  try {
    return NextResponse.json({ ok: true, stock: await getStock(db) }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    console.error(e)
    return fail('טעינת המלאי נכשלה', 500)
  }
}

export async function PUT(req: NextRequest) {
  const db = adminDb()
  if (!db) return fail('server_misconfigured', 500)
  const denied = await requireCoordinator(req, db)
  if (denied) return denied

  const body = await req.json().catch(() => null)
  const raw: unknown[] = Array.isArray(body?.items) ? body.items : []
  const items: { product_slug: string; size: string; available: number }[] = []
  for (const r of raw as { product_slug?: unknown; size?: unknown; available?: unknown }[]) {
    if (typeof r?.product_slug !== 'string' || !SIZES.includes(String(r.size))) return fail('מוצר או מידה לא תקינים', 400)
    if (typeof r.available !== 'number' || !Number.isInteger(r.available) || r.available < 0 || r.available > 9999)
      return fail('כמות חייבת להיות מספר שלם, 0 ומעלה', 400)
    items.push({ product_slug: r.product_slug, size: String(r.size), available: r.available })
  }
  if (items.length === 0) return fail('אין שינויים לשמירה', 400)

  const { error } = await db.rpc('tshirt_set_stock', { p_items: items })
  if (error) {
    console.error('[tshirt-stock] save failed:', error.message)
    return fail('שמירת המלאי נכשלה', 500)
  }
  try {
    return NextResponse.json({ ok: true, stock: await getStock(db) })
  } catch (e) {
    console.error(e)
    return fail('המלאי נשמר, אבל הטעינה מחדש נכשלה. רעננו את הדף', 500)
  }
}
