// app/darom-2027/paid/page.tsx — iCredit's RedirectURL after a successful payment.
// iCredit appends ?Token=<public sale token>. The registration is looked up by
// it on the server; the WhatsApp group invite is shown ONLY when the IPN
// verified the payment and the invoice was issued. Before that, PaidStatus
// polls until it is. Without a known token the page only thanks the rider.

import type { Metadata } from 'next'
import Link from 'next/link'
import { EVENT_SLUG, TRIP_TITLE } from '@/lib/darom-2027'
import { getPaidEvent, registrationStateByToken } from '@/lib/paid-events'
import WhatsappGroupInvite from '@/components/WhatsappGroupInvite'
import PaidStatus, { Invoice } from './PaidStatus'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: `${TRIP_TITLE}: התשלום התקבל — טבע בייק`,
  robots: { index: false, follow: false },
}

export default async function Darom2027PaidPage({ searchParams }: { searchParams: Promise<{ Token?: string; token?: string }> }) {
  const sp = await searchParams
  const token = sp.Token ?? sp.token ?? null
  const [state, event] = await Promise.all([registrationStateByToken('darom_2027_registrations', token), getPaidEvent(EVENT_SLUG)])
  const title = event?.title ?? TRIP_TITLE

  return (
    <main dir="rtl" className="min-h-screen flex items-center justify-center px-6 py-12" style={{ background: '#0B1628', color: '#F4EBDD' }}>
      <div className="max-w-lg w-full rounded-2xl border-2 p-8 text-center space-y-5" style={{ borderColor: '#D9A25F', background: '#162A49' }}>
        <div>
          <p className="text-3xl font-black mb-3">התשלום התקבל! 🎉</p>
          <p style={{ color: '#C9D3E3' }}>המקום שלך ב{title} שמור. מייל אישור עם כל הפרטים בדרך אליך.</p>
        </div>

        {state.state === 'paid' && (
          <>
            {event?.whatsapp_group_url && <WhatsappGroupInvite title={title} url={event.whatsapp_group_url} />}
            <Invoice number={state.documentNumber} url={state.documentUrl} />
          </>
        )}
        {state.state === 'pending' && token && <PaidStatus token={token} title={title} />}

        <Link href="/" className="inline-block rounded-xl px-6 py-3 font-bold" style={{ background: '#D4288A', color: '#fff' }}>
          לדף הבית
        </Link>
      </div>
    </main>
  )
}
