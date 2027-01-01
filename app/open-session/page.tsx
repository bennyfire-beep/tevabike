// app/open-session/page.tsx — "OPEN SESSION & BURGER": סשן חודשי לכל
// הקבוצות במועדון טבע בייק ברקפת.
// נתונים משותפים (מהדורה, תוכנית, סרטון, מכסה): lib/open-session.ts
// מחיר: paid_events (slug open-session), נערך במסך הרכז.
// הרשמה ותשלום: app/api/open-session (iCredit). הורים מתנדבים: app/api/open-session/volunteer.
//
// ההרשמה סגורה כל עוד REGISTRATION_OPEN הוא false. ב-preview של Vercel
// הטפסים מוצגים לבדיקה, אבל שליחה נדחית.

import type { Metadata } from 'next'
import RegisterForm from './RegisterForm'
import StickyRegister from './StickyRegister'
import VolunteerForm from './VolunteerForm'
import { getPaidEvent, isValidTestCode, type PaidEvent } from '@/lib/paid-events'
import { placesTaken, sessionPrice } from '@/lib/open-session-server'
import {
  CAPACITY, DATE_LABEL, DATE_SHORT, END_ISO, EVENT_SLUG, FLYER, FLYER_H, FLYER_PRICE, FLYER_W, HOURS, INVITE, OG_IMAGE, PAGE_PATH, PLACE, PLAN, PLAN_NOTE,
  RECAP, RECAP_TITLE, REGISTRATION_OPEN, AUDIENCE, COMMUNITY_NOTE, SHARE_DESCRIPTION, SHARE_TITLE, SLOGAN, START_ISO, TEST_LINK_ENABLED, TEST_PRICE, TITLE_HE, VIDEO, VIDEO_LABEL, WHEN,
} from '@/lib/open-session'

export const dynamic = 'force-dynamic'

const SITE = 'https://www.tevabike.com'
const PAGE_URL = `${SITE}${PAGE_PATH}`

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
    images: [{ url: OG_IMAGE, width: 1200, height: 630, alt: 'Open Session & Burger של טבע בייק' }],
  },
  twitter: { card: 'summary_large_image', title: SHARE_TITLE, description: SHARE_DESCRIPTION, images: [OG_IMAGE] },
}

async function readEvent(): Promise<PaidEvent | null> {
  try { return await getPaidEvent(EVENT_SLUG) } catch { return null }
}
async function readTaken(): Promise<number> {
  try { return await placesTaken() } catch { return CAPACITY }
}

const WHATSAPP_SHARE =
  'https://wa.me/?text=' +
  encodeURIComponent(`מי בא לקפוץ איתנו? 🚵‍♂️🍔\nOpen Session & Burger בטבע בייק, ${DATE_LABEL}\n${PAGE_URL}`)
const WHATSAPP_HOLD =
  'https://wa.me/972525708084?text=' + encodeURIComponent(`היי, אני רוצה להירשם ל־Open Session & Burger ב־${DATE_SHORT}`)

const LTR = ({ children }: { children: React.ReactNode }) => <span dir="ltr" className="whitespace-nowrap">{children}</span>

export default async function OpenSessionPage({ searchParams }: { searchParams: Promise<{ payment?: string; test?: string }> }) {
  const { payment, test } = await searchParams
  const real = sessionPrice(await readEvent())
  const price = real ?? FLYER_PRICE
  const configured = !!process.env.ICREDIT_PRIVATE_TOKEN
  const full = REGISTRATION_OPEN && (await readTaken()) >= CAPACITY
  let testPayment = false
  try { testPayment = TEST_LINK_ENABLED && await isValidTestCode(EVENT_SLUG, test) } catch { /* no db */ }
  const open = configured && !!real && ((REGISTRATION_OPEN && !full) || testPayment)
  // On a Vercel preview, show the forms for review even while closed.
  const preview = !open && !full && process.env.VERCEL_ENV === 'preview'
  const showForms = open || preview

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: SHARE_TITLE,
    description: SHARE_DESCRIPTION,
    startDate: START_ISO,
    endDate: END_ISO,
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    eventStatus: 'https://schema.org/EventScheduled',
    location: { '@type': 'Place', name: 'מועדון טבע בייק', address: { '@type': 'PostalAddress', addressLocality: 'רקפת', addressRegion: 'משגב', addressCountry: 'IL' } },
    image: [`${SITE}${FLYER}`],
    organizer: { '@type': 'Organization', name: 'טבע בייק', url: SITE },
    offers: { '@type': 'Offer', price, priceCurrency: 'ILS', url: PAGE_URL },
  }

  const btn = 'inline-flex items-center justify-center rounded-2xl px-7 py-4 text-lg font-black focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--dark)]'

  return (
    <main dir="rtl" className="min-h-screen bg-[#EAE6E1] text-[var(--dark)] font-sans">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      {/* ── Hero: on phones title, date, price and button first, then the video ── */}
      <section className="px-5 pt-8 pb-14">
        <div className="max-w-6xl mx-auto grid md:grid-cols-2 gap-x-12 gap-y-8 items-start">
          <div className="md:col-start-1 md:row-start-1 space-y-4 text-center md:text-right">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="טבע בייק" className="h-14 rounded-xl mx-auto md:mx-0 bg-[var(--dark)] px-3 py-2 box-content" />
            <p className="font-bold tracking-wide">פעם בחודש · לכל הגילאים</p>
            <h1 className="text-5xl sm:text-6xl font-black leading-none" dir="ltr">
              OPEN SESSION <span className="text-[var(--brand)]">&amp;</span> BURGER
            </h1>
            <p className="text-2xl sm:text-3xl font-black leading-snug">{TITLE_HE}</p>
            <p className="text-lg font-bold">
              יום {DATE_LABEL.split(' ')[0]} <LTR>{DATE_SHORT}</LTR>, {HOURS}
            </p>
            <p className="text-lg">📍 {PLACE}</p>
            <p className="text-lg">
              <strong className="text-3xl font-black">{price} ₪</strong> לרוכב/ת, <strong>ההמבורגרים כלולים במחיר</strong> · עד {CAPACITY} רוכבים
            </p>
            <p className="text-lg font-bold">🚵 {AUDIENCE}</p>
            <p className="text-base font-bold bg-[var(--brand)]/10 border border-[var(--brand)]/30 rounded-xl px-4 py-2">🤝 {COMMUNITY_NOTE}</p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center md:justify-start pt-1">
              <a id="hero-cta" href="#register" className={`${btn} bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white shadow-lg`}>
                להרשמה ←
              </a>
              <a href="#volunteer" className={`${btn} bg-white border-2 border-[var(--dark)]`}>
                🙌 הורים מתנדבים
              </a>
            </div>
          </div>

          <div className="md:col-start-2 md:row-start-1 md:row-span-2">
            <video
              controls
              playsInline
              preload="none"
              poster={FLYER}
              width={FLYER_W}
              height={FLYER_H}
              aria-label={VIDEO_LABEL}
              className="block w-full max-w-sm mx-auto h-auto rounded-3xl shadow-2xl bg-[var(--dark)] focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-[var(--brand)]"
            >
              <source src={VIDEO} type="video/mp4" />
            </video>
          </div>

          <div className="md:col-start-1 md:row-start-2 space-y-4 text-lg leading-relaxed">
            <h2 className="text-2xl font-black">{RECAP_TITLE}</h2>
            <p>{RECAP}</p>
            <p className="text-2xl font-black text-[#A81E6C]">{INVITE}</p>
            <p className="text-xl font-black">פעם בחודש כל הקבוצות של טבע בייק נפגשות לסשן אחד גדול, לכל הגילאים.</p>
            <p>
              הפעם מתאמנים עם הילדים לתחרות: עובדים עם המדריכים ועושים תחרות קטנה בינינו, ומעלים המבורגרים על האש.
              הזדמנות לפגוש רוכבות ורוכבים מקבוצות אחרות.
            </p>
          </div>
        </div>
      </section>

      {/* ── Plan ── */}
      <section className="px-5 pb-14" aria-labelledby="schedule-h">
        <div className="max-w-2xl mx-auto rounded-3xl bg-white p-6 sm:p-8 shadow-sm">
          <h2 id="schedule-h" className="text-2xl font-black mb-4">
            מה מתוכנן? <span className="text-[#A81E6C]">| {DATE_LABEL}</span>
          </h2>
          <ul className="divide-y divide-[#EAE6E1]">
            {PLAN.map((p) => <li key={p} className="py-2.5">{p}</li>)}
          </ul>
          <p className="mt-3 font-bold">{PLAN_NOTE}</p>
          <h3 className="text-xl font-black mt-6 mb-2">מה להביא?</h3>
          <p>אופניים תקינים, קסדה ומיגון.</p>
        </div>
      </section>

      {/* ── Registration ── */}
      <section id="register" className="px-5 pb-10 scroll-mt-24" aria-label="הרשמה">
        <div className="max-w-2xl mx-auto space-y-4">
          {payment === 'failed' && (
            <p role="alert" className="rounded-2xl p-4 border-2 border-[#B42318] bg-white font-bold text-[#B42318]">
              התשלום לא עבר והמקום לא נשמר. אפשר למלא את הטופס ולנסות שוב, כאן באתר ובכרטיס אשראי.
            </p>
          )}
          {preview && (
            <p className="rounded-2xl p-4 border-2 border-[#A81E6C] bg-white font-bold">
              תצוגה מקדימה: ההרשמה עדיין סגורה, ושליחת הטפסים כאן לא תעבור.
            </p>
          )}
          {open && testPayment && (
            <p className="rounded-2xl p-4 border-2 border-[#A81E6C] bg-white font-bold">
              תשלום בדיקה: הכרטיס יחויב באמת ב־{TEST_PRICE} ₪ ותופק חשבונית מס קבלה אמיתית. ההרשמה תסומן כבדיקה ולא תתפוס מקום.
            </p>
          )}
          {showForms ? (
            <RegisterForm price={price} testCode={testPayment ? test : undefined} />
          ) : (
            <div className="rounded-3xl bg-white p-8 text-center shadow-sm">
              <p className="text-3xl font-black mb-3">{full ? 'כל המקומות נתפסו' : 'ההרשמה נפתחת בקרוב'}</p>
              <p className="mb-6 text-lg leading-relaxed">
                {full
                  ? `כל ${CAPACITY} המקומות נתפסו. כתבו לנו בוואטסאפ ונעדכן אם יתפנה מקום.`
                  : 'רוצים לשמור מקום? כתבו לנו בוואטסאפ ונעדכן ברגע שההרשמה נפתחת.'}
              </p>
              <a href={WHATSAPP_HOLD} target="_blank" rel="noopener noreferrer" className={`${btn} bg-[#1FA855] text-white`}>
                💬 כתבו לנו בוואטסאפ
              </a>
            </div>
          )}
        </div>
      </section>

      {/* ── Volunteer parents ── */}
      <section id="volunteer" className="px-5 pb-14 scroll-mt-24" aria-label="הורים מתנדבים">
        <div className="max-w-2xl mx-auto">
          {showForms || full ? (
            <VolunteerForm />
          ) : (
            <div className="rounded-3xl bg-white p-6 text-center shadow-sm border-2 border-[var(--brand)]">
              <p className="text-2xl font-black mb-2">🙌 הורים מתנדבים מוזמנים!</p>
              <p className="mb-4">הורים שבא להם להתנדב ולעזור, בעיקר על האש עם הילדים, מוזמנים לכתוב לנו בפרטי.</p>
              <a href={WHATSAPP_HOLD} target="_blank" rel="noopener noreferrer" className={`${btn} bg-[#1FA855] text-white`}>
                💬 כתבו לנו בוואטסאפ
              </a>
            </div>
          )}
        </div>
      </section>

      {/* ── Closing ── */}
      <section className="px-5 pt-14 pb-32 md:pb-14 bg-[var(--dark)] text-white text-center">
        <div className="max-w-3xl mx-auto space-y-6">
          <p className="text-3xl sm:text-4xl font-black leading-tight">
            מי בא לקפוץ איתנו?
            <br />
            <span className="text-[#F06BB5]">שלחו לחברים מהקבוצה ובואו יחד.</span>
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <a href="#register" className={`${btn} bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white focus-visible:outline-white`}>
              להרשמה ←
            </a>
            <a href={WHATSAPP_SHARE} target="_blank" rel="noopener noreferrer" className={`${btn} bg-[#1FA855] text-white focus-visible:outline-white`}>
              שיתוף בוואטסאפ
            </a>
          </div>
          <p className="font-bold opacity-90">{SLOGAN}</p>
          <p className="text-sm opacity-75">{WHEN} · {PLACE}</p>
        </div>
      </section>

      <StickyRegister price={price} />
    </main>
  )
}
