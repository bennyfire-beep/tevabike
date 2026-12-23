// The card itself: a live preview on /gift, and the real thing on /gift/<code>.
import { shekels } from '@/lib/payment-links'

export default function GiftCardFace({ amount, to, from, message, code }: {
  amount: number; to: string; from: string; message?: string | null; code?: string
}) {
  return (
    <div className="rounded-2xl p-6 text-right shadow-2xl flex flex-col justify-between gap-6"
      style={{ minHeight: 250, background: 'linear-gradient(255deg,#C2237D 0%,#8E1A5D 38%,#1B2A22 78%)', color: '#fff' }}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-bold opacity-90">גיפט קארד</p>
          <p className="text-2xl font-black break-words">{to}</p>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="טבע בייק" style={{ height: 40, borderRadius: 6 }} />
      </div>
      {message && <p className="leading-relaxed whitespace-pre-line break-words">{message}</p>}
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm break-words">באהבה, {from}</p>
          {code && <p dir="ltr" className="text-sm font-bold tracking-wider mt-1 text-right">{code}</p>}
        </div>
        <p className="text-4xl font-black whitespace-nowrap">{shekels(amount)}</p>
      </div>
    </div>
  )
}
