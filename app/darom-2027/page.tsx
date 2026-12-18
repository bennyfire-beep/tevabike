// app/darom-2027/page.tsx — "ינואר בדרום", 3 ימי רכיבה, 27–29.1.2027
// דף נחיתה: פרטי הטיול, לו"ז, מה כולל, ציוד, אחריות, תנאי ביטול וטופס הרשמה.
// אחרי שליחת הטופס הרוכב עובר לעמוד תשלום של iCredit לפי סוג החדר
// (lib/darom-2027.ts), והחשבונית מס קבלה נשלחת אליו במייל מריווחית.
// הפלייר (תמונה ראשית ו-og:image): public/trips/darom-2027.jpg

import type { Metadata } from 'next'
import RegisterForm from './RegisterForm'
import { ICREDIT_MODE, MIN_RIDERS, ROOMS, TRIP_TITLE } from '@/lib/darom-2027'

const HERO = '/trips/darom-2027.jpg'

const C = { dark: '#0C1814', brand: '#D4288A', greenMid: '#1F3D2A', card: '#152A1E', offWhite: '#F5F2EE', muted: '#D8E2DC' }

const TITLE = `${TRIP_TITLE}: 3 ימי רכיבה במדבר`
const DESCRIPTION =
  'רביעי–שישי 27–29.1.2027. נאות סמדר, שחרות, יוטבתה, יהל ושדה בוקר. הסעות ותמיכה במסלולים, שני לילות ביהל. חדר זוגי 1,600 ₪, יחיד 2,060 ₪.'

export const metadata: Metadata = {
  metadataBase: new URL('https://www.tevabike.com'),
  title: `${TITLE} — טבע בייק`,
  description: DESCRIPTION,
  alternates: { canonical: '/darom-2027' },
  // Not indexed while payments run against iCredit's test environment.
  robots: ICREDIT_MODE === 'live' ? undefined : { index: false, follow: false },
  openGraph: {
    title: `${TITLE} — טבע בייק`,
    description: DESCRIPTION,
    url: '/darom-2027',
    siteName: 'טבע בייק',
    type: 'website',
    locale: 'he_IL',
    images: [{ url: HERO, width: 1073, height: 1466 }],
  },
  twitter: { card: 'summary_large_image', title: `${TITLE} — טבע בייק`, description: DESCRIPTION, images: [HERO] },
}

const FACTS: [string, string][] = [
  ['📅 מתי', 'רביעי–שישי, 27–29.1.2027'],
  ['🚲 רכיבה', '3 ימי רכיבה'],
  ['📍 איפה', 'נאות סמדר, שחרות, יוטבתה, יהל, שדה בוקר'],
  ['🛏️ לינה', 'יהל, שני לילות (רביעי וחמישי)'],
]

// Drive times are estimates.
const DAYS: { day: string; items: [string, string][] }[] = [
  {
    day: 'רביעי 27.1',
    items: [
      ['06:00', 'יציאה ממשגב דרומה'],
      ['11:00', 'הגעה לנאות סמדר'],
      ['11:15', 'בדיקת אופניים'],
      ['11:30', 'יוצאים לרכיבה: סובב שחרות'],
      ['13:00', 'הפסקת צהריים'],
      ['~16:00', 'סיום הרכיבה, נסיעה של כ-40 דקות ליהל וצ\'ק אין'],
      ['19:00', 'ארוחת ערב: סושי ביהל'],
    ],
  },
  {
    day: 'חמישי 28.1',
    items: [
      ['06:00–06:30', 'מדיטציה, מתיחות וחימום (לבחירה)'],
      ['07:00', 'ארוחת בוקר בחדר האוכל'],
      ['07:30', 'התארגנות'],
      ['08:00', 'נסיעה לנאות סמדר'],
      ['08:30', 'רכיבה: נאות סמדר – שחרות – יוטבתה'],
      ['13:00', 'הפסקת צהריים וממשיכים'],
      ['~15:00', 'סיום ביוטבתה וחזרה ליהל'],
      ['ערב', 'חופשי: ארוחה ביהל או עצמאית באילת (כ-45 דקות נסיעה)'],
    ],
  },
  {
    day: 'שישי 29.1',
    items: [
      ['06:00', 'יציאה מיהל לשדה בוקר (כשעתיים; אולי כבר ב-05:00, נחליט במקום)'],
      ['~08:00', 'רכיבה: לופ אבטיח והללויה, כ-20 ק"מ'],
      ['~11:30', 'סיום'],
      ['', 'נסיעה צפונה (כ-3.5 שעות), הגעה הביתה בסביבות 15:00 (או 14:00 אם יוצאים ב-05:00)'],
    ],
  },
]

const INCLUDES = [
  'הסעות ותמיכה במסלולים',
  'לינה ביהל, שני לילות',
  '2 ארוחות בוקר',
  'כריכים לרכיבה',
]

const GEAR = [
  'שלוקר 2 ליטר',
  '2 ג\'לים או חטיפי אנרגיה',
  '2–3 פנימיות',
  'משאבה',
  'מנופים',
  'ערכת תיקון',
  'שמן שרשרת',
  'כלי אלן',
]

const CANCEL = [
  '21 יום ומעלה לפני הטיול: דמי טיפול 100 ₪',
  '8–20 יום לפני הטיול: 40% מהמחיר',
  '7 ימים או פחות לפני הטיול: 100%, ללא החזר',
]

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl p-5 border" style={{ background: C.card, borderColor: C.greenMid }}>
      <h2 className="font-bold text-lg mb-3">{title}</h2>
      {children}
    </section>
  )
}

export default async function Darom2027Page({ searchParams }: { searchParams: Promise<{ payment?: string }> }) {
  const { payment } = await searchParams
  return (
    <main dir="rtl" className="min-h-screen" style={{ background: C.dark, color: C.offWhite }}>
      <section className="relative overflow-hidden px-6 pt-28 pb-8">
        <div className="absolute inset-0" style={{ background: `radial-gradient(ellipse at top, ${C.brand}26, transparent 60%)` }} />
        <div className="relative max-w-2xl mx-auto space-y-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={HERO}
            alt="פלייר טיול הדרום של טבע בייק, 27–29.1.2027: רוכבים בשביל מדברי"
            width={1073}
            height={1466}
            className="w-full max-w-md mx-auto rounded-2xl border shadow-lg"
            style={{ borderColor: `${C.brand}55` }}
          />
          <a
            href="#register"
            className="block w-full max-w-md mx-auto rounded-xl py-3 text-center text-lg font-bold"
            style={{ background: C.brand, color: '#fff' }}
          >
            להרשמה ←
          </a>
          <p className="font-bold tracking-widest text-sm" style={{ color: C.brand }}>
            טבע בייק · טיול רכיבה · 3 ימים 🏜️
          </p>
          <h1 className="text-4xl sm:text-5xl font-black leading-tight">{TITLE}</h1>
          <p className="text-lg leading-relaxed" style={{ color: C.muted }}>
            שלושה ימי רכיבה בדרום: סובב שחרות, נאות סמדר עד יוטבתה, ולופ אבטיח והללויה בשדה בוקר. יוצאים ממשגב ברביעי
            27.1 בשעה 06:00, ישנים שני לילות ביהל וחוזרים בשישי אחר הצהריים.
          </p>
        </div>
      </section>

      <section className="px-6 pb-8">
        <dl className="max-w-2xl mx-auto grid grid-cols-2 gap-3 text-sm">
          {FACTS.map(([k, v]) => (
            <div key={k} className="rounded-xl p-4 border" style={{ background: C.card, borderColor: C.greenMid }}>
              <dt className="font-bold mb-1" style={{ color: C.brand }}>{k}</dt>
              <dd style={{ color: C.muted }}>{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="px-6 pb-8">
        <div className="max-w-2xl mx-auto space-y-4">
          <Card title="🕗 לו״ז">
            <p className="text-sm mb-3" style={{ color: '#7E948A' }}>זמני הנסיעה משוערים.</p>
            <div className="space-y-5">
              {DAYS.map((d) => (
                <div key={d.day}>
                  <h3 className="font-bold mb-2">{d.day}</h3>
                  <ul className="space-y-1.5">
                    {d.items.map(([t, what], i) => (
                      <li key={i} className="flex gap-3">
                        <span className="font-bold shrink-0 w-24" style={{ color: C.brand }}>{t}</span>
                        <span style={{ color: C.muted }}>{what}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <p className="text-sm mt-4" style={{ color: '#7E948A' }}>
              המסלול יכול להשתנות לפי מזג האוויר ושיקול דעת המדריך. הטיול יוצא במינימום {MIN_RIDERS} נרשמים.
            </p>
          </Card>

          <Card title="💰 מחיר לאדם (כולל מע״מ)">
            <ul className="space-y-1" style={{ color: C.muted }}>
              {Object.values(ROOMS).map((r) => (
                <li key={r.label}><strong style={{ color: C.offWhite }}>{r.label}:</strong> {r.price.toLocaleString('he-IL')} ₪</li>
              ))}
            </ul>
          </Card>

          <Card title="✅ מה כולל">
            <ul className="list-disc pr-5 space-y-1" style={{ color: C.muted }}>
              {INCLUDES.map((g) => <li key={g}>{g}</li>)}
            </ul>
            <p className="text-sm mt-3" style={{ color: '#7E948A' }}>ארוחות צהריים וערב לא כלולות במחיר.</p>
          </Card>

          <Card title="💪 למי מתאים?">
            <p style={{ color: C.muted }}>רוכבים מנוסים בכושר טוב, רגילים לרכיבות שטח ארוכות וטיפוסים.</p>
          </Card>

          <Card title="🎒 ציוד חובה בתיק נפרד">
            <ul className="list-disc pr-5 space-y-1 leading-relaxed" style={{ color: C.muted }}>
              {GEAR.map((g) => <li key={g}>{g}</li>)}
            </ul>
          </Card>

          <Card title="⚠️ אחריות">
            <p style={{ color: C.muted }}>
              טבע בייק לא אחראית לפציעות, נזק לרכוש או אופניים גנובים. הרוכב אחראי לכשירותו הרפואית. עלות פינוי, אם
              יידרש, על המשתתף.
            </p>
          </Card>

          <Card title="📋 תנאי ביטול">
            <p className="mb-3" style={{ color: C.muted }}>
              ביטול לפי חוק הגנת הצרכן (עסקת מכר מרחוק של שירותי תיירות): אפשר לבטל תוך 14 יום מההרשמה, אם נשארו לפחות
              7 ימים שאינם ימי מנוחה עד הטיול, בדמי ביטול של 5% מהמחיר או 100 ₪, הנמוך מביניהם. כשזכות זו חלה, היא גוברת
              על המדרגות שלמטה.
            </p>
            <ul className="list-disc pr-5 space-y-1" style={{ color: C.muted }}>
              {CANCEL.map((c) => <li key={c}>{c}</li>)}
            </ul>
          </Card>
        </div>
      </div>

      <section id="register" className="px-6 pb-20">
        <div className="max-w-2xl mx-auto space-y-4">
          {payment === 'failed' && (
            <p className="rounded-xl p-4 border font-bold" style={{ borderColor: '#F87171', color: '#F87171' }}>
              התשלום לא עבר והמקום לא נשמר. אפשר למלא את הטופס ולנסות שוב.
            </p>
          )}
          {ICREDIT_MODE === 'test' && (
            <p className="rounded-xl p-3 border text-sm" style={{ borderColor: '#FBBF24', color: '#FBBF24' }}>
              מצב בדיקה: התשלום עובר בסביבת הבדיקות של iCredit ולא מחייב כרטיס אמיתי.
            </p>
          )}
          <RegisterForm />
          <p className="text-center pt-2" style={{ color: C.muted }}>
            לפרטים: בני להט{' '}
            <a href="tel:0525708084" className="font-bold" style={{ color: C.brand }}>052-5708084</a>
          </p>
        </div>
      </section>
    </main>
  )
}
