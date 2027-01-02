// Buying from the shop through an AI assistant (lib/mcp-public.ts). The order
// itself is taken by the site's own order routes, so prices, stock, holds,
// emails and the invoice are the same as on /shop. Only the person pays.
import { NextRequest } from 'next/server'
import { POST as clothingRoute } from '@/app/api/tshirt-order/route'
import { POST as accessoriesRoute } from '@/app/api/shop-order/route'
import { adminDb, type AdminDb } from '@/lib/admin-api'
import { FULL_NAME_ERROR, splitFullName } from '@/lib/full-name'
import { TABLE as LINKS, payPath } from '@/lib/payment-links'
import { HELP_CONTACT } from '@/lib/register-bot'
import { PRODUCT_PRICES } from '@/lib/shop-order-payment'
import { FREE_SHIPPING_THRESHOLD, PRODUCTS, SHIPPING_COST } from '@/lib/shop-products'
import { SITE_URL } from '@/lib/site-public'
import { throttle } from '@/lib/throttle'
import { HIDDEN_TSHIRT_SLUGS } from '@/lib/tshirt-hidden'
import { HOLD_MINUTES, getStock } from '@/lib/tshirt-stock-server'

const TERMS = `${SITE_URL}/shop/terms`
const MAX_LINES = 8
// An open order holds real shirts, so an assistant takes only a few at a time.
const MAX_QTY = 5
const tooManyOrders = throttle(10, 10 * 60_000)

const BEFORE = 'Creates a real order and returns a payment link. Before calling: take sizes, options and prices from shop_catalog, show the person the full order, the shipping and the total, ' +
  `have them read the terms at ${TERMS}, and get their explicit approval. Never invent a detail. Never ask for card details: only the person pays, on the linked page.`
const CUSTOMER = {
  customer_name: { type: 'string', maxLength: 100, description: 'First and last name, for the invoice' },
  customer_phone: { type: 'string', maxLength: 30, description: 'Israeli mobile, e.g. 052-1234567' },
  customer_email: { type: 'string', maxLength: 200, description: 'For the confirmation and the invoice' },
}
const ACCEPTED = { type: 'boolean', description: 'True only after the person said they read and accept the terms' }
const ORDER = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }

export const SHOP_TOOLS = [
  {
    name: 'shop_catalog',
    title: 'החנות של טבע בייק',
    description: 'Everything on sale in the Teva Bike shop now: clothing (with sizes in stock) and bike accessories, with prices and shipping. Call it before ordering.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'order_clothing',
    title: 'הזמנת ביגוד',
    description: `Order Teva Bike clothing. ${BEFORE} The items are held for ${HOLD_MINUTES} minutes.`,
    inputSchema: {
      type: 'object',
      properties: {
        items: { type: 'array', minItems: 1, maxItems: MAX_LINES, items: {
          type: 'object',
          properties: { product: { type: 'string', description: 'product from shop_catalog' }, size: { type: 'string' }, quantity: { type: 'integer', minimum: 1, maximum: MAX_QTY } },
          required: ['product', 'size', 'quantity'], additionalProperties: false,
        } },
        ...CUSTOMER,
        fulfillment: { type: 'string', enum: ['pickup', 'delivery'], description: 'pickup from the club is free, delivery costs extra' },
        delivery_address: { type: 'string', maxLength: 200, description: 'delivery only: street, number and town' },
        terms_accepted: ACCEPTED,
      },
      required: ['items', 'customer_name', 'customer_phone', 'customer_email', 'fulfillment', 'terms_accepted'],
      additionalProperties: false,
    },
    annotations: ORDER,
  },
  {
    name: 'order_accessories',
    title: 'הזמנת אביזרים',
    description: `Order bike accessories, one of each product, delivery only. ${BEFORE}`,
    inputSchema: {
      type: 'object',
      properties: {
        items: { type: 'array', minItems: 1, maxItems: PRODUCTS.length, items: {
          type: 'object',
          properties: { product: { type: 'string', enum: PRODUCTS.map((p) => p.slug) }, option: { type: 'string', description: 'One of the options in shop_catalog' } },
          required: ['product', 'option'], additionalProperties: false,
        } },
        ...CUSTOMER,
        delivery_city: { type: 'string', maxLength: 150 },
        delivery_street: { type: 'string', maxLength: 150, description: 'Street and number' },
        terms_accepted: ACCEPTED,
      },
      required: ['items', 'customer_name', 'customer_phone', 'customer_email', 'delivery_city', 'delivery_street', 'terms_accepted'],
      additionalProperties: false,
    },
    annotations: ORDER,
  },
]

type Args = Record<string, unknown>
type Outcome = { ok: boolean; text: string }
const no = (text: string): Outcome => ({ ok: false, text })
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

function database() {
  const db = adminDb()
  if (!db) throw new Error('server_misconfigured')
  return db
}

export async function shopCatalog(): Promise<string> {
  const db = database()
  const [{ data: products, error }, { data: settings, error: settingsError }, stock] = await Promise.all([
    db.from('tshirt_products').select('slug, name, description, sizes, preorder_price, regular_price, preorder_active').eq('on_sale', true).neq('category', 'test').order('display_order'),
    db.from('tshirt_shop_settings').select('is_active, shipping_price').eq('id', true).maybeSingle(),
    getStock(db),
  ])
  if (error || settingsError) throw new Error((error ?? settingsError)!.message)
  const clothing = settings?.is_active === false ? [] : products!.filter((p) => !HIDDEN_TSHIRT_SLUGS.includes(p.slug)).map((p) => ({
    product: p.slug, name: p.name, description: p.description,
    price: Number(p.preorder_active ? p.preorder_price : p.regular_price), preorder: p.preorder_active || undefined,
    sizes: p.preorder_active ? p.sizes : (p.sizes as string[]).filter((size) => stock.some((s) => s.product_slug === p.slug && s.size === size && s.available > 0)),
  }))
  const accessories = PRODUCTS.map((p) => ({ product: p.slug, name: `${p.brand} ${p.name}`, spec: p.spec, price: PRODUCT_PRICES[p.slug], option_type: p.variantLabel, options: p.variants }))
  return JSON.stringify({
    prices: 'ILS, VAT included',
    clothing: { order_with: 'order_clothing', shipping: `איסוף עצמי מהמועדון ללא עלות, או משלוח עד הבית ב-${Number(settings?.shipping_price ?? 25)} ₪ להזמנה`, items: clothing },
    accessories: { order_with: 'order_accessories', shipping: `משלוח בלבד, ${SHIPPING_COST} ₪. חינם מעל ${FREE_SHIPPING_THRESHOLD} ₪`, items: accessories },
    page: `${SITE_URL}/shop`, terms: TERMS, questions: HELP_CONTACT,
  })
}

/** Checks both orders share. Returns what is wrong, or null. */
function customerProblem(args: Args): string | null {
  if (args.terms_accepted !== true) return `The person must read and accept the terms first: ${TERMS}`
  if (!splitFullName(str(args.customer_name))) return `customer_name: ${FULL_NAME_ERROR}`
  if (!/^(\+?972|0)5\d{8}$/.test(str(args.customer_phone).replace(/[\s()-]/g, ''))) return 'customer_phone: מספר נייד לא תקין'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str(args.customer_email))) return 'customer_email: כתובת המייל לא תקינה'
  return null
}

/**
 * The same person ordering the same things within the hold time gets the
 * link of the first order, so a retry by the assistant does not order twice.
 */
async function openOrder(db: AdminDb, table: 'tshirt_orders' | 'shop_orders', columns: string, args: Args, wanted: string[], address: string | null) {
  const { data, error } = await db.from(table).select(`payment_link_id, delivery_address, ${columns}`)
    .eq('customer_phone', str(args.customer_phone)).eq('customer_email', str(args.customer_email))
    .gte('created_at', new Date(Date.now() - HOLD_MINUTES * 60_000).toISOString()).not('payment_link_id', 'is', null)
  if (error) throw new Error(error.message)
  const orders = new Map<string, string[]>()
  for (const r of data as unknown as Array<Record<string, string | number | null>>) {
    if ((r.delivery_address ?? null) !== address) continue
    const id = String(r.payment_link_id)
    orders.set(id, [...(orders.get(id) ?? []), columns.split(', ').map((c) => r[c]).join('|')])
  }
  const key = [...wanted].sort().join('\n')
  const ids = [...orders].filter(([, lines]) => lines.sort().join('\n') === key).map(([id]) => id)
  if (!ids.length) return null
  const { data: link, error: linkError } = await db.from(LINKS).select('code, amount').in('id', ids).eq('status', 'open').limit(1).maybeSingle()
  if (linkError) throw new Error(linkError.message)
  return link ? done(Number(link.amount), `${SITE_URL}${payPath(link.code)}`) : null
}

const done = (total: number, url: string): Outcome => ({
  ok: true,
  text: `ההזמנה נקלטה ועוד לא שולמה. סך הכול ${total} ₪, כולל משלוח אם נבחר.\nלתשלום באשראי: ${url}\nהאדם עצמו צריך לפתוח את הקישור ולשלם. אחרי התשלום חשבונית מס קבלה נשלחת במייל.`,
})

const ERRORS: Record<string, string> = {
  out_of_stock: 'המידה או הכמות שביקשת לא במלאי. לבדוק שוב ב-shop_catalog',
  not_on_sale: 'המוצר לא נמכר כרגע',
  unknown_product: 'המוצר לא נמצא. לבדוק ב-shop_catalog',
  bad_size: 'המידה לא קיימת במוצר הזה',
  missing_address: 'חסרה כתובת למשלוח',
}

async function place(route: (req: NextRequest) => Promise<Response>, path: string, body: object): Promise<Outcome> {
  const res = await route(new NextRequest(`${SITE_URL}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }))
  const data = await res.json()
  if (res.ok && data.ok) return done(data.total, data.payUrl)
  return no(ERRORS[data.error] ?? `ההזמנה לא נקלטה. אפשר להזמין ב-${SITE_URL}/shop או לפנות: ${HELP_CONTACT}`)
}

const BUSY = `Too many orders right now. Contact: ${HELP_CONTACT}`
const customer = (args: Args) => ({ customer_name: str(args.customer_name), customer_phone: str(args.customer_phone), customer_email: str(args.customer_email) })
const itemsOf = (args: Args) => (Array.isArray(args.items) ? args.items : []).map((i) => (i && typeof i === 'object' ? i : {}) as Args)

export async function orderClothing(args: Args, ip: string): Promise<Outcome> {
  const problem = customerProblem(args)
  if (problem) return no(problem)
  const lines = itemsOf(args).map((i) => ({ product_slug: str(i.product), size: str(i.size).toUpperCase(), quantity: Number(i.quantity) }))
  if (!lines.length || lines.length > MAX_LINES) return no(`items: בין 1 ל-${MAX_LINES} שורות`)
  if (lines.some((l) => !Number.isInteger(l.quantity) || l.quantity < 1 || l.quantity > MAX_QTY)) return no(`quantity: בין 1 ל-${MAX_QTY}. להזמנה גדולה יותר: ${HELP_CONTACT}`)
  if (args.fulfillment !== 'pickup' && args.fulfillment !== 'delivery') return no('fulfillment: pickup or delivery')
  const address = args.fulfillment === 'delivery' ? str(args.delivery_address).slice(0, 200) : null
  if (address === '') return no(ERRORS.missing_address)

  const db = database()
  const { data: settings, error } = await db.from('tshirt_shop_settings').select('is_active').eq('id', true).maybeSingle()
  if (error) throw new Error(error.message)
  // The site route skips a line it cannot read. Here that would be a wrong order.
  const { data: products, error: productsError } = await db.from('tshirt_products').select('slug, sizes, requires_back_name').in('slug', lines.map((l) => l.product_slug)).eq('on_sale', true).neq('category', 'test')
  if (productsError) throw new Error(productsError.message)
  if (settings?.is_active === false) return no(ERRORS.not_on_sale)
  for (const l of lines) {
    const p = products!.find((x) => x.slug === l.product_slug)
    if (!p || p.requires_back_name || HIDDEN_TSHIRT_SLUGS.includes(p.slug)) return no(ERRORS.unknown_product)
    if (!p.sizes.includes(l.size)) return no(ERRORS.bad_size)
  }

  const before = await openOrder(db, 'tshirt_orders', 'product_slug, size, quantity', args, lines.map((l) => `${l.product_slug}|${l.size}|${l.quantity}`), address)
  if (before) return before
  if (tooManyOrders(ip)) return no(BUSY)
  return place(clothingRoute, '/api/tshirt-order', { ...customer(args), lines, fulfillment: args.fulfillment, delivery_address: address })
}

export async function orderAccessories(args: Args, ip: string): Promise<Outcome> {
  const problem = customerProblem(args)
  if (problem) return no(problem)
  const items: { product_slug: string; product_name: string; variant: string }[] = []
  for (const i of itemsOf(args)) {
    const p = PRODUCTS.find((x) => x.slug === i.product)
    if (!p) return no(ERRORS.unknown_product)
    if (!p.variants.includes(str(i.option))) return no(`${p.name}, ${p.variantLabel}: ${p.variants.join(', ')}`)
    if (items.some((x) => x.product_slug === p.slug)) return no(`אפשר להזמין אחד מכל מוצר. ליותר: ${HELP_CONTACT}`)
    items.push({ product_slug: p.slug, product_name: p.name, variant: str(i.option) })
  }
  if (!items.length) return no('items: צריך לבחור לפחות מוצר אחד')
  const city = str(args.delivery_city).slice(0, 150)
  const street = str(args.delivery_street).slice(0, 150)
  if (!city || !street) return no(ERRORS.missing_address)

  const before = await openOrder(database(), 'shop_orders', 'product_slug, color', args, items.map((i) => `${i.product_slug}|${i.variant}`), `${street}, ${city}`)
  if (before) return before
  if (tooManyOrders(ip)) return no(BUSY)
  return place(accessoriesRoute, '/api/shop-order', { ...customer(args), items, fulfillment: 'delivery', delivery_city: city, delivery_street: street })
}
