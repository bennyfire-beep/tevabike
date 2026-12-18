// app/yanuar-badarom/page.tsx — "ינואר בדרום", 3 ימי רכיבה 27–29.1.2027
// דף נחיתה: לו"ז, מה כלול, ציוד, תנאים וטופס הרשמה עם תשלום ב-iCredit לפי סוג החדר
// (lib/yanuar-badarom.ts, app/api/yanuar-badarom). אחרי תשלום iCredit מחזיר לכאן עם ?paid=1.

import type { Metadata } from 'next'
import RegisterForm from './RegisterForm'
import { ROOMS, testPaymentAllowed } from '@/lib/yanuar-badarom'

const HERO = '/trips/sovev-ramon.jpg'
const C = { dark: '#0C1814', brand: '#D4288A', greenMid: '#1F3D2A', card: '#152A1E', offWhite: '#F5F2EE', muted: '#D8E2DC' }

const TITLE = 'ינואר בדרום: 3 ימי רכיבה בערבה ובנגב'
const DESCRIPTION = 'רביעי–שישי 27–29.1.2027. נאות סמדר, שחרות, יוטבתה ושדה בוקר, לינה ביהל. חדר זוגי 1,600 ₪, יחיד 2,060 ₪.'

export const metadata: Metadata = {
  metadataBase: new URL('https://www.tevabike.com'),
  title: `${TITLE} — טבע בייק`,
  description: DESCRIPTION,
  alternates: { canonical: '/yanuar-badarom' },
  openGraph: { title: `${TITLE} — טבע בייק`, description: DESCRIPTION, url: '/yanuar-badarom', siteName: 'טבע בייק', type: 'website', locale: 'he_IL', images: [{ url: HERO }] },
}

const FACTS: [string, string][] = [
  ['📅 מתי', 'רביעי–שישי, 27–29 בינואר 2027'],
  ['🛏️ לינה', 'יהל, שני לילות'],
  ['📍 איפה', 'נאות סמדר · שחרות · יוטבתה · שדה בוקר'],
  ['🚐 יציאה', 'משגב, רביעי ב-06:00'],
]

const DAYS: { title: string; items: [string, string][] }[] = [
  { title: 'רביעי 27.1', items: [
    ['06:00', 'יציאה ממשגב דרומה'],
    ['11:00', 'הגעה לנאות סמדר ובדיקת אופניים'],
    ['11:30', 'רכיבה: סובב שחרות'],
    ['13:00', 'הפסקת צהריים'],
    ['16:00', 'בערך: סיום הרכיבה, נסיעה של כ-40 דקות ליהל וצ\'ק אין'],
    ['19:00', 'ארוחת ערב: סושי ביהל'],
  ] },
  { title: 'חמישי 28.1', items: [
    ['06:00', 'מדיטציה, מתיחות וחימום (לבחירה)'],
    ['07:00', 'ארוחת בוקר בחדר האוכל'],
    ['08:00', 'נסיעה לנאות סמדר'],
    ['08:30', 'רכיבה: נאות סמדר – שחרות – יוטבתה, הפסקת צהריים ב-13:00'],
    ['15:00', 'בערך: סיום ביוטבתה וחזרה ליהל'],
    ['ערב', 'חופשי: ארוחה ביהל או באילת (כ-45 דקות נסיעה)'],
  ] },
  { title: 'שישי 29.1', items: [
    ['06:00', 'יציאה מיהל לשדה בוקר (אולי כבר ב-05:00, נחליט במקום)'],
    ['08:00', 'בערך: לופ אבטיח והללויה, כ-20 ק"מ'],
    ['11:30', 'בערך: סיום ונסיעה צפונה, הביתה בסביבות 15:00'],
  ] },
]

const GEAR = [
  'קסדה (חובה)',
  'שלוקר של 2 ליטר לפחות',
  '2 ג\'לים או חטיפי אנרגיה ליום',
  '2–3 פנימיות, משאבה, מנופים וערכת תיקון',
  'שמן שרשרת וסט אלנים',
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

export default async function YanuarBadaromPage({ searchParams }: { searchParams: Promise<{ paid?: string; test?: string }> }) {
  const { paid, test } = await searchParams
  const showTest = test === '1' && testPaymentAllowed()
  return (
    <main dir="rtl" className="min-h-screen" style={{ background: C.dark, color: C.offWhite }}>
      <section className="relative overflow-hidden px-6 pt-28 pb-8">
        <div className="absolute inset-0" style={{ background: `radial-gradient(ellipse at top, ${C.brand}26, transparent 60%)` }} />
        <div className="relative max-w-2xl mx-auto space-y-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={HERO} alt="רוכבי טבע בייק במדבר" className="w-full rounded-2xl border shadow-lg" style={{ borderColor: `${C.brand}55` }} />
          <p className="font-bold tracking-widest text-sm" style={{ color: C.brand }}>טבע בייק · 3 ימים · 2 לילות</p>
          <h1 className="text-4xl sm:text-5xl font-black leading-tight">{TITLE}</h1>
          <p className="text-lg leading-relaxed" style={{ color: C.muted }}>
            שלושה ימי רכיבה במדבר: סובב שחרות, נאות סמדר עד יוטבתה, ולופ אבטיח והללויה בשדה בוקר. לינה ביהל.
          </p>
        </div>
      </section>

      {paid === '1' && (
        <section className="px-6 pb-8">
          <div className="max-w-2xl mx-auto rounded-2xl border-2 p-6 text-center" style={{ borderColor: C.brand, background: `${C.brand}14` }}>
            <p className="text-2xl font-black mb-2">התשלום התקבל, נתראה בדרום! 🎉</p>
            <p style={{ color: C.muted }}>חשבונית מס קבלה נשלחת אליך במייל. פרטים נוספים וציוד יגיעו לפני הטיול.</p>
          </div>
        </section>
      )}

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
          <Card title='🕗 לו"ז'>
            <div className="space-y-5">
              {DAYS.map((d) => (
                <div key={d.title}>
                  <h3 className="font-bold mb-2" style={{ color: C.brand }}>{d.title}</h3>
                  <ul className="space-y-2">
                    {d.items.map(([t, what]) => (
                      <li key={t + what} className="flex gap-3">
                        <span className="font-bold shrink-0 w-14">{t}</span>
                        <span style={{ color: C.muted }}>{what}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <p className="text-sm mt-4" style={{ color: '#7E948A' }}>
              זמני הנסיעה משוערים. המסלול יכול להשתנות לפי מזג האוויר, קצב הקבוצה ושיקול דעת המדריך.
            </p>
          </Card>

          <Card title="💰 מחיר ומה כלול">
            <ul className="list-disc pr-5 space-y-1" style={{ color: C.muted }}>
              <li>{ROOMS.double.label}: {ROOMS.double.price.toLocaleString('he-IL')} ₪ לאדם · {ROOMS.single.label}: {ROOMS.single.price.toLocaleString('he-IL')} ₪ (כולל מע&quot;מ)</li>
              <li>כלול: הסעות ותמיכה במסלולים, לינה ביהל, 2 ארוחות בוקר, כריכים לרכיבה</li>
              <li>לא כלול: ארוחות צהריים וערב</li>
              <li>הטיול יוצא במינימום 8 נרשמים</li>
            </ul>
          </Card>

          <Card title="💪 למי מתאים?">
            <p style={{ color: C.muted }}>רוכבים מנוסים בכושר טוב, שרגילים לרכיבות שטח ארוכות ולטיפוסים.</p>
          </Card>

          <Card title="🎒 ציוד חובה בתיק נפרד">
            <ul className="list-disc pr-5 space-y-1" style={{ color: C.muted }}>{GEAR.map((g) => <li key={g}>{g}</li>)}</ul>
          </Card>

          <Card title="📋 תנאי ביטול ואחריות">
            <p className="mb-2" style={{ color: C.muted }}>
              ביטול לפי חוק הגנת הצרכן: אפשר לבטל תוך 14 יום מההרשמה, אם נשארו לפחות 7 ימים שאינם ימי מנוחה עד הטיול,
              בדמי ביטול של 5% מהמחיר או 100 ₪, הנמוך מביניהם. כשזכות זו חלה, היא גוברת על המדרגות שלמטה.
            </p>
            <ul className="list-disc pr-5 space-y-1 mb-3" style={{ color: C.muted }}>{CANCEL.map((c) => <li key={c}>{c}</li>)}</ul>
            <p className="text-sm" style={{ color: C.muted }}>
              טבע בייק אינה אחראית לפציעות, לנזק לרכוש או לאופניים גנובים. כל רוכב/ת אחראי/ת לכשירותו הרפואית, ועלות
              פינוי, אם יידרש, על המשתתף.
            </p>
          </Card>

          <RegisterForm showTest={showTest} />

          <p className="text-center pt-2" style={{ color: C.muted }}>
            לפרטים: בני להט{' '}
            <a href="tel:0525708084" className="font-bold" style={{ color: C.brand }}>052-5708084</a>
          </p>
        </div>
      </div>
    </main>
  )
}
