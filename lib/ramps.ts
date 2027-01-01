// The ramps and obstacles sold on /ramps. Prices include VAT; delivery is extra.
// A price changed here changes the page, the WhatsApp message and the
// structured data. The PDF price list is separate and needs its own update.

/** Off: /ramps opens only by its direct link, without order buttons, and is
 *  hidden from search engines. On: it is linked from the site and takes orders. */
export const RAMPS_LIVE: boolean = false

export type RampOption = 'kit' | 'assembled'

export const OPTION_LABEL: Record<RampOption, string> = {
  kit: 'ערכה להרכבה',
  assembled: 'מורכב',
}

export type RampProduct = {
  slug: string
  name: string
  text: string
  size: string
  price: Record<RampOption, number>
  images: { src: string; width: number; height: number }[]
  guides: { label: string; href: string }[]
}

const img = (name: string, height: number) => ({ src: `/ramps/${name}.webp`, width: 900, height })
const PAIR = img('pair', 266)
const DOUBLE = img('double', 221)
const BRIDGE = img('bridge', 206)
const TEETER = img('teeter', 340)

const guide = (name: string, label: string) => ({ label, href: `/ramps/assembly-${name}.pdf` })
const RAMPS_GUIDE = guide('ramps', 'רמפות')
const ROLLER_GUIDE = guide('roller', 'רול')
const BRIDGE_GUIDE = guide('bridge', 'גשר')
const TEETER_GUIDE = guide('teeter', 'נדנדה')

export const RAMP_PRODUCTS: RampProduct[] = [
  { slug: 'single', name: 'רמפה אחת', text: 'קיקר עגול או נחיתה ישרה, לבחירה.', size: '120 × 40 ס"מ, גובה 35 ס"מ', price: { kit: 380, assembled: 420 }, images: [img('single', 517)], guides: [RAMPS_GUIDE] },
  { slug: 'pair', name: 'זוג רמפות', text: 'קיקר ונחיתה, מתחברות גב אל גב.', size: 'כל אחת 120 × 40 ס"מ, גובה 35 ס"מ', price: { kit: 760, assembled: 840 }, images: [PAIR], guides: [RAMPS_GUIDE] },
  { slug: 'roller', name: 'רול', text: 'גל אחד, מתפרק לשני חצאים.', size: '200 × 40 ס"מ, גובה 30 ס"מ', price: { kit: 690, assembled: 770 }, images: [img('roller', 295)], guides: [ROLLER_GUIDE] },
  { slug: 'double', name: 'רול כפול', text: 'שני גלים ברצף.', size: '400 × 40 ס"מ, גובה 30 ס"מ', price: { kit: 1390, assembled: 1540 }, images: [DOUBLE], guides: [ROLLER_GUIDE] },
  { slug: 'bridge', name: 'גשר', text: 'מתפרק לשלושה חלקים.', size: '300 × 30 ס"מ, גובה 20 ס"מ', price: { kit: 690, assembled: 770 }, images: [BRIDGE], guides: [BRIDGE_GUIDE] },
  { slug: 'teeter', name: 'נדנדה', text: 'קרש איזון על ציר.', size: '235 × 30 ס"מ, גובה הציר 23 ס"מ', price: { kit: 750, assembled: 830 }, images: [TEETER], guides: [TEETER_GUIDE] },
]

export const RAMP_SET: RampProduct = {
  slug: 'set', name: 'סט מלא', text: 'זוג רמפות, רול כפול, גשר ונדנדה.', size: '5 מתקנים למסלול שלם',
  price: { kit: 3190, assembled: 3540 },
  images: [PAIR, DOUBLE, BRIDGE, TEETER],
  guides: [RAMPS_GUIDE, ROLLER_GUIDE, BRIDGE_GUIDE, TEETER_GUIDE],
}

/** What the set saves against buying its parts one by one, for each option. */
export function setSaving(option: RampOption): number {
  const parts = RAMP_PRODUCTS.filter((p) => ['pair', 'double', 'bridge', 'teeter'].includes(p.slug))
  return parts.reduce((sum, p) => sum + p.price[option], 0) - RAMP_SET.price[option]
}

export const rampPrice = (n: number) => `${n.toLocaleString('en-US')} ₪`

const WHATSAPP = '972525708084'

export function rampOrderUrl(product: RampProduct, option: RampOption): string {
  const text = `היי, אשמח להזמין מהאתר: ${product.name}, ${OPTION_LABEL[option]}, ${rampPrice(product.price[option])}.`
  return `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(text)}`
}
