// app/morzine-adults/page.tsx: מורזין למבוגרים. התאריכים ומה שכלול מגיעים מטבלת trips.
import type { Metadata } from 'next'
import { adminDb } from '@/lib/admin-api'
import {
  NO_TRANSFER_PRICE, PREMIUM_COLUMNS, PREMIUM_CONTACT, PREMIUM_LEVEL, PREMIUM_NAME, PREMIUM_PATH, PREMIUM_SLUG, WITH_TRANSFER_PRICE,
  premiumDates, premiumIncludes, type PremiumTrip,
} from '@/lib/morzine-premium'
import { SITE_URL, jsonLd } from '@/lib/site-public'

export const dynamic = 'force-dynamic'

const title = 'מורזין VIP 2027 למבוגרים: שבוע רכיבת הרים באלפים | טבע בייק'
const description =
  'שבוע אופני הרים למבוגרים במורזין, צרפת, קיץ 2027: 6 ימי רכיבה בפורט דו סוליי, בייק-פס, הובלה במסלולים ושאלה פרטי עם ג\'קוזי וסאונה. תאריכים ומחירים.'

export const metadata: Metadata = {
  title, description,
  alternates: { canonical: PREMIUM_PATH },
  openGraph: { title, description, url: PREMIUM_PATH, images: ['/morzine-premium/hero-riders.jpg'] },
}

const PINK = '#D4288A'
const PHOTOS = [
  { src: '/morzine-premium/hottub-summer.jpg', alt: 'ג\'קוזי במרפסת השאלה' },
  { src: '/morzine-premium/lounge-fireplace.jpg', alt: 'הסלון בשאלה' },
  { src: '/morzine-premium/bedroom-double.jpg', alt: 'חדר שינה בשאלה' },
  { src: '/morzine-premium/terrace-breakfast.jpg', alt: 'ארוחת בוקר במרפסת מול ההרים' },
]

function Contact({ label }: { label: string }) {
  return (
    <a href={PREMIUM_CONTACT.whatsapp} target="_blank" rel="noreferrer"
      className="inline-block rounded-xl px-8 py-4 text-lg font-bold text-white transition hover:opacity-90" style={{ background: PINK }}>
      {label}
    </a>
  )
}

export default async function MorzineAdultsPage() {
  const { data, error } = (await adminDb()
    ?.from('trips').select(PREMIUM_COLUMNS).eq('slug', PREMIUM_SLUG).eq('is_open', true).maybeSingle()) ?? { data: null, error: null }
  if (error) console.error('[morzine-adults] trip read failed:', error.message)
  const trip = data as unknown as PremiumTrip | null

  const ld = trip && {
    '@context': 'https://schema.org', '@type': 'TouristTrip', name: `${PREMIUM_NAME} למבוגרים`, description,
    url: `${SITE_URL}${PREMIUM_PATH}`, image: `${SITE_URL}/morzine-premium/hero-riders.jpg`, touristType: 'מבוגרים, רוכבי אופני הרים',
    itinerary: { '@type': 'Place', name: 'Morzine', address: { '@type': 'PostalAddress', addressLocality: 'Morzine', addressCountry: 'FR' } },
    provider: { '@id': `${SITE_URL}/#club` },
    offers: [
      { '@type': 'Offer', name: 'הגעה עצמאית', price: NO_TRANSFER_PRICE, priceCurrency: 'EUR' },
      { '@type': 'Offer', name: 'כולל הסעה ממילאנו', price: WITH_TRANSFER_PRICE, priceCurrency: 'EUR' },
    ],
  }

  return (
    <main dir="rtl" className="min-h-screen pt-24 pb-16 px-5" style={{ background: '#0c1814', color: '#F5F2EE' }}>
      {ld && <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(ld)} />}
      <div className="max-w-4xl mx-auto space-y-12">
        <header className="space-y-5 text-center">
          <h1 className="text-4xl md:text-5xl font-black leading-tight">{PREMIUM_NAME}</h1>
          <p className="text-lg" style={{ color: '#c9d6cf' }}>שבוע רכיבת הרים למבוגרים בפורט דו סוליי, באלפים הצרפתיים, עם טבע בייק.</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/morzine-premium/hero-riders.jpg" alt="קבוצת רוכבים של טבע בייק במורזין" className="w-full max-w-2xl mx-auto rounded-2xl" />
        </header>

        {!trip ? (
          <section className="text-center space-y-5">
            <p className="text-lg">כרגע אין מועד פתוח. כתבו לנו ונעדכן כשייפתח הבא.</p>
            <Contact label="כתבו לנו בוואטסאפ" />
          </section>
        ) : (
          <>
            <section className="grid sm:grid-cols-2 gap-8">
              <div className="space-y-3 text-lg">
                <h2 className="text-2xl font-black">מתי וכמה</h2>
                <p><span dir="ltr">{premiumDates(trip)}</span>, {trip.riding_days} ימי רכיבה</p>
                <div className="rounded-2xl p-4" style={{ border: `2px solid ${PINK}`, background: '#ffffff0d' }}>
                  <p className="text-sm font-bold" style={{ color: '#f9a8d4' }}>מומלץ</p>
                  <p><strong className="text-4xl">€{NO_TRANSFER_PRICE.toLocaleString('en-US')}</strong> לרוכב</p>
                  <p>הגעה עצמאית למורזין</p>
                </div>
                <p style={{ color: '#c9d6cf' }}>מעדיפים הסעה? €{WITH_TRANSFER_PRICE.toLocaleString('en-US')} לרוכב, כולל הסעה ממילאנו (מלפנסה) למורזין, הלוך וחזור.</p>
                <p style={{ color: '#c9d6cf' }}>מקדמה ₪{Number(trip.deposit_ils)}. הטיסה לא כלולה במחיר.</p>
              </div>
              <div className="space-y-3">
                <h2 className="text-2xl font-black">מה כלול</h2>
                <ul className="list-disc pr-5 space-y-2 text-lg">{premiumIncludes(trip).map((x) => <li key={x}>{x}</li>)}</ul>
              </div>
            </section>

            <section className="space-y-5">
              <h2 className="text-2xl font-black">איפה ישנים</h2>
              {trip.chalet_description?.split('\n\n').map((p) => <p key={p} className="text-lg leading-relaxed">{p}</p>)}
              <div className="grid grid-cols-2 gap-3">
                {PHOTOS.map((p) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={p.src} src={p.src} alt={p.alt} loading="lazy" className="w-full aspect-[4/3] object-cover rounded-xl" />
                ))}
              </div>
            </section>

            <section className="text-center space-y-4">
              <h2 className="text-2xl font-black">רוצים להצטרף?</h2>
              <p className="text-lg">{PREMIUM_LEVEL}</p>
              <p style={{ color: '#c9d6cf' }}>שאלות? <a className="underline whitespace-nowrap" dir="ltr" href={`tel:${PREMIUM_CONTACT.phone.replace('-', '')}`}>{PREMIUM_CONTACT.phone}</a>.</p>
              <Contact label="לשליחת סרטון בוואטסאפ" />
            </section>
          </>
        )}
        <p className="text-center"><a className="underline" href="/morzine-2027">מחפשים מורזין לנוער? לעמוד מורזין נוער 2027</a></p>
      </div>
    </main>
  )
}
