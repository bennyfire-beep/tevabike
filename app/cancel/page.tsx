// app/cancel/page.tsx — "ביטול עסקה", linked from the home page: how to cancel
// and a request form for every activity. Store orders go to /shop/cancel.
import type { Metadata } from 'next'
import { CANCEL_EMAIL, CANCEL_PHONE, LEGAL_BASIS, cancellationTerms } from '@/lib/cancellation'
import CancelForm from './CancelForm'

export const metadata: Metadata = {
  title: 'ביטול עסקה — טבע בייק',
  description: 'ביטול הרשמה למחנה, לטיול, לסדנה או לחוג של טבע בייק: טופס, טלפון ומייל.',
}

const link = 'underline font-bold'

export default function CancelPage() {
  // The two kinds differ only in how long before the activity the right ends.
  const [when, fee, refund, special] = cancellationTerms('leisure', 'הפעילות')
  return (
    <main dir="rtl" className="min-h-screen" style={{ background: '#0C1814', color: '#F5F2EE' }}>
      <div className="max-w-xl mx-auto px-6 py-14 space-y-8">
        <div>
          <h1 className="text-3xl font-black mb-3">ביטול עסקה</h1>
          <p className="leading-relaxed" style={{ color: '#D8E2DC' }}>
            רוצים לבטל הרשמה למחנה, לטיול, לסדנה, לקורס או לחוג? שלחו את הטופס, התקשרו{' '}
            <a href="tel:0525708084" className={link}>{CANCEL_PHONE}</a> או כתבו למייל{' '}
            <a href={`mailto:${CANCEL_EMAIL}`} className={link}>{CANCEL_EMAIL}</a>.
          </p>
          <p className="mt-2" style={{ color: '#D8E2DC' }}>
            הזמנתם מוצר מהחנות? <a href="/shop/cancel" className={link}>טופס הביטול של החנות</a>
          </p>
        </div>

        <CancelForm />

        <section aria-labelledby="terms-h" className="rounded-2xl p-5 border space-y-2 text-sm leading-relaxed" style={{ background: '#152A1E', borderColor: '#1F3D2A', color: '#D8E2DC' }}>
          <h2 id="terms-h" className="text-lg font-black" style={{ color: '#F5F2EE' }}>מה מגיע לכם לפי החוק</h2>
          <p>{when} בסדנאות ובקורסים מספיקים יומיים שאינם ימי מנוחה.</p>
          <p>{fee}</p>
          <p>{refund}</p>
          <p>{special}</p>
          <p>במנוי חודשי ובטיולים לחו״ל הכללים אחרים. שלחו את הטופס ונחזור אליכם.</p>
          <p>{LEGAL_BASIS} התנאים המלאים של כל פעילות כתובים בעמוד שלה.</p>
        </section>
      </div>
    </main>
  )
}
