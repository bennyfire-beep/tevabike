// app/gift/page.tsx — buying a gift card.
import type { Metadata } from 'next'
import { GOOD_FOR, VALID_YEARS } from '@/lib/gift-cards'
import GiftForm from './GiftForm'

export const metadata: Metadata = {
  title: 'גיפט קארד — טבע בייק',
  description: `מתנה לרוכבים: גיפט קארד דיגיטלי למימוש על ${GOOD_FOR}. מגיע למייל אחרי התשלום.`,
}

const TERMS = [
  `הכרטיס למימוש בטבע בייק על ${GOOD_FOR}. הוא לא תקף לאביזרים מהחנות.`,
  `הכרטיס בתוקף ${VALID_YEARS} שנים מיום הקנייה. אפשר לממש אותו בכמה פעמים, והיתרה נשמרת.`,
  'ההרשמה לפעילות היא לפי המקום הפנוי והמחיר ביום המימוש.',
  'למימוש שולחים לבני את קוד הכרטיס בוואטסאפ או בטלפון: 052-5708084.',
  'אפשר לבטל כרטיס שלא מומש בתוך 14 יום מהקנייה, בהודעה לבני. דמי הביטול הם 5% מהסכום או 100 ₪, לפי הנמוך.',
  'מי שמחזיק בקישור או בקוד יכול לממש את הכרטיס, אז כדאי לשמור עליהם.',
]

export default async function GiftPage({ searchParams }: { searchParams: Promise<{ payment?: string }> }) {
  const failed = (await searchParams).payment === 'failed'
  return (
    <main dir="rtl" className="min-h-screen px-5 pt-12 pb-28" style={{ background: '#0C1814', color: '#F5F2EE' }}>
      <div className="max-w-4xl mx-auto">
        <h1 className="text-4xl sm:text-5xl font-black">תנו להם לרכוב</h1>
        <p className="mt-3 mb-10 text-lg max-w-xl leading-relaxed" style={{ color: '#C5D2CB' }}>
          גיפט קארד דיגיטלי למימוש על {GOOD_FOR}. משלמים, ומיד מקבלים קישור לכרטיס שאפשר לשלוח בוואטסאפ.
        </p>
        <GiftForm failed={failed} />
        <section className="mt-14 pt-8 border-t" style={{ borderColor: '#1F3D2A' }}>
          <h2 className="text-xl font-black mb-4">תנאי הכרטיס</h2>
          <ul className="space-y-2 list-disc pr-5 leading-relaxed" style={{ color: '#C5D2CB' }}>
            {TERMS.map((t) => <li key={t}>{t}</li>)}
          </ul>
        </section>
      </div>
    </main>
  )
}
