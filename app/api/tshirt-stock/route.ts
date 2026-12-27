import { NextResponse } from 'next/server'
import { adminDb } from '@/lib/admin-api'
import { closedProducts, getStock } from '@/lib/tshirt-stock-server'

// כמה יחידות אפשר להזמין מכל דגם ומידה: { stock: { short: { M: 3, L: 0 } } }.
// ציבורי, מספרים בלבד. דגם שלא מופיע עוד לא קיבל מלאי, או סגור להזמנות (on_sale):
// בחנות שניהם מוצגים "בקרוב במלאי".

export const dynamic = 'force-dynamic'

export async function GET() {
  const db = adminDb()
  if (!db) return NextResponse.json({ error: 'server_misconfigured' }, { status: 500 })
  try {
    const stock: Record<string, Record<string, number>> = {}
    const [rows, closed] = await Promise.all([getStock(db), closedProducts(db)])
    for (const r of rows) {
      if (closed.includes(r.product_slug)) continue
      const sizes = stock[r.product_slug] ?? {}
      sizes[r.size] = Math.max(r.available, 0)
      stock[r.product_slug] = sizes
    }
    return NextResponse.json({ stock }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    console.error(e)
    return NextResponse.json({ error: 'stock_unavailable' }, { status: 500 })
  }
}
