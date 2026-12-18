'use client'
import { useEffect, useState } from 'react'
import WhatsappGroupInvite from '@/components/WhatsappGroupInvite'

// Shown when the rider lands here before iCredit's IPN was processed. Polls
// /api/darom-2027/status for up to ~1 minute; the group link appears only
// once the server says the payment is verified and the invoice was issued.

type Paid = { state: 'paid'; groupUrl: string | null; documentUrl: string | null; documentNumber: string }

export default function PaidStatus({ token, title }: { token: string; title: string }) {
  const [paid, setPaid] = useState<Paid | null>(null)
  const [gaveUp, setGaveUp] = useState(false)

  useEffect(() => {
    let tries = 0
    let stop = false
    const tick = async () => {
      if (stop) return
      tries++
      try {
        const r = await fetch(`/api/darom-2027/status?token=${encodeURIComponent(token)}`, { cache: 'no-store' })
        const d = await r.json()
        if (d.state === 'paid') { setPaid(d); return }
      } catch { /* try again */ }
      if (tries >= 20) { setGaveUp(true); return }
      setTimeout(tick, 3000)
    }
    tick()
    return () => { stop = true }
  }, [token])

  if (paid) {
    return (
      <div className="space-y-5">
        {paid.groupUrl && <WhatsappGroupInvite title={title} url={paid.groupUrl} />}
        <Invoice number={paid.documentNumber} url={paid.documentUrl} />
      </div>
    )
  }
  return (
    <p className="text-sm" style={{ color: '#C9D3E3' }}>
      {gaveUp
        ? 'אישור התשלום עוד מתעדכן אצלנו. ברגע שיתעדכן, יישלח אליך מייל אישור עם כל הפרטים והקישור לקבוצת הוואטסאפ.'
        : 'מאשרים את התשלום מול חברת הסליקה…'}
    </p>
  )
}

export function Invoice({ number, url }: { number: string; url: string | null }) {
  return (
    <p className="text-sm" style={{ color: '#C9D3E3' }}>
      חשבונית מס קבלה מס&apos; {number} נשלחה אליך במייל.
      {url && <> <a href={url} target="_blank" rel="noopener noreferrer" className="underline font-bold">לצפייה בחשבונית</a></>}
    </p>
  )
}
