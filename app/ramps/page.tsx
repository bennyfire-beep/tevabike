// app/ramps/page.tsx — the ramps price list: every product as a kit or assembled,
// ordered on WhatsApp. Products and prices live in lib/ramps.ts.
import type { Metadata } from 'next'
import { RAMP_PRODUCTS, RAMP_SET, RAMPS_LIVE } from '@/lib/ramps'
import { SITE_URL, jsonLd } from '@/lib/site-public'
import RampCard from './RampCard'

const description = 'רמפות, רולים, גשר ונדנדה לאופניים מבירץ\' 18 מ"מ. ערכה להרכבה עצמית או מורכב.'

export const metadata: Metadata = {
  title: 'רמפות ומתקנים לאופניים | טבע בייק',
  description,
  alternates: { canonical: '/ramps' },
  robots: RAMPS_LIVE ? undefined : { index: false, follow: false },
  openGraph: { title: 'רמפות ומתקנים לאופניים | טבע בייק', description, images: ['/ramps/og.jpg'] },
}

const PRODUCTS_LD = {
  '@context': 'https://schema.org',
  '@graph': [...RAMP_PRODUCTS, RAMP_SET].map((p) => ({
    '@type': 'Product',
    name: p.name,
    description: `${p.text} ${p.size}. בירץ' 18 מ"מ, מגיע ללא צבע.`,
    image: `${SITE_URL}${p.images[0].src}`,
    offers: { '@type': 'AggregateOffer', priceCurrency: 'ILS', lowPrice: p.price.kit, highPrice: p.price.assembled, offerCount: 2, url: `${SITE_URL}/ramps` },
  })),
}

export default function RampsPage() {
  return (
    <main className="bg-[#F5F2EE] text-[#111C16]">
      {RAMPS_LIVE && <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(PRODUCTS_LD)} />}

      <header className="bg-[#152A1E] pb-12 pt-28 text-white">
        <div className="mx-auto max-w-6xl px-6">
          <h1 className="text-4xl font-black leading-tight sm:text-5xl">רמפות ומתקנים לאופניים</h1>
          <p className="mt-3 max-w-2xl text-lg">
            מתקנים ניידים מעץ בירץ&apos; בעובי 18 מ&quot;מ. {RAMPS_LIVE ? 'בוחרים ערכה להרכבה עצמית או מוצר מורכב, ומזמינים בוואטסאפ.' : 'ערכה להרכבה עצמית או מוצר מורכב. ההזמנות ייפתחו בקרוב.'}
          </p>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-6 py-10">
        <p className="mb-8 rounded-xl border-2 border-[#D4288A] bg-white px-5 py-4 text-lg">
          <strong>חשוב: המוצרים מגיעים ללא צבע.</strong> לאחר הרכישה יש לצבוע אותם עצמאית.
        </p>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {RAMP_PRODUCTS.map((p) => <RampCard key={p.slug} product={p} />)}
          <RampCard product={RAMP_SET} featured />
        </div>

        <div className="mt-10 grid gap-6 leading-relaxed sm:grid-cols-3">
          <section>
            <h2 className="text-xl font-black">ערכה להרכבה</h2>
            <p>כל החלקים חתוכים וקדוחים, עם ברגים וחוברת הרכבה. משטח שלם אחד לכל חלק. צריך מברגה, כליבות ודבק עץ, ורצוי שני אנשים.</p>
          </section>
          <section>
            <h2 className="text-xl font-black">מורכב</h2>
            <p>מגיע מורכב ומוכן לצביעה. המתקנים הארוכים מגיעים בחלקים שמתחברים בברגים.</p>
          </section>
          <section>
            <h2 className="text-xl font-black">מחיר ואספקה</h2>
            <p>המחירים כוללים מע&quot;מ. אספקה עד 10 ימי עסקים. משלוח בתיאום ובתשלום נפרד. התמונות להמחשה.</p>
          </section>
        </div>
        <p className="mt-8 pb-16">רוכבים תמיד עם קסדה, וילדים רוכבים בהשגחת מבוגר.</p>
      </div>
    </main>
  )
}
