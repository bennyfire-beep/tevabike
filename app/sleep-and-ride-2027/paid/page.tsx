// app/sleep-and-ride-2027/paid/page.tsx — iCredit's RedirectURL after a
// successful payment (?Token=<public sale token>). The WhatsApp group invite is
// shown ONLY when the IPN verified the payment and the invoice was issued.

import type { Metadata } from 'next'
import Link from 'next/link'
import { ARRIVAL, CAMP_PLACE, EVENT_SLUG, GEAR_PDF, PAGE_PATH, PICKUP, TABLE } from '@/lib/sleep-ride-2027'
import { getPaidEvent, registrationStateByToken } from '@/lib/paid-events'
import WhatsappGroupInvite from '@/components/WhatsappGroupInvite'
import PaidStatus, { Invoice } from './PaidStatus'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Sleep & Ride: התשלום התקבל — טבע בייק',
  robots: { index: false, follow: false },
}

export default async function SleepRidePaidPage({ searchParams }: { searchParams: Promise<{ Token?: string; token?: string }> }) {
  const sp = await searchParams
  const token = sp.Token ?? sp.token ?? null
  const [state, event] = await Promise.all([registrationStateByToken(TABLE, token), getPaidEvent(EVENT_SLUG)])
  const title = event?.title ?? 'מחנה Sleep & Ride'

  return (
    <main dir="rtl" className="min-h-screen flex items-center justify-center px-6 py-12 bg-[#EAE6E1] text-[var(--dark)]">
      <div className="max-w-lg w-full rounded-3xl bg-white p-8 text-center space-y-5 shadow-sm">
        <div>
          <p className="text-3xl font-black mb-3">התשלום התקבל! 🎉</p>
          <p>המקום ב{title} שמור. מייל אישור עם כל הפרטים בדרך אליכם.</p>
          <p className="mt-2 text-sm">{CAMP_PLACE} · {ARRIVAL} · {PICKUP}</p>
        </div>

        {state.state === 'paid' && (
          <>
            {event?.whatsapp_group_url && <WhatsappGroupInvite title={title} url={event.whatsapp_group_url} />}
            <Invoice number={state.documentNumber} url={state.documentUrl} />
          </>
        )}
        {state.state === 'pending' && token && <PaidStatus token={token} title={title} />}

        <div className="flex flex-col gap-3">
          <a href={GEAR_PDF} download className="rounded-xl px-6 py-3 font-bold border-2 border-[var(--dark)]">📄 רשימת הציוד (PDF)</a>
          <Link href={PAGE_PATH} className="rounded-xl px-6 py-3 font-bold text-white bg-[var(--brand)]">לעמוד המחנה</Link>
        </div>
      </div>
    </main>
  )
}
