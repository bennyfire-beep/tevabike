// app/darom-2027/page.tsx — "טיול הדרום", 3 ימי רכיבה, 26–28.1.2027
// דף נחיתה בעיצוב הפלייר (כחול לילה, חול מדבר וצהוב): פרטי הטיול, לו"ז לפי
// ימים, מחירים, מה כולל, ציוד, אחריות, תנאי ביטול וטופס הרשמה.
// אחרי שליחת הטופס הרוכב עובר לעמוד תשלום של iCredit לפי סוג החדר
// (lib/darom-2027.ts), והחשבונית מס קבלה נשלחת אליו במייל מריווחית.
// הפלייר (תמונה ראשית ו-og:image): public/trips/darom-2027-v4.jpg
//
// ההרשמה פתוחה כש-ICREDIT_PRIVATE_TOKEN מוגדר ב-Vercel ו-REGISTRATION_OPEN הוא
// true. קישור בדיקה של 1 ₪ אמיתי: /darom-2027?test=<paid_events.test_code>, רק כשמוגדר קוד
// לבדיקה מקצה לקצה (תשלום, IPN, חשבונית מריווחית).

import type { Metadata } from 'next'
import RegisterForm, { type RoomPrices } from './RegisterForm'
import { vanSeatsTaken } from '@/lib/darom-2027-server'
import { EVENT_SLUG, MIN_RIDERS, VAN_SEATS, REGISTRATION_OPEN, ROOMS, TEST_LINK_ENABLED, TEST_PRICE, TRIP_TITLE, type Room } from '@/lib/darom-2027'
import { getPaidEvent, isValidTestCode, type PaidEvent } from '@/lib/paid-events'

export const dynamic = 'force-dynamic'

const HERO = '/trips/darom-2027-v4.jpg'

// Flyer palette: night-blue sky, desert sand, yellow dates, Teva pink.
const C = {
  brandText: '#F06BB5', // pink text on dark: 4.5:1 and up
  night: '#0B1628', navy: '#12223D', card: '#162A49', line: '#24406B',
  sand: '#D9A25F', yellow: '#F5BF1A', pink: '#D4288A', cream: '#F4EBDD', muted: '#C9D3E3', dim: '#8EA0BD',
}

const TITLE = `${TRIP_TITLE} 26–28.1.2027`
const describe = (from: number | null) =>
  'שלושה ימי רכיבה במדבר: שחרות, יוטבתה, נאות סמדר והללויה. עד 40 ק"מ ביום, אופניים רגילים או חשמליים. הסעות ותמיכה, שני לילות ביהל.' +
  (from ? ` מ-${from.toLocaleString('he-IL')} ₪.` : '')

// Prices for each room type from paid_events; null if any is missing, which
// keeps the form closed rather than charging a wrong amount.
function roomPrices(ev: PaidEvent | null): RoomPrices | null {
  if (!ev) return null
  const out = {} as RoomPrices
  for (const k of Object.keys(ROOMS) as Room[]) {
    const p = ev.prices.find((x) => x.key === k)
    if (!p) return null
    out[k] = p.price
  }
  return out
}

export async function generateMetadata(): Promise<Metadata> {
  const prices = roomPrices(await getPaidEvent(EVENT_SLUG))
  const DESCRIPTION = describe(prices ? Math.min(...Object.values(prices)) : null)
  return {
  metadataBase: new URL('https://www.tevabike.com'),
  title: `${TITLE} — טבע בייק`,
  description: DESCRIPTION,
  alternates: { canonical: '/darom-2027' },
  openGraph: {
    title: `${TITLE} — טבע בייק`,
    description: DESCRIPTION,
    url: '/darom-2027',
    siteName: 'טבע בייק',
    type: 'website',
    locale: 'he_IL',
    images: [{ url: HERO, width: 1086, height: 1248 }],
  },
  twitter: { card: 'summary_large_image', title: `${TITLE} — טבע בייק`, description: DESCRIPTION, images: [HERO] },
  }
}

const PLACES = ['שחרות', 'יוטבתה', 'נאות סמדר', 'הללויה', 'יהל', 'שדה בוקר']

const STATS: [string, string][] = [
  ['3', 'ימי רכיבה'],
  ['עד 40', 'ק״מ ביום'],
  ['2', 'לילות ביהל'],
]

// Drive times are estimates.
const DAYS: { n: number; day: string; route: string; riding: string; items: [string, string][] }[] = [
  {
    n: 1, day: 'שלישי 26.1', route: 'סובב שחרות', riding: 'כ-4.5 שעות רכיבה, כולל הפסקת צהריים',
    items: [
      ['06:00', 'יציאה ממשגב דרומה'],
      ['11:00', 'הגעה לנאות סמדר ובדיקת אופניים'],
      ['11:30', 'יוצאים לרכיבה'],
      ['13:00', 'הפסקת צהריים'],
      ['~16:00', 'סיום, נסיעה של כ-40 דקות ליהל וצ׳ק אין'],
      ['19:00', 'ארוחת ערב: סושי ביהל 🍣'],
    ],
  },
  {
    n: 2, day: 'רביעי 27.1', route: 'נאות סמדר – שחרות – יוטבתה', riding: 'כ-6.5 שעות רכיבה, כולל הפסקת צהריים',
    items: [
      ['06:00', 'מדיטציה, מתיחות וחימום (לבחירה)'],
      ['07:00', 'ארוחת בוקר בחדר האוכל'],
      ['08:00', 'נסיעה לנאות סמדר'],
      ['08:30', 'יוצאים לרכיבה'],
      ['13:00', 'הפסקת צהריים וממשיכים'],
      ['~15:00', 'סיום ביוטבתה וחזרה ליהל'],
      ['ערב', 'חופשי: ארוחה ביהל או באילת (כ-45 דקות)'],
    ],
  },
  {
    n: 3, day: 'חמישי 28.1', route: 'לופ אבטיח והללויה', riding: 'כ-20 ק״מ, כ-3.5 שעות רכיבה',
    items: [
      ['06:00', 'יציאה מיהל לשדה בוקר (אולי כבר ב-05:00)'],
      ['~08:00', 'יוצאים לרכיבה'],
      ['~11:30', 'סיום'],
      ['~15:00', 'נסיעה צפונה והגעה הביתה'],
    ],
  },
]

const INCLUDES: [string, string][] = [
  ['🚐', 'הסעות ותמיכה במסלולים'],
  ['🛏️', 'שני לילות לינה ביהל'],
  ['☕', '2 ארוחות בוקר'],
  ['🥪', 'כריכים לרכיבה'],
]

const GEAR = [
  'שלוקר 2 ליטר', '2 ג׳לים או חטיפי אנרגיה', '2–3 פנימיות', 'משאבה',
  'מנופים', 'ערכת תיקון', 'שמן שרשרת', 'כלי אלן',
]

const CANCEL = [
  '21 יום ומעלה לפני הטיול: דמי טיפול 100 ₪',
  '8–20 יום לפני הטיול: 40% מהמחיר',
  '7 ימים או פחות לפני הטיול: 100%, ללא החזר',
]

const shekel = (n: number) => `${n.toLocaleString('he-IL')} ₪`
const WHATSAPP =
  'https://wa.me/972525708084?text=' + encodeURIComponent('היי בני, אני רוצה להירשם לטיול הדרום 26–28.1.2027')

function Card({ title, children, className = '' }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl p-6 border ${className}`} style={{ background: C.card, borderColor: C.line }}>
      <h2 className="font-black text-xl mb-4">{title}</h2>
      {children}
    </section>
  )
}

export default async function Darom2027Page({ searchParams }: { searchParams: Promise<{ payment?: string; test?: string }> }) {
  const { payment, test } = await searchParams
  const configured = !!process.env.ICREDIT_PRIVATE_TOKEN
  const testPayment = TEST_LINK_ENABLED && await isValidTestCode(EVENT_SLUG, test)
  const prices = roomPrices(await getPaidEvent(EVENT_SLUG))
  const open = configured && !!prices && (REGISTRATION_OPEN || testPayment)
  const vanSeatsLeft = Math.max(0, VAN_SEATS - (await vanSeatsTaken()))
  const priceOf = (k: Room) => (prices ? shekel(prices[k]) : '—')

  return (
    <main dir="rtl" className="min-h-screen" style={{ background: C.night, color: C.cream }}>
      {/* ── Hero: flyer + headline ── */}
      <section className="relative overflow-hidden px-5 pt-10 pb-14">
        <div
          className="absolute inset-0"
          style={{ background: `radial-gradient(ellipse at 70% 0%, ${C.line}aa, transparent 60%), radial-gradient(ellipse at 10% 100%, ${C.sand}22, transparent 55%)` }}
        />
        <div className="relative max-w-6xl mx-auto grid md:grid-cols-2 gap-10 items-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={HERO}
            alt="פלייר טיול הדרום של טבע בייק, 26–28.1.2027: רוכבים בשביל מדברי"
            width={1086}
            height={1248}
            className="w-full max-w-md mx-auto rounded-3xl shadow-2xl border"
            style={{ borderColor: `${C.sand}55`, boxShadow: `0 30px 80px -20px ${C.sand}44` }}
          />

          <div className="space-y-6 text-center md:text-right">
            <p className="font-bold tracking-widest text-sm" style={{ color: C.brandText }}>
              טבע בייק · טיול רכיבה למבוגרים 🏜️
            </p>
            <h1 className="text-5xl sm:text-6xl font-black leading-none">{TRIP_TITLE}</h1>
            <p className="text-3xl sm:text-4xl font-black" style={{ color: C.yellow }} dir="ltr">26–28.1.2027</p>
            <ul className="flex flex-wrap gap-2 justify-center md:justify-start">
              {PLACES.map((p) => (
                <li key={p} className="rounded-full px-3 py-1 text-sm border" style={{ borderColor: `${C.sand}66`, color: C.sand }}>{p}</li>
              ))}
            </ul>
            <p className="text-lg leading-relaxed" style={{ color: C.muted }}>
              שלושה ימים של רכיבה במדבר, משלישי עד חמישי. יוצאים ממשגב, ישנים שני לילות ביהל, ורוכבים עם הסעות ותמיכה
              לאורך כל הדרך. מוזמנים עם אופניים רגילים או חשמליים.
            </p>
            <dl className="grid grid-cols-3 gap-3">
              {STATS.map(([v, k]) => (
                <div key={k} className="rounded-2xl py-4 border" style={{ background: C.card, borderColor: C.line }}>
                  <dt className="text-3xl font-black" style={{ color: C.yellow }}>{v}</dt>
                  <dd className="text-sm mt-1" style={{ color: C.muted }}>{k}</dd>
                </div>
              ))}
            </dl>
            <div className="flex flex-col sm:flex-row gap-3 items-center justify-center md:justify-start">
              <a href="#register" className="rounded-xl px-8 py-4 text-lg font-black shadow-lg" style={{ background: C.pink, color: '#fff' }}>
                {open ? 'להרשמה ←' : 'לפרטים והרשמה ←'}
              </a>
              <span style={{ color: C.muted }}>מ-<strong style={{ color: C.cream }}>{prices ? shekel(Math.min(...Object.values(prices))) : '—'}</strong> לאדם, כולל מע״מ</span>
            </div>
          </div>
        </div>
      </section>

      {/* ── Day by day ── */}
      <section className="px-5 py-14" style={{ background: C.navy }}>
        <div className="max-w-6xl mx-auto">
          <h2 className="text-3xl sm:text-4xl font-black mb-2 text-center">שלושה ימים במדבר</h2>
          <p className="text-center mb-10" style={{ color: C.dim }}>
            זמני הנסיעה משוערים. המסלול יכול להשתנות לפי מזג האוויר ושיקול דעת המדריך.
          </p>
          <div className="grid md:grid-cols-3 gap-5">
            {DAYS.map((d) => (
              <article key={d.n} className="rounded-2xl border overflow-hidden flex flex-col" style={{ background: C.card, borderColor: C.line }}>
                <header className="p-5 border-b" style={{ borderColor: C.line, background: `linear-gradient(135deg, ${C.sand}33, transparent)` }}>
                  <div className="flex items-center gap-3">
                    <span className="w-11 h-11 rounded-full grid place-items-center text-xl font-black shrink-0" style={{ background: C.yellow, color: C.night }}>
                      {d.n}
                    </span>
                    <div>
                      <p className="text-sm font-bold" style={{ color: C.sand }}>{d.day}</p>
                      <h3 className="text-lg font-black leading-snug">{d.route}</h3>
                    </div>
                  </div>
                  <p className="mt-3 text-sm font-bold" style={{ color: C.yellow }}>🚴 {d.riding}</p>
                </header>
                <ol className="p-5 space-y-3 border-r-2 mr-8 my-2" style={{ borderColor: `${C.sand}55` }}>
                  {d.items.map(([t, what], i) => (
                    <li key={i} className="relative pr-4">
                      <span className="absolute -right-[7px] top-1.5 w-3 h-3 rounded-full" style={{ background: C.sand }} />
                      <span className="block text-sm font-bold" style={{ color: C.yellow }}>{t}</span>
                      <span style={{ color: C.muted }}>{what}</span>
                    </li>
                  ))}
                </ol>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ── Prices + includes ── */}
      <section className="px-5 py-14">
        <div className="max-w-6xl mx-auto grid lg:grid-cols-5 gap-5">
          <Card title="💰 מחיר לאדם" className="lg:col-span-2">
            <div className="grid grid-cols-2 gap-3">
              {(Object.keys(ROOMS) as Room[]).map((k) => ({ ...ROOMS[k], k })).map((r) => (
                <div key={r.k} className="rounded-xl p-4 text-center border-2" style={{ borderColor: `${C.yellow}88` }}>
                  <p className="font-bold" style={{ color: C.muted }}>{r.label}</p>
                  <p className="text-2xl sm:text-3xl font-black mt-1 whitespace-nowrap" style={{ color: C.yellow }}>{priceOf(r.k)}</p>
                </div>
              ))}
            </div>
            <p className="text-sm mt-4" style={{ color: C.dim }}>
              המחירים כוללים מע״מ. ארוחות צהריים וערב לא כלולות. הטיול יוצא במינימום {MIN_RIDERS} נרשמים.
            </p>
          </Card>

          <Card title="✅ מה כולל" className="lg:col-span-3">
            <ul className="grid sm:grid-cols-2 gap-3">
              {INCLUDES.map(([icon, text]) => (
                <li key={text} className="flex items-center gap-3 rounded-xl p-3" style={{ background: `${C.night}88` }}>
                  <span className="text-2xl">{icon}</span>
                  <span style={{ color: C.muted }}>{text}</span>
                </li>
              ))}
            </ul>
          </Card>

          <Card title="💪 למי מתאים?" className="lg:col-span-2">
            <p className="leading-relaxed" style={{ color: C.muted }}>
              טיול למבוגרים בכושר טוב, רגילים לרכיבות שטח ארוכות וטיפוסים: עד 40 ק״מ ביום, והמרחק משתנה מיום ליום. מוזמנים עם אופניים
              רגילים או חשמליים.
            </p>
          </Card>

          <Card title="🎒 ציוד חובה בתיק נפרד" className="lg:col-span-3">
            <ul className="flex flex-wrap gap-2">
              {GEAR.map((g) => (
                <li key={g} className="rounded-full px-3 py-1.5 text-sm border" style={{ borderColor: C.line, color: C.muted }}>{g}</li>
              ))}
            </ul>
          </Card>

          <Card title="🚐 הסעה" className="lg:col-span-5">
            <p className="leading-relaxed" style={{ color: C.muted }}>
              ההסעה שלנו יוצאת ממשגב בשלישי 26.1 בשעה 06:00, הלוך וחזור. אפשר להצטרף גם בכביש 6 או בנקודה בדרך.
              יש {VAN_SEATS} מקומות בהסעה, לפי סדר התשלום: כל הקודם זוכה.{' '}
              <strong style={{ color: C.yellow }}>{vanSeatsLeft > 0 ? `נשארו ${vanSeatsLeft} מקומות.` : 'ההסעה מלאה, אפשר להגיע עצמאית.'}</strong>{' '}
              בטופס בוחרים אם מצטרפים להסעה או מגיעים עצמאית.
            </p>
          </Card>
        </div>
      </section>

      {/* ── Registration ── */}
      <section id="register" className="px-5 py-14 scroll-mt-20" style={{ background: C.navy }}>
        <div className="max-w-2xl mx-auto space-y-4">
          {payment === 'failed' && (
            <p className="rounded-xl p-4 border font-bold" style={{ borderColor: '#F87171', color: '#F87171' }}>
              התשלום לא עבר והמקום לא נשמר. אפשר למלא את הטופס ולנסות שוב.
            </p>
          )}
          {open && testPayment && (
            <p className="rounded-xl p-3 border text-sm" style={{ borderColor: C.yellow, color: C.yellow }}>
              תשלום בדיקה: הכרטיס יחויב באמת ב-{TEST_PRICE} ₪ ותופק חשבונית מס קבלה אמיתית בריווחית. ההרשמה תסומן כבדיקה.
            </p>
          )}
          {open && prices ? (
            <RegisterForm testCode={testPayment ? test : undefined} prices={prices} vanSeatsLeft={vanSeatsLeft} />
          ) : (
            <div className="rounded-2xl border-2 p-8 text-center" style={{ borderColor: C.pink, background: `${C.pink}14` }}>
              <p className="text-3xl font-black mb-3">ההרשמה נפתחת בקרוב</p>
              <p className="mb-6 leading-relaxed" style={{ color: C.muted }}>
                רוצים לשמור מקום? כתבו לבני בוואטסאפ ונעדכן אתכם ברגע שההרשמה והתשלום באתר נפתחים.
              </p>
              <a href={WHATSAPP} target="_blank" rel="noopener noreferrer"
                className="inline-block rounded-xl px-8 py-4 text-lg font-black" style={{ background: '#12803C', color: '#fff' }}>
                💬 לשמירת מקום בוואטסאפ
              </a>
            </div>
          )}
        </div>
      </section>

      {/* ── Fine print ── */}
      <section className="px-5 py-14">
        <div className="max-w-3xl mx-auto space-y-3">
          <details className="rounded-2xl border p-5" style={{ background: C.card, borderColor: C.line }}>
            <summary className="font-black text-lg cursor-pointer">📋 תנאי ביטול</summary>
            <p className="mt-4 mb-3 leading-relaxed" style={{ color: C.muted }}>
              ביטול לפי חוק הגנת הצרכן (עסקת מכר מרחוק של שירותי תיירות): אפשר לבטל תוך 14 יום מההרשמה, אם נשארו לפחות
              7 ימים שאינם ימי מנוחה עד הטיול, בדמי ביטול של 5% מהמחיר או 100 ₪, הנמוך מביניהם. כשזכות זו חלה, היא גוברת
              על המדרגות שלמטה.
            </p>
            <ul className="list-disc pr-5 space-y-1" style={{ color: C.muted }}>
              {CANCEL.map((c) => <li key={c}>{c}</li>)}
            </ul>
          </details>
          <details className="rounded-2xl border p-5" style={{ background: C.card, borderColor: C.line }}>
            <summary className="font-black text-lg cursor-pointer">⚠️ אחריות</summary>
            <p className="mt-4 leading-relaxed" style={{ color: C.muted }}>
              טבע בייק לא אחראית לפציעות, נזק לרכוש או אופניים גנובים. הרוכב אחראי לכשירותו הרפואית. עלות פינוי, אם
              יידרש, על המשתתף.
            </p>
          </details>
          <p className="text-center pt-4" style={{ color: C.muted }}>
            לפרטים: בני להט{' '}
            <a href="tel:0525708084" className="font-bold" style={{ color: C.brandText }}>052-5708084</a>
          </p>
        </div>
      </section>
    </main>
  )
}
