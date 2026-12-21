// app/open-session/paid/page.tsx — iCredit's RedirectURL after a successful
// payment (?Token=<public sale token>). The WhatsApp group invite is shown
// ONLY when the IPN verified the payment and the invoice was issued.

import type { Metadata } from 'next'
import Link from 'next/link'
import { DATE_LABEL, END, EVENT_SLUG, PAGE_PATH, PLACE, START, TABLE, TITLE } from '@/lib/open-session'
import { getPaidEvent, registrationStateByToken } from '@/lib/paid-events'
import WhatsappGroupInvite from '@/components/WhatsappGroupInvite'
import PaidStatus, { Invoice } from './PaidStatus'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Open Session & Burger: התשלום התקבל — טבע בייק',
  robots: { index: false, follow: false },
}

export default async function OpenSessionPaidPage({ searchParams }: { searchParams: Promise<{ Token?: string; token?: string }> }) {
  const sp = await searchParams
  const token = sp.Token ?? sp.token ?? null
  const [state, event] = await Promise.all([registrationStateByToken(TABLE, token), getPaidEvent(EVENT_SLUG)])
  const title = event?.title ?? TITLE

  return (
    <main dir="rtl" className="min-h-screen flex items-center justify-center px-6 py-12 bg-[#EAE6E1] text-[var(--dark)]">
      <div className="max-w-lg w-full rounded-3xl bg-white p-8 text-center space-y-5 shadow-sm">
        <div>
          <p className="text-3xl font-black mb-3">התשלום התקבל! 🎉</p>
          <p>המקום ב־{title} שמור. מייל אישור עם כל הפרטים בדרך אליכם.</p>
          <p className="mt-2 text-sm">{PLACE} · {DATE_LABEL}, {START} עד {END} בערך</p>
          <p className="mt-2 text-sm">להביא: אופניים תקינים, קסדה ומיגון.</p>
        </div>

        {state.state === 'paid' && (
          <>
            {event?.whatsapp_group_url && <WhatsappGroupInvite title={title} url={event.whatsapp_group_url} />}
            <Invoice number={state.documentNumber} url={state.documentUrl} />
          </>
        )}
        {state.state === 'pending' && token && <PaidStatus token={token} title={title} />}

        <Link href={PAGE_PATH} className="block rounded-xl px-6 py-3 font-bold text-white bg-[var(--brand)]">לעמוד המפגש</Link>
      </div>
    </main>
  )
}
