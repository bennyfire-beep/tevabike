// app/pay/[code]/page.tsx — the link the customer gets. Shows the amount and
// what it is for, takes name and email for the invoice, and moves on to iCredit.
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { shekels } from '@/lib/payment-links'
import { getLinkByCode } from '@/lib/payment-links-server'
import PayCard from './PayCard'
import PayForm from './PayForm'

export const dynamic = 'force-dynamic'

// Same preview for every link: WhatsApp shows it, so no amount or name here.
export const metadata: Metadata = {
  title: 'תשלום מאובטח — טבע בייק',
  description: 'תשלום בכרטיס אשראי לטבע בייק',
  robots: { index: false, follow: false },
}

type Props = { params: Promise<{ code: string }>; searchParams: Promise<{ payment?: string }> }

export default async function PayPage({ params, searchParams }: Props) {
  const link = await getLinkByCode((await params).code)
  if (!link) notFound()
  const failed = (await searchParams).payment === 'failed'

  return (
    <PayCard>
      <div>
        <p className="text-sm" style={{ color: '#C9D3E3' }}>תשלום לטבע בייק עבור</p>
        <h1 className="text-xl font-bold mt-1 break-words">{link.description}</h1>
        <p className="text-5xl font-black mt-4">{shekels(link.amount)}</p>
        <p className="text-xs mt-1" style={{ color: '#C9D3E3' }}>כולל מע״מ</p>
      </div>
      {link.status === 'open' ? (
        <>
          {failed && <p role="alert" className="text-sm font-bold" style={{ color: '#FFB4A8' }}>התשלום לא עבר. אפשר לנסות שוב.</p>}
          <PayForm code={link.code} name={link.customer_name ?? ''} />
        </>
      ) : link.status === 'paid' ? (
        <p className="text-lg font-bold">התשלום הזה כבר בוצע. תודה!</p>
      ) : (
        <p className="text-lg font-bold">הקישור בוטל. לפרטים: בני <a className="underline" href="tel:0525708084">052-5708084</a></p>
      )}
    </PayCard>
  )
}
