// app/hakpatzot/paid/page.tsx — iCredit's RedirectURL after a successful payment.
// iCredit appends ?Token=<public sale token>. The submission is looked up by
// it on the server; the WhatsApp group invite is shown ONLY when the IPN
// verified the payment and the invoice was issued. Before that, PaidStatus
// polls until it is. Without a known token the page only thanks the rider.

import type { Metadata } from 'next'
import Link from 'next/link'
import { EVENT_SLUG, hakpatzotStateByToken } from '@/lib/hakpatzot-server'
import { getPaidEvent } from '@/lib/paid-events'
import WhatsappGroupInvite from '@/components/WhatsappGroupInvite'
import PaidStatus, { Invoice } from './PaidStatus'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'הקפצות: התשלום התקבל — טבע בייק',
  robots: { index: false, follow: false },
}

export default async function HakpatzotPaidPage({ searchParams }: { searchParams: Promise<{ Token?: string; token?: string }> }) {
  const sp = await searchParams
  const token = sp.Token ?? sp.token ?? null
  const [state, event] = await Promise.all([hakpatzotStateByToken(token), getPaidEvent(EVENT_SLUG)])
  const title = event?.title ?? 'הקפצות'

  return (
    <main dir="rtl" className="min-h-screen flex items-center justify-center px-6 py-12" style={{ background: '#1B1220', color: '#F4EBDD' }}>
      <div className="max-w-lg w-full rounded-2xl border-2 p-8 text-center space-y-5" style={{ borderColor: '#D4288A', background: '#241A28' }}>
        <div>
          <p className="text-3xl font-black mb-3">התשלום התקבל! 🎉</p>
          <p style={{ color: '#C9D3E3' }}>המקום שלך ל{title} שמור. מייל אישור עם כל הפרטים בדרך אליך.</p>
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
