// app/api/tshirt-order/route.ts — קליטת הזמנת חולצות מ-/shop (טאב "חולצות").
//
// שונה מ-/api/shop-order: אין דרופשיפינג/ספק — החולצות שלנו, באיסוף עצמי
// מהמועדון או במשלוח עד הבית (דמי משלוח פעם אחת להזמנה).
//
// מוצר עם preorder_active נמכר בהזמנה מוקדמת, בלי מלאי. כל מוצר אחר נמכר
// מהמלאי: tshirt_place_order ב-DB בודקת, שומרת את החולצות ופותחת קישור תשלום
// אחד לכל ההזמנה, הכל או כלום. הלקוח עובר ישר לעמוד האשראי של iCredit; אם
// הוא לא נפתח, הוא מקבל את /pay/<code> ומשלם משם.
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { tshirtOrderHtml, sendEmail, BENNY_EMAIL, type TshirtLine } from '@/lib/tshirt-order-email'
import { HIDDEN_TSHIRT_SLUGS } from '@/lib/tshirt-hidden'
import { MAX_AMOUNT, MAX_DESCRIPTION, MAX_FIRST_NAME, MAX_LAST_NAME, payPath } from '@/lib/payment-links'
import { newCode, openIcreditPage } from '@/lib/payment-links-server'
import { HOLD_MINUTES } from '@/lib/tshirt-stock-server'

export const dynamic = 'force-dynamic'

const VALID_SIZES = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL']
const MAX_LINES = 20
const MAX_QTY = 30
const MAX_SHORT = 100
const MAX_PHONE = 30
const MAX_EMAIL = 200
const MAX_BACK_NAME = 40
const MAX_ADDRESS = 200

function clean(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null
  const s = v.trim().slice(0, max)
  return s.length ? s : null
}

type RawLine = { product_slug: string; size: string; back_name: string | null; quantity: number }

type ProductRow = {
  slug: string
  name: string
  requires_back_name: boolean
  preorder_price: number
  regular_price: number
  preorder_active: boolean
}

export async function POST(req: NextRequest) {
  // PREVIEW ONLY: never writes to the live database
  if (process.env.VERCEL_ENV !== 'development') return NextResponse.json({ error: 'preview' }, { status: 503 })
  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }

  const rawLines = Array.isArray(body.lines) ? body.lines : []
  const lines: RawLine[] = []
  for (const raw of rawLines.slice(0, MAX_LINES)) {
    if (typeof raw !== 'object' || raw === null) continue
    const r = raw as Record<string, unknown>
    const product_slug = clean(r.product_slug, 40)
    const size = clean(r.size, 10)
    const back_name = clean(r.back_name, MAX_BACK_NAME)
    const quantity = Math.floor(Number(r.quantity))
    if (!product_slug || !size || !VALID_SIZES.includes(size)) continue
    if (!Number.isFinite(quantity) || quantity < 1 || quantity > MAX_QTY) continue
    lines.push({ product_slug, size, back_name, quantity })
  }
  if (lines.length === 0) {
    return NextResponse.json({ error: 'no_items' }, { status: 400 })
  }

  const customer_name = clean(body.customer_name, MAX_SHORT)
  const customer_phone = clean(body.customer_phone, MAX_PHONE)
  const customer_email = clean(body.customer_email, MAX_EMAIL)
  if (!customer_name || !customer_phone || !customer_email) {
    return NextResponse.json({ error: 'missing_fields' }, { status: 400 })
  }
  const fulfillment = body.fulfillment === 'delivery' ? 'delivery' : 'pickup'
  const delivery_address = fulfillment === 'delivery' ? clean(body.delivery_address, MAX_ADDRESS) : null
  if (fulfillment === 'delivery' && !delivery_address) {
    return NextResponse.json({ error: 'missing_address' }, { status: 400 })
  }
  // קוד הפניה (שגריר) — רשות, בלי הנחה. נבדק מול הטבלה אחרי יצירת הלקוח.
  const rawReferral = clean(body.referral_code, 30)
  const referral_code_input = rawReferral ? rawReferral.toUpperCase().replace(/\s+/g, '') : null

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceKey) {
    return NextResponse.json({ error: 'server_misconfigured' }, { status: 500 })
  }
  const supabase = createClient(url, serviceKey)

  // אף פעם לא סומכים על מחיר/מצב-preorder שמגיע מהלקוח — שולפים מהמקור.
  const slugs = Array.from(new Set(lines.map((l) => l.product_slug)))
  const { data: products, error: productsError } = await supabase
    .from('tshirt_products')
    .select('slug, name, requires_back_name, preorder_price, regular_price, preorder_active, sizes')
    .in('slug', slugs)

  if (productsError || !products) {
    return NextResponse.json({ error: 'products_lookup_failed' }, { status: 500 })
  }
  if (slugs.some((s) => HIDDEN_TSHIRT_SLUGS.includes(s))) {
    return NextResponse.json({ error: 'unknown_product' }, { status: 400 })
  }
  const bySlug = new Map((products as (ProductRow & { sizes: string[] })[]).map((p) => [p.slug, p]))
  if (bySlug.size !== slugs.length) {
    return NextResponse.json({ error: 'unknown_product' }, { status: 400 })
  }

  let referral_code: string | null = null
  if (referral_code_input) {
    const { data: ref } = await supabase
      .from('tshirt_referral_codes')
      .select('code')
      .eq('code', referral_code_input)
      .eq('is_active', true)
      .maybeSingle()
    if (!ref) return NextResponse.json({ error: 'bad_referral' }, { status: 400 })
    referral_code = ref.code as string
  }

  // דמי המשלוח ומבצע הכובע נשלפים מההגדרות, לא מהלקוח
  const { data: settings } = await supabase
    .from('tshirt_shop_settings')
    .select('shipping_price, hat_promo_active, hat_promo_min_total, hat_promo_limit')
    .eq('id', true)
    .maybeSingle()
  const shipping_fee = fulfillment === 'delivery' ? Number(settings?.shipping_price ?? 25) : 0

  const orderRows: Array<{
    order_group: string
    product_slug: string
    product_name: string
    size: string
    back_name: string | null
    quantity: number
    unit_price: number
    is_preorder: boolean
    line_total: number
    customer_name: string
    customer_phone: string
    customer_email: string | null
    fulfillment: string
    delivery_address: string | null
    shipping_fee: number
    referral_code: string | null
    from_stock: boolean
  }> = []
  const emailLines: TshirtLine[] = []
  let total = 0

  for (const line of lines) {
    const product = bySlug.get(line.product_slug)!
    if (!product.sizes.includes(line.size)) {
      return NextResponse.json({ error: 'bad_size' }, { status: 400 })
    }
    if (product.requires_back_name && !line.back_name) {
      return NextResponse.json({ error: 'missing_back_name' }, { status: 400 })
    }
    const is_preorder = product.preorder_active
    const unit_price = Number(is_preorder ? product.preorder_price : product.regular_price)
    const line_total = unit_price * line.quantity
    total += line_total
    const back_name = product.requires_back_name ? line.back_name : null
    orderRows.push({
      order_group: '', // מולא אחרי שנקבע groupKey
      product_slug: product.slug,
      product_name: product.name,
      size: line.size,
      back_name,
      quantity: line.quantity,
      unit_price,
      is_preorder,
      line_total,
      customer_name,
      customer_phone,
      customer_email,
      fulfillment,
      delivery_address,
      shipping_fee,
      referral_code,
      from_stock: !is_preorder,
    })
    emailLines.push({
      product_name: product.name,
      size: line.size,
      back_name,
      quantity: line.quantity,
      unit_price,
      is_preorder,
      line_total,
    })
  }

  // זכאות לכובע: סכום הפריטים (בלי משלוח) מעל הסף. הכובע ניתן בפועל רק
  // ל-X הראשונים ששילמו — זה נקבע בעמוד הניהול, כאן רק מודיעים ללקוח.
  const itemsTotal = total
  const hatEligible =
    !!settings?.hat_promo_active && itemsTotal >= Number(settings?.hat_promo_min_total ?? 400)
  const hatLimit = Number(settings?.hat_promo_limit ?? 30)
  total += shipping_fee

  const groupKey = `${customer_phone}-${Date.now()}`
  for (const row of orderRows) row.order_group = groupKey

  if (total > MAX_AMOUNT) return NextResponse.json({ error: 'order_too_large' }, { status: 400 })
  const code = newCode()
  const description = `ביגוד טבע בייק: ${orderRows.map((r) => `${r.product_name} ${r.size}${r.quantity > 1 ? ` ×${r.quantity}` : ''}`).join(', ')}`
  const { data: placed, error: placeError } = await supabase.rpc('tshirt_place_order', {
    p_lines: orderRows,
    p_code: code,
    p_amount: total,
    p_description: description.length > MAX_DESCRIPTION ? `${description.slice(0, MAX_DESCRIPTION - 1)}…` : description,
    p_hold_minutes: HOLD_MINUTES,
  })
  if (placeError || !placed) {
    console.error('tshirt-order insert failed:', placeError?.message)
    return NextResponse.json({ error: 'insert_failed' }, { status: 500 })
  }
  if (!placed.ok) return NextResponse.json({ error: 'out_of_stock', short: placed.short }, { status: 409 })

  const orderId = placed.order_id as string
  const payLink = `${req.nextUrl.origin}${payPath(code)}`

  // ישר לעמוד האשראי. שם בלי משפחה או ארוך מדי ל-iCredit: הלקוח משלים בעמוד /pay.
  const [first, ...rest] = customer_name.split(/\s+/)
  const last = rest.join(' ')
  const phone = customer_phone.replace(/[^\d+]/g, '')
  let payUrl = payLink
  if (last && first.length <= MAX_FIRST_NAME && last.length <= MAX_LAST_NAME && phone.length >= 9 && phone.length <= 15) {
    const opened = await openIcreditPage(
      { id: placed.link_id as string, code, amount: total, description },
      { first, last, email: customer_email.toLowerCase(), phone },
      req.nextUrl.origin,
    )
    if ('payUrl' in opened) payUrl = opened.payUrl
  }

  // התראה פנימית לבני — תמיד.
  await sendEmail(
    BENNY_EMAIL,
    undefined,
    `הזמנת חולצה חדשה — ${customer_name}`,
    tshirtOrderHtml(orderId, {
      lines: emailLines,
      customer_name,
      customer_phone,
      total,
      fulfillment,
      delivery_address,
      shipping_fee,
      payLink,
      referral_code,
      hatEligible,
      hatLimit,
      internalNote: 'הזמנה חדשה, הלקוח הועבר לתשלום באשראי. אחרי התשלום היא תסומן "שולם" לבד ויגיע מייל נוסף.',
    })
  )

  // אישור ללקוח — רק אם השאיר אימייל, עם עותק (CC) לבני.
  if (customer_email) {
    await sendEmail(
      customer_email,
      BENNY_EMAIL,
      `אישור הזמנת חולצות #${orderId.slice(0, 8)} — טבע בייק`,
      tshirtOrderHtml(orderId, {
        lines: emailLines, customer_name, customer_phone, total, fulfillment, delivery_address, shipping_fee,
        payLink, referral_code, hatEligible, hatLimit, forCustomer: true,
      })
    )
  }

  return NextResponse.json({ ok: true, id: orderId, total, payUrl, hatEligible })
}
