import { adminDb } from '@/lib/admin-api'
import { closedProducts, getStock } from '@/lib/tshirt-stock-server'

// The club's shirts on the home page: one linked card to the shop's clothing tab.
// Pictures, names and prices are the shop's own (tshirt_products), so a price
// changed there changes here too. A shirt that is closed or sold out drops off,
// and with none left the card is not shown. Pants are not advertised here.

const SHIRTS = ['short', 'long_plain', 'long_tvb_gradient']

// The shop's pictures carry a "FRONT VIEW" caption above the shirt and a shadow below
// it. For the pictures we know, the box shows only the shirt (sizes are % of the box).
// A new picture uploaded to the shop is shown whole.
const CROP: Record<string, { height: string; top: string }> = {
  '1790152375551-hhd9sz': { height: '143%', top: '-27%' },
  '1790152560512-ms4ewr': { height: '132%', top: '-28%' },
  '1790152473068-ex5nwl': { height: '143%', top: '-30%' },
}
const cropOf = (url: string) => Object.entries(CROP).find(([file]) => url.includes(file))?.[1]

type Shirt = { slug: string; name: string; image: string; price: number }

async function readShirts(): Promise<{ shirts: Shirt[]; shipping: number | null }> {
  const none = { shirts: [], shipping: null }
  const db = adminDb()
  if (!db) return none
  try {
    const [stock, closed, products, settings] = await Promise.all([
      getStock(db),
      closedProducts(db),
      db.from('tshirt_products').select('slug, name, image_urls, regular_price').in('slug', SHIRTS),
      db.from('tshirt_shop_settings').select('is_active, shipping_price').eq('id', true).maybeSingle(),
    ])
    if (products.error || settings.data?.is_active === false) return none
    const inStock = new Set(stock.filter((r) => r.available > 0).map((r) => r.product_slug))
    const shirts = (products.data ?? [])
      .filter((p) => inStock.has(p.slug) && !closed.includes(p.slug) && p.image_urls?.[0])
      .map((p) => ({ slug: p.slug, name: p.name, image: p.image_urls[0], price: Number(p.regular_price) }))
      .sort((a, b) => SHIRTS.indexOf(a.slug) - SHIRTS.indexOf(b.slug))
    const shipping = settings.data?.shipping_price
    return { shirts, shipping: shipping == null ? null : Number(shipping) }
  } catch (e) {
    console.error('shirts card', e)
    return none
  }
}

export default async function ShirtsCard() {
  const { shirts, shipping } = await readShirts()
  if (shirts.length === 0) return null

  return (
    <section className="bg-[#0C1814] px-5 pt-12">
      <a
        href="/shop?tab=tshirts"
        dir="rtl"
        className="block max-w-[960px] mx-auto rounded-[18px] overflow-hidden no-underline text-center bg-white text-[#0C1814] border-2 border-[#7B2CBF] shadow-[0_0_32px_#7B2CBF55] px-5 pt-7 pb-8 focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-[#D4288A]"
      >
        <div className="text-[#7B2CBF] text-[14px] font-extrabold tracking-wider mb-1.5">👕 חדש · מזמינים כאן באתר</div>
        <h2 className="m-0 mb-5 font-black text-[clamp(1.8rem,4.5vw,2.6rem)] text-[#7B2CBF]">החולצות של טבע בייק</h2>
        <div className="flex justify-center gap-3 sm:gap-6 mb-5">
          {shirts.map((s) => (
            <div key={s.slug} className="flex-1 min-w-0 max-w-[230px]">
              <div className="relative overflow-hidden aspect-[4/5]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={s.image}
                  alt={s.name}
                  loading="lazy"
                  className={cropOf(s.image) ? 'absolute left-1/2 -translate-x-1/2 w-auto max-w-none [clip-path:inset(0_4%)]' : 'w-full h-full object-contain'}
                  style={cropOf(s.image)}
                />
              </div>
              <div className="font-extrabold text-[14px] sm:text-[17px] leading-tight mt-2">{s.name}</div>
              <div className="font-black text-[18px] sm:text-[22px] text-[#7B2CBF]">{s.price} ₪</div>
            </div>
          ))}
        </div>
        <p className="m-0 mb-5 text-[15px] sm:text-[16px]">
          בוחרים דגם ומידה ומשלמים באשראי · איסוף עצמי מהמועדון ללא עלות
          {shipping ? `, או משלוח עד הבית ב-${shipping} ₪` : ''}
        </p>
        <span className="inline-block rounded-[10px] px-8 py-3.5 font-extrabold text-[16px] text-white bg-[#7B2CBF]">להזמנת חולצה ←</span>
      </a>
    </section>
  )
}
