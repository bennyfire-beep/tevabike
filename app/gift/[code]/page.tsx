// app/gift/[code]/page.tsx — the gift itself. The buyer lands here from iCredit
// and forwards this link; whoever opens it sees the card and what is left on it.
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { shekels } from '@/lib/payment-links'
import { GOOD_FOR, hebDate, showCode } from '@/lib/gift-cards'
import { getGiftByCode } from '@/lib/gift-cards-server'
import GiftCardFace from '../GiftCardFace'
import ShareGift from './ShareGift'
import WaitForPayment from './WaitForPayment'

export const dynamic = 'force-dynamic'

// Same preview for every card, so WhatsApp does not give the amount away.
export const metadata: Metadata = {
  title: 'קיבלת מתנה מטבע בייק 🎁',
  description: 'פותחים ורואים מה מחכה לך',
  robots: { index: false, follow: false },
}

export default async function GiftCardPage({ params }: { params: Promise<{ code: string }> }) {
  const gift = await getGiftByCode((await params).code)
  if (!gift) notFound()
  const code = showCode(gift.code)
  const redeem = `https://wa.me/972525708084?text=${encodeURIComponent(`היי בני, יש לי גיפט קארד של טבע בייק ואשמח לממש אותו.\nקוד: ${code}`)}`

  return (
    <main dir="rtl" className="min-h-screen px-5 pt-12 pb-28" style={{ background: '#0C1814', color: '#F5F2EE' }}>
      <div className="max-w-md mx-auto space-y-6">
        {gift.status === 'pending' ? <WaitForPayment /> : gift.status === 'cancelled' ? (
          <p className="text-lg font-bold text-center">הכרטיס בוטל. לפרטים: בני <a className="underline" href="tel:0525708084">052-5708084</a></p>
        ) : (
          <>
            <GiftCardFace amount={gift.amount} to={gift.recipient_name} from={gift.from_name} message={gift.message} code={code} />
            <div className="space-y-1">
              <p className="text-lg font-bold">{gift.balance > 0 ? `נשארו בכרטיס ${shekels(gift.balance)}` : 'הכרטיס מומש במלואו'}</p>
              <p style={{ color: '#C5D2CB' }}>למימוש על {GOOD_FOR}.</p>
              {gift.expires_at && <p style={{ color: '#C5D2CB' }}>בתוקף עד {hebDate(gift.expires_at)}.</p>}
            </div>
            {gift.balance > 0 && (
              <a href={redeem} target="_blank" rel="noopener noreferrer" className="block text-center rounded-xl px-6 py-4 text-lg font-bold" style={{ background: '#D4288A', color: '#fff' }}>
                למימוש בוואטסאפ
              </a>
            )}
            <ShareGift />
          </>
        )}
      </div>
    </main>
  )
}
