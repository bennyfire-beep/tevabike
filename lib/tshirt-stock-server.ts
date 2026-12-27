// lib/tshirt-stock-server.ts — מלאי הביגוד בצד השרת (service role).
// הלוגיקה עצמה (נעילה, בדיקה, שמירת מקום) נמצאת בפונקציות ב-DB:
// supabase/migrations/20261227_tshirt_stock_icredit.sql
import type { AdminDb } from '@/lib/admin-api'

// כמה זמן הזמנה שלא שולמה שומרת את החולצות, לפני שהן חוזרות למכירה
export const HOLD_MINUTES = 60

export type StockRow = { product_slug: string; size: string; available: number; sold: number; held: number }

export async function getStock(db: AdminDb): Promise<StockRow[]> {
  const { data, error } = await db.rpc('tshirt_stock_status')
  if (error) throw new Error(`[tshirt-stock] read failed: ${error.message}`)
  return (data ?? []) as StockRow[]
}

/** מוצרים שסגורים להזמנות (on_sale כבוי). המלאי שלהם יכול כבר להיות מוזן. */
export async function closedProducts(db: AdminDb): Promise<string[]> {
  const { data, error } = await db.from('tshirt_products').select('slug').eq('on_sale', false)
  if (error) throw new Error(`[tshirt-stock] reading closed products failed: ${error.message}`)
  return (data ?? []).map((p) => p.slug as string)
}

/** false רק אם המלאי נגמר בינתיים. קישור תשלום שאינו הזמנת ביגוד מחזיר true. */
export async function renewClothingHold(db: AdminDb, linkId: string): Promise<boolean> {
  const { data, error } = await db.rpc('tshirt_renew_hold', { p_link: linkId, p_hold_minutes: HOLD_MINUTES })
  if (error) {
    // תקלה כאן לא חוסמת תשלום בקישורים רגילים; מכירה מעבר למלאי מגיעה לבני במייל (ראו api/pay/ipn)
    console.error('[tshirt-stock] hold renewal failed:', error.message)
    return true
  }
  return data !== false
}

export type InvoiceItem = { UnitPrice: number; Quantity: number; Description: string }

/** שורות החשבונית של הזמנת ביגוד. null אם זה קישור רגיל, או אם הסכום לא תואם. */
export async function clothingInvoiceItems(
  db: AdminDb, link: { id: string; amount: number },
): Promise<InvoiceItem[] | null> {
  const { data, error } = await db
    .from('tshirt_orders')
    .select('product_name, size, quantity, unit_price, shipping_fee')
    .eq('payment_link_id', link.id)
  if (error || !data?.length) return null
  const items: InvoiceItem[] = data.map((r) => ({
    UnitPrice: Number(r.unit_price), Quantity: r.quantity, Description: `${r.product_name}, מידה ${r.size}`,
  }))
  // דמי המשלוח נשמרים על כל שורה, אבל נגבים פעם אחת להזמנה
  const shipping = Number(data[0].shipping_fee) || 0
  if (shipping > 0) items.push({ UnitPrice: shipping, Quantity: 1, Description: 'משלוח עד הבית' })
  const sum = items.reduce((t, i) => t + i.UnitPrice * i.Quantity, 0)
  return Math.abs(sum - link.amount) < 0.005 ? items : null
}

/**
 * תשלום אומת ב-iCredit: מסמן את הזמנת הביגוד של הקישור כשולמה.
 * מחזיר שורות למייל של בני: מה הוזמן, ומה דורש טיפול. מערך ריק = לא הזמנת ביגוד.
 */
export async function markClothingPaid(db: AdminDb, linkId: string): Promise<[string, string][]> {
  const { data, error } = await db
    .from('tshirt_orders')
    .select('product_slug, product_name, size, quantity, fulfillment, delivery_address, from_stock, payment_status, cancelled_at')
    .eq('payment_link_id', linkId)
  if (error) {
    console.error('[tshirt-stock] reading the paid order failed:', error.message)
    return []
  }
  if (!data?.length) return []

  const rows: [string, string][] = data.map((r) => ['פריט', `${r.product_name}, מידה ${r.size} × ${r.quantity}`])
  rows.push(['קבלה', data[0].fulfillment === 'delivery' ? `משלוח: ${data[0].delivery_address ?? ''}` : 'איסוף עצמי מהמועדון'])
  if (data[0].cancelled_at) rows.push(['⚠️ שימו לב', 'ההזמנה בוטלה לפני התשלום. צריך לזכות את הלקוח ב-iCredit או לשחזר אותה'])
  if (data.some((r) => r.payment_status === 'confirmed'))
    rows.push(['⚠️ שימו לב', 'ההזמנה כבר סומנה כשולמה ידנית לפני התשלום באשראי. ייתכן תשלום כפול'])

  const { error: upErr } = await db
    .from('tshirt_orders')
    .update({ payment_status: 'confirmed', paid_at: new Date().toISOString() })
    .eq('payment_link_id', linkId)
    .neq('payment_status', 'confirmed')
  if (upErr) {
    console.error('[tshirt-stock] marking the order paid failed:', upErr.message)
    rows.push(['⚠️ שימו לב', 'ההזמנה לא סומנה כשולמה במערכת. צריך לסמן אותה ידנית ב"הזמנות ביגוד"'])
    return rows
  }

  // שילמו אחרי שהמקום השמור פג ומישהו אחר קנה: הכסף נגבה, אז רק מתריעים
  if (data.some((r) => r.from_stock)) {
    try {
      const over = (await getStock(db)).filter(
        (s) => s.available < 0 && data.some((r) => r.from_stock && r.product_slug === s.product_slug && r.size === s.size),
      )
      for (const s of over) rows.push(['⚠️ חסר במלאי', `מידה ${s.size}: נמכרו ${-s.available} יותר ממה שיש`])
    } catch (e) {
      console.error(e)
    }
  }
  return rows
}
