// app/sleep-and-ride-2027/page.tsx — "SLEEP & RIDE", מחנה רכיבת שטח ולילה
// במועדון טבע בייק ברקפת, חמישי 21.1.2027 15:30 עד שישי 22.1.2027 12:00.
// נתונים משותפים (לו"ז, ציוד, תעריפים, מכסה): lib/sleep-ride-2027.ts
// מחירים: paid_events (slug sleep-and-ride-2027), נערכים במסך הרכז.
// הרשמה ותשלום: app/api/sleep-and-ride-2027 (iCredit, כמו /darom-2027).
// הפלייר: public/trips/sleep-ride-2027.webp · PDF ציוד: public/trips/sleep-ride-2027-gear.pdf
//
// ההרשמה סגורה (טיוטה) כל עוד REGISTRATION_OPEN הוא false.

import type { Metadata } from 'next'
import FlyerViewer from './FlyerViewer'
import GearChecklist from './GearChecklist'
import RegisterForm from './RegisterForm'
import StickyRegister from './StickyRegister'
import { getPaidEvent, isValidTestCode, type PaidEvent } from '@/lib/paid-events'
import { displayPrices, placesTaken, tierPrices } from '@/lib/sleep-ride-2027-server'
import {
  CAMP_END, CAMP_PLACE, CAMP_START, CAMP_TITLE_HE, CAPACITY, DAYS, EVENT_SLUG, INCLUDES, MIN_RIDERS,
  PAGE_PATH, REGISTRATION_OPEN, SHARE_DESCRIPTION, SHARE_TITLE, SLOGAN, TEST_LINK_ENABLED, TEST_PRICE,
} from '@/lib/sleep-ride-2027'
import CancellationTerms from '@/components/CancellationTerms'

export const dynamic = 'force-dynamic'

const SITE = 'https://www.tevabike.com'
const PAGE_URL = `${SITE}${PAGE_PATH}`
const OG = '/trips/sleep-ride-2027-og.jpg'

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: SHARE_TITLE,
  description: SHARE_DESCRIPTION,
  alternates: { canonical: PAGE_PATH },
  openGraph: {
    title: SHARE_TITLE,
    description: SHARE_DESCRIPTION,
    url: PAGE_PATH,
    siteName: 'טבע בייק',
    type: 'website',
    locale: 'he_IL',
    images: [{ url: OG, width: 1200, height: 630, alt: 'פלייר מחנה Sleep & Ride של טבע בייק' }],
  },
  twitter: { card: 'summary_large_image', title: SHARE_TITLE, description: SHARE_DESCRIPTION, images: [OG] },
}

async function readEvent(): Promise<PaidEvent | null> {
  try { return await getPaidEvent(EVENT_SLUG) } catch { return null }
}
async function readTaken(): Promise<number> {
  try { return await placesTaken() } catch { return CAPACITY }
}

const WHATSAPP_SHARE =
  'https://wa.me/?text=' +
  encodeURIComponent(`עם מי בא לכם לרכוב בשישי בבוקר? 🚵‍♂️🌲\nמחנה Sleep & Ride בטבע בייק, 21–22.1.2027\n${PAGE_URL}`)
const WHATSAPP_HOLD =
  'https://wa.me/972525708084?text=' + encodeURIComponent('היי, אני רוצה לשמור מקום במחנה Sleep & Ride 21–22.1.2027')

const LTR = ({ children }: { children: React.ReactNode }) => <span dir="ltr" className="whitespace-nowrap">{children}</span>

export default async function SleepRidePage({ searchParams }: { searchParams: Promise<{ payment?: string; test?: string }> }) {
  const { payment, test } = await searchParams
  const real = tierPrices(await readEvent())
  const prices = displayPrices(real)
  const from = Math.min(prices.member, prices.guest)
  const configured = !!process.env.ICREDIT_PRIVATE_TOKEN
  const full = REGISTRATION_OPEN && (await readTaken()) >= CAPACITY
  let testPayment = false
  try { testPayment = TEST_LINK_ENABLED && await isValidTestCode(EVENT_SLUG, test) } catch { /* no db */ }
  const open = configured && !!real && ((REGISTRATION_OPEN && !full) || testPayment)

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: SHARE_TITLE,
    description: SHARE_DESCRIPTION,
    startDate: '2027-01-21T15:30:00+02:00',
    endDate: '2027-01-22T12:00:00+02:00',
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    eventStatus: 'https://schema.org/EventScheduled',
    location: { '@type': 'Place', name: 'מועדון טבע בייק', address: { '@type': 'PostalAddress', addressLocality: 'רקפת', addressRegion: 'משגב', addressCountry: 'IL' } },
    image: [`${SITE}/trips/sleep-ride-2027.webp`],
    organizer: { '@type': 'Organization', name: 'טבע בייק', url: SITE },
    offers: (['member', 'guest'] as const).map((k) => ({
      '@type': 'Offer', price: prices[k], priceCurrency: 'ILS', url: PAGE_URL,
      name: k === 'member' ? 'חברי טבע בייק' : 'רוכבים שאינם חברי המועדון',
    })),
  }

  const btn = 'inline-flex items-center justify-center rounded-2xl px-7 py-4 text-lg font-black focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--dark)]'

  return (
    <main dir="rtl" className="min-h-screen bg-[#EAE6E1] text-[var(--dark)] font-sans">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      {/* ── Hero: on phones title, date, price and button come first, then the flyer ── */}
      <section className="px-5 pt-8 pb-14">
        <div className="max-w-6xl mx-auto grid md:grid-cols-2 gap-x-12 gap-y-8 items-start">
          <div className="md:col-start-1 md:row-start-1 space-y-4 text-center md:text-right">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="טבע בייק" className="h-14 rounded-xl mx-auto md:mx-0 bg-[var(--dark)] px-3 py-2 box-content" />
            <p className="font-bold tracking-wide">TEVA BIKE | SLEEP &amp; RIDE</p>
            <h1 className="text-5xl sm:text-6xl font-black leading-none" dir="ltr">
              SLEEP <span className="text-[var(--brand)]">&amp;</span> RIDE
            </h1>
            <p className="text-2xl sm:text-3xl font-black leading-snug">{CAMP_TITLE_HE}</p>
            <p className="text-lg font-bold">
              חמישי <LTR>21.1.2027</LTR> בשעה <LTR>15:30</LTR> עד שישי <LTR>22.1.2027</LTR> בשעה <LTR>12:00</LTR>
            </p>
            <p className="text-lg">📍 {CAMP_PLACE}</p>
            <p className="text-lg">
              <strong className="text-2xl font-black">{prices.member} ₪</strong> לחברי טבע בייק ·{' '}
              <strong className="text-2xl font-black">{prices.guest} ₪</strong> לרוכבים שאינם חברי המועדון
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center md:justify-start pt-1">
              <a id="hero-cta" href="#register" className={`${btn} bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white shadow-lg`}>
                להרשמה למחנה ←
              </a>
            </div>
          </div>

          <div className="md:col-start-2 md:row-start-1 md:row-span-2">
            <FlyerViewer />
          </div>

          <div className="md:col-start-1 md:row-start-2 space-y-4 text-lg leading-relaxed">
            <p className="text-2xl font-black">
              מה עושים כשהאימון נגמר ואף אחד לא רוצה ללכת הביתה? נשארים ללילה בטבע בייק!
            </p>
            <p>
              בחמישי נצא לאימון טכני, נחזור למועדון ונכין יחד ארוחת ערב. בסדנה נלמד איך לכוון את הבולמים שלנו ואיך הכיוון
              משפיע על הרכיבה. נסיים את הערב עם סרט רכיבה ופופקורן ונפרוש שקי שינה ליד החברים.
            </p>
            <p>
              בשישי נצא ליער, נכיר מקרוב איך מתכננים ובונים קטע סינגל ונצא לסשן רכיבה עם המדריכים. הזדמנות להכיר רוכבות
              ורוכבים מקבוצות אחרות, לעבוד יחד ולחזור הביתה עם חברים חדשים ויותר ביטחון על האופניים.
            </p>
          </div>
        </div>
      </section>

      {/* ── Price and what's included ── */}
      <section className="px-5 pb-14" aria-labelledby="price-h">
        <div className="max-w-6xl mx-auto rounded-3xl bg-white p-6 sm:p-8 shadow-sm grid md:grid-cols-2 gap-8">
          <div>
            <h2 id="price-h" className="text-2xl font-black mb-4">💰 מחיר</h2>
            <dl className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl border-2 border-[var(--brand)] p-4 text-center">
                <dt className="font-bold">לחברי טבע בייק</dt>
                <dd className="text-3xl font-black mt-1">{prices.member} ₪</dd>
              </div>
              <div className="rounded-2xl border-2 border-[var(--dark)] p-4 text-center">
                <dt className="font-bold">לרוכבים שאינם חברי המועדון</dt>
                <dd className="text-3xl font-black mt-1">{prices.guest} ₪</dd>
              </div>
            </dl>
            <p className="mt-4">שני המחירים למשתתף וכוללים מע״מ.</p>
            <p className="mt-2">עד {CAPACITY} משתתפים. פתיחת המחנה מותנית ב־{MIN_RIDERS} נרשמים לפחות.</p>
          </div>
          <div>
            <h2 className="text-2xl font-black mb-4">✅ המחיר כולל</h2>
            <ul className="grid sm:grid-cols-2 gap-2">
              {INCLUDES.map((t) => (
                <li key={t} className="rounded-xl bg-[var(--off-white)] px-4 py-3 font-medium">{t}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* ── Schedule: Thursday on the right, Friday on the left; one column on phones ── */}
      <section className="px-5 pb-14" aria-labelledby="schedule-h">
        <div className="max-w-6xl mx-auto">
          <h2 id="schedule-h" className="text-3xl sm:text-4xl font-black mb-8 text-center">הלו״ז</h2>
          <div className="grid md:grid-cols-2 gap-5">
            {DAYS.map((d) => (
              <article key={d.key} className="rounded-3xl bg-white p-6 shadow-sm" aria-labelledby={`day-${d.key}`}>
                <h3 id={`day-${d.key}`} className="text-xl font-black mb-4">
                  {d.title} <span className="text-[#A81E6C]">| {d.date}</span>
                </h3>
                <ol className="divide-y divide-[#EAE6E1]">
                  {d.slots.map((s) => (
                    <li key={s.from} className="flex gap-4 py-2.5">
                      <span dir="ltr" className="w-28 shrink-0 font-black tabular-nums text-left">
                        <time>{s.from}</time>{s.to && <>–<time>{s.to}</time></>}
                      </span>
                      <span>{s.what}</span>
                    </li>
                  ))}
                </ol>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ── Before you register ── */}
      <section className="px-5 pb-14" aria-labelledby="know-h">
        <div className="max-w-4xl mx-auto rounded-3xl bg-white p-6 sm:p-8 shadow-sm">
          <h2 id="know-h" className="text-2xl font-black mb-4">מה חשוב לדעת לפני ההרשמה?</h2>
          <ul className="space-y-2 text-lg leading-relaxed list-disc pr-5 marker:text-[var(--brand)]">
            <li>המחנה מתאים לילדות ולילדים שרוכבים בשטח ומרגישים בנוח לישון מחוץ לבית ללא ההורים.</li>
            <li>ישנים יחד על מזרנים אישיים בתוך מבנה מועדון טבע בייק ברקפת. במקום יש מקלחות ושירותים.</li>
            <li>ההגעה והאיסוף באחריות ההורים.</li>
            <li>יש לעדכן את הצוות מראש על אלרגיות, רגישויות למזון וצרכים רפואיים.</li>
            <li>הפעילות בשטח עשויה להשתנות בהתאם למזג האוויר, לתנאי השבילים ולאישורים.</li>
          </ul>
        </div>
      </section>

      {/* ── Gear checklist (after the schedule, before the form) ── */}
      <section className="px-5 pb-14" aria-labelledby="gear-h">
        <div className="max-w-6xl mx-auto">
          <h2 id="gear-h" className="text-3xl sm:text-4xl font-black mb-2 text-center">מה להביא למחנה?</h2>
          <p className="text-center text-lg mb-8">סמנו כל פריט כשאתם מכניסים אותו לתיק.</p>
          <GearChecklist />
        </div>
      </section>

      {/* ── Registration ── */}
      <section id="register" className="px-5 pb-14 scroll-mt-24" aria-label="הרשמה">
        <div className="max-w-2xl mx-auto space-y-4">
          {payment === 'failed' && (
            <p role="alert" className="rounded-2xl p-4 border-2 border-[#B42318] bg-white font-bold text-[#B42318]">
              התשלום לא עבר והמקום לא נשמר. אפשר למלא את הטופס ולנסות שוב.
            </p>
          )}
          {open && testPayment && (
            <p className="rounded-2xl p-4 border-2 border-[#A81E6C] bg-white font-bold">
              תשלום בדיקה: הכרטיס יחויב באמת ב־{TEST_PRICE} ₪ ותופק חשבונית מס קבלה אמיתית. ההרשמה תסומן כבדיקה ולא תתפוס מקום.
            </p>
          )}
          {open && real ? (
            <RegisterForm prices={real} testCode={testPayment ? test : undefined} />
          ) : (
            <div className="rounded-3xl bg-white p-8 text-center shadow-sm">
              <p className="text-3xl font-black mb-3">{full ? 'המחנה מלא' : 'ההרשמה נפתחת בקרוב'}</p>
              <p className="mb-6 text-lg leading-relaxed">
                {full
                  ? 'כל 20 המקומות נתפסו. כתבו לנו בוואטסאפ ונעדכן אם יתפנה מקום.'
                  : 'רוצים לשמור מקום? כתבו לנו בוואטסאפ ונעדכן ברגע שההרשמה והתשלום באתר נפתחים.'}
              </p>
              <a href={WHATSAPP_HOLD} target="_blank" rel="noopener noreferrer" className={`${btn} bg-[#12803C] text-white`}>
                💬 כתבו לנו בוואטסאפ
              </a>
            </div>
          )}
        </div>
      </section>

      <section className="px-5 pb-14">
        <CancellationTerms kind="leisure" until="תחילת המחנה" className="max-w-2xl mx-auto rounded-3xl bg-white p-6 sm:p-8 shadow-sm" />
      </section>

      {/* ── Closing: invite friends ── */}
      <section className="px-5 pt-14 pb-32 md:pb-14 bg-[var(--dark)] text-white text-center">
        <div className="max-w-3xl mx-auto space-y-6">
          <p className="text-3xl sm:text-4xl font-black leading-tight">
            עם מי בא לכם לרכוב בשישי בבוקר?
            <br />
            <span className="text-[#F06BB5]">שלחו לחברים והירשמו יחד.</span>
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <a href="#register" className={`${btn} bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white focus-visible:outline-white`}>
              להרשמה למחנה ←
            </a>
            <a href={WHATSAPP_SHARE} target="_blank" rel="noopener noreferrer" className={`${btn} bg-[#12803C] text-white focus-visible:outline-white`}>
              שיתוף בוואטסאפ
            </a>
          </div>
          <p className="font-bold opacity-90">{SLOGAN}</p>
          <p className="text-sm opacity-75">
            {CAMP_START} עד {CAMP_END} · {CAMP_PLACE}
          </p>
        </div>
      </section>

      <StickyRegister fromPrice={from} />
    </main>
  )
}
