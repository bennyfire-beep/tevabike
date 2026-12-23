// app/pay/[code]/paid/page.tsx — iCredit's RedirectURL after a payment. Says
// "התקבל" only once the IPN verified the sale; until then PaidStatus polls.
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { shekels } from '@/lib/payment-links'
import { getLinkByCode } from '@/lib/payment-links-server'
import PayCard from '../PayCard'
import PaidStatus from './PaidStatus'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'אישור תשלום — טבע בייק',
  robots: { index: false, follow: false },
}

export default async function PaidPage({ params }: { params: Promise<{ code: string }> }) {
  const link = await getLinkByCode((await params).code)
  if (!link) notFound()
  return (
    <PayCard>
      <PaidStatus code={link.code} paid={link.status === 'paid'} />
      <p style={{ color: '#C9D3E3' }}>{link.description} · {shekels(link.amount)}</p>
    </PayCard>
  )
}
