// app/haifa/page.tsx — קבוצת אנדורו חדשה בחיפה לילדות ולילדים בגילאי 8–11
import type { Metadata } from 'next'
import {
  HAIFA_AGES,
  HAIFA_DAY_LABEL,
  HAIFA_GEAR,
  HAIFA_MEETING_POINT,
  HAIFA_OPENING,
  HAIFA_PRICE,
  HAIFA_RATIO,
  HAIFA_TIME,
  HAIFA_COORDINATOR,
  HAIFA_PHONE,
  HAIFA_REGISTER_URL,
  HAIFA_WHATSAPP_URL,
} from '@/lib/haifa'

export const metadata: Metadata = {
  title: 'קבוצת אנדורו לילדים בחיפה — טבע בייק',
  description:
    'החורף הזה הילדים חוזרים לשטח. קבוצת אנדורו ורכיבת שטח חדשה בחיפה לילדות ולילדים בגילאי 8–11, עם המדריכים של טבע בייק — מאז 2012.',
  openGraph: {
    title: 'קבוצת אנדורו לילדים בחיפה — טבע בייק',
    description: 'החורף הזה הילדים חוזרים לשטח. גילאי 8–11. שלחו "חיפה" בוואטסאפ.',
    images: ['/haifa/5-group.jpg'],
  },
}

const C = {
  brand: '#D4288A',
  purple: '#7B2CBF',
  dark: '#14081F',
  offWhite: '#F5F2EE',
  muted: '#D9CCE6',
}

// Order follows the campaign carousel. Slides 1–4 are AI-generated
// illustrations and must never be presented as photos of real training.
const SLIDES = [
  { src: '/haifa/1-screen.jpg', alt: 'ילד מביט מהחלון על אופני הרים — המחשה' },
  { src: '/haifa/2-friends.jpg', alt: 'שני רוכבים צעירים עושים כיף-אגרוף בשביל — המחשה' },
  { src: '/haifa/3-success.jpg', alt: 'ילדה עוברת שורש בשביל ומדריך מעודד — המחשה' },
  { src: '/haifa/4-technical.jpg', alt: 'רוכב צעיר בסיבוב בשביל — המחשה' },
]

const POINTS = [
  { emoji: '🌳', title: 'בחוץ, בשטח', text: 'רכיבה בשבילים ובטבע — גם בחורף, כשקל להישאר מול המסך.' },
  { emoji: '🤝', title: 'קבוצה קבועה', text: 'אותם חברים בכל אימון. מחכים אחד לשני בעלייה ומעודדים בירידה.' },
  { emoji: '🛑', title: 'שליטה ובטיחות', text: 'בלימה, עמידה, פנייה, עליות וירידות — מהבסיס ובהדרגה.' },
  { emoji: '🏆', title: 'בקצב של כל אחד', text: 'אתגר שמתאים לכל ילד וילדה, בלי לחץ ובלי השוואות.' },
]

function WhatsAppButton({ big = false }: { big?: boolean }) {
  return (
    <a
      href={HAIFA_WHATSAPP_URL}
      target="_blank"
      rel="noreferrer"
      className={`inline-block rounded-xl font-bold transition hover:opacity-90 ${big ? 'px-8 py-4 text-lg' : 'px-6 py-3'}`}
      style={{ background: C.brand, color: '#fff' }}
    >
      💬 שלחו &quot;חיפה&quot; בוואטסאפ
    </a>
  )
}

export default function HaifaPage() {
  return (
    <main dir="rtl" className="min-h-screen" style={{ background: C.dark, color: C.offWhite }}>
      {/* Hero */}
      <section className="relative overflow-hidden px-6 pt-16 pb-12 text-center">
        <div
          className="absolute inset-0"
          style={{ background: `radial-gradient(ellipse at top, ${C.purple}55, transparent 65%)` }}
        />
        <div className="relative max-w-2xl mx-auto space-y-5">
          <p className="font-bold tracking-widest text-sm" style={{ color: '#F06BB5' }}>
            🆕 סניף חדש · חיפה
          </p>
          <h1 className="text-4xl md:text-5xl font-black leading-tight">
            החורף הזה הילדים<br />
            <span style={{ color: '#F06BB5' }}>חוזרים לשטח</span>
          </h1>
          <p className="text-lg" style={{ color: C.muted }}>
            נפתחת קבוצת אנדורו ורכיבת שטח בחיפה לילדות ולילדים בגילאי {HAIFA_AGES}.
            עם המדריכים של טבע בייק — מועדון אופני הרים שמדריך ילדים ונוער מאז 2012.
          </p>
          <div className="flex gap-3 justify-center flex-wrap pt-2">
            <WhatsAppButton big />
            <a
              href={HAIFA_REGISTER_URL}
              className="inline-block rounded-xl px-8 py-4 text-lg font-bold border transition hover:bg-white/10"
              style={{ borderColor: `${C.offWhite}55`, color: C.offWhite }}
            >
              הרשמה באתר
            </a>
          </div>
        </div>
      </section>

      {/* Story images */}
      <section className="px-4 pb-4">
        <div className="max-w-5xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-3">
          {SLIDES.map((s) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={s.src} src={s.src} alt={s.alt} loading="lazy" className="w-full rounded-xl" />
          ))}
        </div>
        <p className="max-w-5xl mx-auto text-xs mt-2" style={{ color: `${C.muted}99` }}>
          התמונות להמחשה.
        </p>
      </section>

      {/* What it is */}
      <section className="px-6 py-12">
        <div className="max-w-4xl mx-auto">
          <h2 className="text-2xl md:text-3xl font-black text-center mb-8">מה עושים בקבוצה?</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            {POINTS.map((p) => (
              <div
                key={p.title}
                className="rounded-2xl p-5"
                style={{ background: '#ffffff0d', border: `1px solid ${C.purple}66` }}
              >
                <div className="text-3xl mb-2">{p.emoji}</div>
                <div className="font-bold text-lg mb-1">{p.title}</div>
                <div style={{ color: C.muted }}>{p.text}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Details + group photo */}
      <section className="px-6 py-12" style={{ background: '#0000004d' }}>
        <div className="max-w-4xl mx-auto grid md:grid-cols-2 gap-8 items-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/haifa/5-group.jpg" alt="קבוצת רוכבים צעירים של טבע בייק" loading="lazy" className="w-full rounded-2xl" />
          <div className="space-y-4">
            <h2 className="text-2xl md:text-3xl font-black">הפרטים</h2>
            <ul className="space-y-2 text-lg">
              <li>👧👦 ילדות וילדים בגילאי {HAIFA_AGES}</li>
              <li>🚵 רכיבת שטח ואנדורו</li>
              <li>🗓️ החוג ייפתח {HAIFA_OPENING}</li>
              <li>📅 יום {HAIFA_DAY_LABEL}, <span dir="ltr">{HAIFA_TIME}</span></li>
              <li>📍 {HAIFA_MEETING_POINT}</li>
              <li>💰 ₪{HAIFA_PRICE} לחודש</li>
              <li>👥 {HAIFA_RATIO}</li>
              <li>🎒 להביא: {HAIFA_GEAR.join(', ')}</li>
              <li>🏅 טבע בייק — חינוך והעצמה דרך רכיבת אופניים, מאז 2012</li>
            </ul>
            <p style={{ color: C.muted }}>
              שאלות? {HAIFA_COORDINATOR}, רכז הקבוצה, עונה בוואטסאפ.
            </p>
            <div className="pt-2">
              <WhatsAppButton />
            </div>
            <p className="text-sm" style={{ color: C.muted }}>
              {HAIFA_COORDINATOR} · <a href={`tel:${HAIFA_PHONE.replace(/-/g, '')}`} className="underline" dir="ltr">{HAIFA_PHONE}</a>
            </p>
          </div>
        </div>
      </section>

      {/* Closing CTA */}
      <section className="px-6 py-14 text-center">
        <div className="max-w-xl mx-auto space-y-4">
          <h2 className="text-2xl md:text-3xl font-black">רוצים לשמוע עוד?</h2>
          <p style={{ color: C.muted }}>שלחו את המילה &quot;חיפה&quot; בוואטסאפ לטל, ונחזור אליכם עם כל הפרטים.</p>
          <WhatsAppButton big />
          <p className="text-sm pt-2">
            <a href={HAIFA_REGISTER_URL} className="underline" style={{ color: C.muted }}>
              או השאירו פרטים בטופס ההרשמה ←
            </a>
          </p>
        </div>
      </section>
    </main>
  )
}
