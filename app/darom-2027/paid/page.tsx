// app/darom-2027/paid/page.tsx — iCredit's RedirectURL after a successful payment.
// This page only thanks the rider: the payment itself is recorded by the IPN
// listener (app/api/darom-2027/ipn), which verifies it with iCredit first.

import type { Metadata } from 'next'
import Link from 'next/link'
import { TRIP_TITLE } from '@/lib/darom-2027'

export const metadata: Metadata = {
  title: `${TRIP_TITLE}: התשלום התקבל — טבע בייק`,
  robots: { index: false, follow: false },
}

export default function Darom2027PaidPage() {
  return (
    <main dir="rtl" className="min-h-screen flex items-center justify-center px-6" style={{ background: '#0C1814', color: '#F5F2EE' }}>
      <div className="max-w-md w-full rounded-2xl border-2 p-8 text-center" style={{ borderColor: '#D4288A', background: '#D4288A14' }}>
        <p className="text-3xl font-black mb-3">התשלום התקבל! 🎉</p>
        <p className="mb-2" style={{ color: '#D8E2DC' }}>המקום שלך ב{TRIP_TITLE} שמור.</p>
        <p className="mb-6" style={{ color: '#D8E2DC' }}>חשבונית מס קבלה נשלחת אליך במייל. פרטים נוספים לקראת הטיול נשלח בהמשך.</p>
        <Link href="/" className="inline-block rounded-xl px-6 py-3 font-bold" style={{ background: '#D4288A', color: '#fff' }}>
          לדף הבית
        </Link>
      </div>
    </main>
  )
}
