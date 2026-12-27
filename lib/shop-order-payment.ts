// lib/shop-order-payment.ts — תשלום הזמנות האביזרים (/shop, shop_orders) ב-iCredit.
// כל הזמנה מקבלת שורה אחת ב-payment_links, כמו הזמנת ביגוד.
import type { AdminDb } from '@/lib/admin-api'
import type { InvoiceItem } from '@/lib/tshirt-stock-server'

// המחירים בשרת הם הקובעים. אותם מחירים מוצגים ב-app/shop/page.tsx
export const PRODUCT_PRICES: Record<string, number> = {
  'spank-spoon-35': 399,
  'spank-spike-33-grip': 139,
  'spank-spoon-pedals': 449,
  'ixs_carve_2_knee_guards': 550,
}

/** שורות החשבונית של הזמנת אביזרים. null אם זה קישור אחר, או אם הסכום לא תואם. */
export async function shopInvoiceItems(db: AdminDb, link: { id: string; amount: number }): Promise<InvoiceItem[] | null> {
  const { data, error } = await db
    .from('shop_orders')
    .select('product_slug, product_name, color, quantity, shipping_amount')
    .eq('payment_link_id', link.id)
  if (error || !data?.length) return null
  const items: InvoiceItem[] = data.map((r) => ({
    UnitPrice: PRODUCT_PRICES[r.product_slug] ?? 0,
    Quantity: r.quantity,
    Description: r.color ? `${r.product_name}, ${r.color}` : r.product_name,
  }))
  // המשלוח נשמר על כל שורה, אבל נגבה פעם אחת להזמנה
  const shipping = Number(data[0].shipping_amount) || 0
  if (shipping > 0) items.push({ UnitPrice: shipping, Quantity: 1, Description: 'משלוח' })
  const sum = items.reduce((t, i) => t + i.UnitPrice * i.Quantity, 0)
  return Math.abs(sum - link.amount) < 0.005 ? items : null
}

/**
 * תשלום אומת ב-iCredit: מסמן את הזמנת האביזרים כשולמה ומחזיר שורות למייל של בני.
 * לא שולח לפאן רייד: זה נשאר בלחיצה שלו ב"הזמנות חנות".
 */
export async function markShopOrderPaid(db: AdminDb, linkId: string): Promise<[string, string][]> {
  const { data, error } = await db
    .from('shop_orders')
    .select('product_name, color, quantity, delivery_address, payment_status')
    .eq('payment_link_id', linkId)
  if (error) {
    console.error('[shop-order] reading the paid order failed:', error.message)
    return []
  }
  if (!data?.length) return []

  const rows: [string, string][] = data.map((r) => ['פריט', `${r.product_name}${r.color ? `, ${r.color}` : ''} × ${r.quantity}`])
  rows.push(['משלוח', data[0].delivery_address ?? ''])
  if (data.some((r) => r.payment_status === 'confirmed'))
    rows.push(['⚠️ שימו לב', 'ההזמנה כבר סומנה כשולמה ידנית לפני התשלום באשראי. ייתכן תשלום כפול'])

  const { error: upErr } = await db
    .from('shop_orders')
    .update({ payment_status: 'confirmed' })
    .eq('payment_link_id', linkId)
    .neq('payment_status', 'confirmed')
  if (upErr) {
    console.error('[shop-order] marking the order paid failed:', upErr.message)
    rows.push(['⚠️ שימו לב', 'ההזמנה לא סומנה כשולמה במערכת. צריך לסמן אותה ידנית ב"הזמנות חנות"'])
  }
  rows.push(['מה עכשיו', 'לשלוח את ההזמנה לפאן רייד ממסך "הזמנות חנות"'])
  return rows
}
