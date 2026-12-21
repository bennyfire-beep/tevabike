// app/schools/page.tsx — "טבע בייק בבית הספר": the Gefen programme (28999) for
// principals, inclusion coordinators and counsellors. No prices and no school
// contact details on this page. Facts (programme number, group size, banner,
// WhatsApp link) live in lib/schools.ts.
import type { Metadata } from 'next'
import { existsSync } from 'node:fs'
import path from 'node:path'
import {
  SCHOOLS_GEFEN_PROGRAM,
  SCHOOLS_MAX_GROUP,
  SCHOOLS_BANNER,
  SCHOOLS_WHATSAPP_URL,
} from '@/lib/schools'
import SchoolLeadForm from './SchoolLeadForm'

export const metadata: Metadata = {
  title: 'טבע בייק בבית הספר — רכיבת אופני שטח | תוכנית גפ"ן 28999',
  description:
    'רכיבת אופני שטח בבית הספר. חוויה שנשארת עם הילדים הרבה אחרי השיעור. אנחנו מביאים את האופניים, הקסדות והמדריכים.',
  openGraph: {
    title: 'טבע בייק בבית הספר — אנחנו מגיעים עד אליכם',
    description: 'רכיבת אופני שטח בבית הספר. תוכנית גפ"ן מספר 28999.',
  },
}

// Colours taken from the Gefen 28999 flyer: magenta, near-black green and white.
const C = {
  purple: '#C2187F',      // flyer magenta, darkened for AA with white text and as text on white
  purpleDeep: '#031813',  // flyer dark band
  lavender: '#FDF2F8',
  line: '#F6D3E6',
  ink: '#0B1F1A',
  body: '#33413D',
  pink: '#CD2690',
}

// Checked at build time: until public/schools-banner.png is uploaded the hero
// shows a placeholder instead of a broken image.
const hasBanner = existsSync(path.join(process.cwd(), 'public', SCHOOLS_BANNER.replace(/^\//, '')))

const BENEFITS = [
  { icon: '💪', title: 'ביטחון עצמי', text: 'חוויות הצלחה אמיתיות, ילד שמצליח לעבור מכשול מרגיש שהוא יכול.' },
  { icon: '🌳', title: 'חוויית ילדות', text: 'תנועה, אוויר צח והנאה, בלי לחץ ובלי ציונים.' },
  { icon: '🔋', title: 'הפוגה מהשגרה', text: 'הפסקה מהכיתה שמחזירה אנרגיה וריכוז.' },
  { icon: '🤝', title: 'שייכות לילדים עם קושי בלימודים', text: 'כאן הם לא "התלמיד החלש", אלא הרוכב שמצליח. תחושת ביטחון ושייכות שלא תמיד מקבלים בכיתה.' },
  { icon: '👫', title: 'גיבוש כיתה', text: 'אתגרים משותפים, עידוד הדדי והובלה, כיתה שמתחזקת חברתית.' },
  { icon: '🧭', title: 'מיומנויות לחיים', text: 'קואורדינציה, שיווי משקל, ריכוז, קבלת החלטות ואחריות אישית.' },
]

const SPECIAL_FIT = [
  { icon: '🗣️', title: 'רכיבה כשפה נוספת', text: 'לילדים בכיתות תקשורת ובחינוך המיוחד, האופניים הם דרך לבטא את עצמם ולהצליח.' },
  { icon: '🌊', title: 'ויסות רגשי', text: 'הרכיבה עוזרת לשחרר מתחים ומאפשרת הבעה לא מילולית.' },
  { icon: '🧩', title: 'עוזרת בקשיים', text: 'ריכוז, התנהגות, חרדה ודימוי עצמי.' },
  { icon: '🤲', title: 'מדריכים עם ניסיון', text: 'ניסיון בעבודה עם אוכלוסיות מיוחדות, וקצב שמותאם לרמה התפקודית והרגשית של כל ילד.' },
]

const STEPS = [
  { letter: 'א', title: 'תרגילי בסיס', text: 'שיווי משקל, קואורדינציה והיכרות עם האופניים' },
  { letter: 'ב', title: 'רכיבה מודרכת', text: 'תרגול מיומנויות והתמודדות עם מכשולים' },
  { letter: 'ג', title: 'פעילות קבוצתית', text: 'שיתוף פעולה, הובלה ושיח חברתי' },
]

const HOW_IT_WORKS = [
  { icon: '🚵', title: 'מגיעים לבית הספר', text: 'אנחנו מגיעים אליכם עם אופניים, קסדות וצוות מדריכים, ומתחילים את השיעורים.' },
  { icon: '🗺️', title: 'מיפוי רוכבים', text: 'יש ילדים שעוד לא יודעים לרכוב? אנחנו עושים מיפוי ויודעים בדיוק מאיפה כל ילד מתחיל.' },
  { icon: '🎯', title: 'לימוד רכיבה פרטני', text: 'אפשר להקדיש כמה שעות וללמד את הילדים האלה לרכוב באופן פרטני.' },
  { icon: '🔧', title: 'מותאם בדיוק לכם', text: 'אנחנו מתאימים את עצמנו לכל בית ספר, לאופי שלו ולבקשות של היועצים. כל מה שקשור לאופניים, אנחנו יודעים לעשות.' },
]

const DETAILS = [
  { icon: '⏱️', label: 'משך', value: '45 או 90 דקות' },
  { icon: '📍', label: 'מקום', value: 'אזור בטוח בסביבת בית הספר' },
  { icon: '👥', label: 'קבוצה', value: `12 עד ${SCHOOLS_MAX_GROUP} רוכבים` },
  { icon: '🏫', label: 'מסגרות', value: 'חינוך רגיל, חינוך מיוחד, כיתות תקשורת ופעילות בלתי פורמלית' },
  { icon: '🩹', label: 'מדריכים', value: 'מדריכים מוסמכים עם תעודת עזרה ראשונה' },
  { icon: '🚲', label: 'ציוד', value: 'אופניים, קסדות ועזרי הדרכה מסופקים על ידינו' },
]

function WhatsAppButton() {
  return (
    <a
      href={SCHOOLS_WHATSAPP_URL}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center justify-center gap-2 rounded-2xl px-7 py-4 text-lg font-extrabold transition hover:opacity-90"
      style={{ background: '#25D366', color: '#0B2915', boxShadow: '0 6px 22px rgba(37,211,102,.38)' }}
    >
      <span aria-hidden="true">💬</span> דברו איתנו בוואטסאפ
    </a>
  )
}

export default function SchoolsPage() {
  return (
    <main dir="rtl" style={{ background: '#fff', color: C.ink }}>
      {/* ═══════════════ Hero ═══════════════ */}
      <section style={{ background: `linear-gradient(170deg, ${C.purpleDeep} 0%, #0B2A22 100%)`, color: '#fff' }}>
        <div className="mx-auto grid max-w-6xl items-center gap-8 px-5 py-12 md:grid-cols-2 md:py-20">
          <div>
            <span
              className="mb-5 inline-block rounded-full px-4 py-1.5 text-sm font-bold"
              style={{ background: '#fff', color: C.purple }}
            >
              {`תוכנית גפ"ן מספר ${SCHOOLS_GEFEN_PROGRAM}`}
            </span>
            <h1 className="mb-4 text-4xl font-black leading-tight md:text-6xl">אנחנו מגיעים עד אליכם</h1>
            <p className="mb-8 max-w-xl text-lg leading-relaxed md:text-xl" style={{ color: '#F3ECEF' }}>
              רכיבת אופני שטח בבית הספר. חוויה שנשארת עם הילדים הרבה אחרי השיעור.
            </p>
            <p className="mb-8 -mt-4 max-w-xl text-lg font-extrabold md:text-xl" style={{ color: C.pink }}>
              אנחנו נמצאים כבר ב-10 בתי ספר, רוצים שנגיע גם אליכם?
            </p>
            <div className="flex flex-wrap gap-3">
              <a
                href="#contact"
                className="inline-flex items-center justify-center rounded-2xl px-7 py-4 text-lg font-extrabold transition hover:opacity-90"
                style={{ background: '#fff', color: C.purple }}
              >
                רוצים את התוכנית?
              </a>
            </div>
          </div>

          {hasBanner ? (
            <img
              src={SCHOOLS_BANNER}
              alt="ילדים רוכבים על אופני שטח בחצר בית הספר עם מדריך של טבע בייק"
              className="w-full rounded-3xl object-cover shadow-2xl"
              style={{ aspectRatio: '4 / 5', maxHeight: 560 }}
            />
          ) : (
            <div
              role="img"
              aria-label="מקום לתמונה של התוכנית"
              className="flex w-full flex-col items-center justify-center rounded-3xl text-center"
              style={{ aspectRatio: '4 / 3', border: '2px dashed rgba(255,255,255,.45)', background: 'rgba(255,255,255,.08)', color: '#F3ECEF' }}
            >
              <span aria-hidden="true" style={{ fontSize: 64 }}>🚵‍♀️</span>
              <span className="mt-2 text-base font-bold">כאן תופיע תמונה</span>
            </div>
          )}
        </div>
      </section>

      {/* ═══════════════ באנר ═══════════════ */}
      <section className="px-5 pt-10 md:pt-14">
        <img
          src="/schools-rides-banner.jpg"
          width={1600}
          height={640}
          alt="היום רוכבים בבית הספר שלכם — טבע בייק מגיעים עד אליכם. הרכב של טבע בייק ושורת אופני שטח עם קסדות, מוכנים לשיעור"
          className="mx-auto block w-full max-w-6xl rounded-3xl shadow-xl"
          style={{ height: 'auto' }}
        />
      </section>

      {/* ═══════════════ פתיח ═══════════════ */}
      <section className="px-5 py-12 md:py-16">
        <p className="mx-auto max-w-3xl text-center text-lg leading-loose md:text-xl" style={{ color: C.body }}>
          רכיבה על אופניים היא הרבה יותר מספורט. היא נותנת לילדים תחושת חופש, הצלחה וגאווה, בתוך המסגרת של בית הספר ובמקום בטוח ומכיל. אנחנו מביאים את האופניים, הקסדות והמדריכים, והילדים מקבלים שעה שהם מחכים לה.
        </p>
      </section>

      {/* ═══════════════ מה הפרויקט נותן לילדים ═══════════════ */}
      <section className="px-5 py-12 md:py-16" style={{ background: C.lavender }} aria-labelledby="benefits-title">
        <div className="mx-auto max-w-6xl">
          <h2 id="benefits-title" className="mb-8 text-center text-3xl font-black md:text-4xl" style={{ color: C.purple }}>
            מה הפרויקט נותן לילדים
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {BENEFITS.map(b => (
              <li key={b.title} className="rounded-2xl bg-white p-6" style={{ border: `1px solid ${C.line}` }}>
                <div
                  aria-hidden="true"
                  className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl text-3xl"
                  style={{ background: C.lavender }}
                >
                  {b.icon}
                </div>
                <h3 className="mb-2 text-xl font-extrabold" style={{ color: C.ink }}>{b.title}</h3>
                <p className="text-base leading-relaxed" style={{ color: C.body }}>{b.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ═══════════════ למי התוכנית מתאימה במיוחד ═══════════════ */}
      <section
        className="px-5 py-12 md:py-16"
        style={{ background: `linear-gradient(160deg, ${C.purple} 0%, #8E0F5C 100%)`, color: '#fff' }}
        aria-labelledby="fit-title"
      >
        <div className="mx-auto max-w-6xl">
          <h2 id="fit-title" className="mb-8 text-center text-3xl font-black md:text-4xl">
            למי התוכנית מתאימה במיוחד
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2">
            {SPECIAL_FIT.map(f => (
              <li key={f.title} className="flex gap-4 rounded-2xl bg-white p-6" style={{ boxShadow: '0 8px 24px rgba(0,0,0,.12)' }}>
                <div
                  aria-hidden="true"
                  className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-3xl"
                  style={{ background: C.lavender }}
                >
                  {f.icon}
                </div>
                <div>
                  <h3 className="mb-2 text-xl font-extrabold" style={{ color: C.purple }}>{f.title}</h3>
                  <p className="text-base leading-relaxed" style={{ color: C.body }}>{f.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ═══════════════ איך נראה מפגש ═══════════════ */}
      <section className="px-5 py-12 md:py-16" aria-labelledby="session-title">
        <div className="mx-auto max-w-3xl">
          <h2 id="session-title" className="mb-8 text-center text-3xl font-black md:text-4xl" style={{ color: C.purple }}>
            איך נראה מפגש
          </h2>
          <ol className="relative">
            {STEPS.map((s, i) => (
              <li key={s.letter} className="relative flex gap-4 pb-8 last:pb-0">
                {i < STEPS.length - 1 && (
                  <span aria-hidden="true" className="absolute top-12 bottom-0 w-0.5" style={{ right: 23, background: C.line }} />
                )}
                <span
                  aria-hidden="true"
                  className="z-10 flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-xl font-black"
                  style={{ background: C.purple, color: '#fff' }}
                >
                  {s.letter}
                </span>
                <div className="pt-1.5">
                  <h3 className="mb-1 text-xl font-extrabold"><span className="sr-only">{s.letter}. </span>{s.title}</h3>
                  <p className="text-base leading-relaxed" style={{ color: C.body }}>{s.text}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-8 rounded-2xl px-5 py-4 text-center text-lg font-bold" style={{ background: C.lavender, color: C.purple }}>
            הקצב מותאם לכל קבוצה, בהדרגה וברגישות.
          </p>
        </div>
      </section>

      {/* ═══════════════ איך זה עובד ═══════════════ */}
      <section className="px-5 py-12 md:py-16" style={{ background: C.lavender }} aria-labelledby="how-title">
        <div className="mx-auto max-w-6xl">
          <h2 id="how-title" className="mb-8 text-center text-3xl font-black md:text-4xl" style={{ color: C.purple }}>
            איך זה עובד
          </h2>
          <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {HOW_IT_WORKS.map((h, i) => (
              <li key={h.title} className="rounded-2xl bg-white p-6" style={{ border: `1px solid ${C.line}` }}>
                <div className="mb-3 flex items-center gap-3">
                  <span aria-hidden="true" className="text-3xl">{h.icon}</span>
                  <span className="text-sm font-black" style={{ color: C.purple }}>{`שלב ${i + 1}`}</span>
                </div>
                <h3 className="mb-2 text-xl font-extrabold" style={{ color: C.ink }}>{h.title}</h3>
                <p className="text-base leading-relaxed" style={{ color: C.body }}>{h.text}</p>
              </li>
            ))}
          </ol>
          <div
            className="mx-auto mt-8 max-w-3xl rounded-2xl p-6 text-center"
            style={{ background: C.purpleDeep, color: '#fff' }}
          >
            <p className="mb-2 text-xl font-black md:text-2xl">כל מה שאנחנו צריכים זה את ההסכמה שלכם.</p>
            <p className="text-base leading-relaxed md:text-lg" style={{ color: '#F3ECEF' }}>
              <span aria-hidden="true">🛡️ </span>
              הפעילות כפופה למשרד החינוך ולהנחיות חוזר המנכ״ל.
            </p>
          </div>
        </div>
      </section>

      {/* ═══════════════ פרטי הפעילות ═══════════════ */}
      <section className="px-5 py-12 md:py-16" aria-labelledby="details-title">
        <div className="mx-auto max-w-5xl">
          <h2 id="details-title" className="mb-8 text-center text-3xl font-black md:text-4xl" style={{ color: C.purple }}>
            פרטי הפעילות
          </h2>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {DETAILS.map(d => (
              <div key={d.label} className="flex gap-4 rounded-2xl bg-white p-5" style={{ border: `1px solid ${C.line}` }}>
                <span aria-hidden="true" className="text-3xl">{d.icon}</span>
                <div>
                  <dt className="mb-1 text-sm font-bold" style={{ color: C.purple }}>{d.label}</dt>
                  <dd className="text-base font-semibold leading-relaxed" style={{ color: C.ink }}>{d.value}</dd>
                </div>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* ═══════════════ CTA ═══════════════ */}
      <section
        id="contact"
        className="px-5 py-14 md:py-20"
        style={{ background: `linear-gradient(170deg, #0B2A22 0%, ${C.purpleDeep} 100%)`, color: '#fff', scrollMarginTop: 72 }}
        aria-labelledby="cta-title"
      >
        <div className="mx-auto max-w-2xl">
          <h2 id="cta-title" className="mb-6 text-center text-3xl font-black md:text-4xl">רוצים את התוכנית בבית הספר שלכם?</h2>
          <div className="mb-8 flex justify-center">
            <WhatsAppButton />
          </div>
          <p className="mb-4 text-center text-base" style={{ color: '#F3ECEF' }}>או השאירו פרטים ונחזור אליכם:</p>
          <SchoolLeadForm />
        </div>
      </section>
    </main>
  )
}
