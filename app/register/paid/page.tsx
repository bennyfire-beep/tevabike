// app/register/paid/page.tsx — iCredit's RedirectURL after the standing order
// (הוראת קבע) for a club was set up. iCredit appends ?Token=<public sale
// token>; the subscription is looked up by it on the server. Until the IPN
// is verified, PaidStatus polls /api/register/status.

import type { Metadata } from 'next'
import Link from 'next/link'
import { clubStateByToken } from '@/lib/club-payment-server'
import PaidStatus, { Invoice } from './PaidStatus'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'ההרשמה הושלמה — טבע בייק',
  robots: { index: false, follow: false },
}

export default async function RegisterPaidPage({ searchParams }: { searchParams: Promise<{ Token?: string; token?: string }> }) {
  const sp = await searchParams
  const token = sp.Token ?? sp.token ?? null
  const state = await clubStateByToken(token)

  return (
    <main dir="rtl" className="min-h-screen bg-stone-950 text-stone-100 flex items-center justify-center p-6">
      <div className="max-w-md w-full text-center space-y-4">
        <div className="text-5xl">🚵</div>
        <h1 className="text-2xl font-bold text-lime-400">ההרשמה והתשלום הושלמו!</h1>
        <p className="text-stone-300 leading-relaxed">
          הוראת הקבע נקלטה. החיוב החודשי יתבצע אוטומטית בכרטיס האשראי, וחשבונית תישלח אליך במייל בכל חודש.
          נשבץ לקבוצה המתאימה וניצור קשר עם כל הפרטים.
        </p>
        {state.state === 'active' && <Invoice number={state.documentNumber} url={state.documentUrl} />}
        {state.state === 'pending' && token && <PaidStatus token={token} />}
        <p className="text-xs text-stone-500">
          לביטול המנוי: הודעה 14 יום לפני החיוב הבא, לבני (052-5708084) או לטל ברקן (050-5358071).
        </p>
        <Link href="/" className="inline-block mt-2 text-lime-400 underline">חזרה לאתר</Link>
      </div>
    </main>
  )
}
