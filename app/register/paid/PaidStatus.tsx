'use client'
import { useEffect, useState } from 'react'

// Shown when the parent lands here before iCredit's IPN was processed. Polls
// /api/register/status for up to ~1 minute.

type Active = { state: 'active'; documentNumber: string | null; documentUrl: string | null }

export default function PaidStatus({ token }: { token: string }) {
  const [active, setActive] = useState<Active | null>(null)
  const [gaveUp, setGaveUp] = useState(false)

  useEffect(() => {
    let tries = 0
    let stop = false
    const tick = async () => {
      if (stop) return
      tries++
      try {
        const r = await fetch(`/api/register/status?token=${encodeURIComponent(token)}`, { cache: 'no-store' })
        const d = await r.json()
        if (d.state === 'active') { setActive(d); return }
      } catch { /* try again */ }
      if (tries >= 20) { setGaveUp(true); return }
      setTimeout(tick, 3000)
    }
    tick()
    return () => { stop = true }
  }, [token])

  if (active) return <Invoice number={active.documentNumber} url={active.documentUrl} />
  return (
    <p className="text-sm text-stone-400">
      {gaveUp
        ? 'אישור התשלום עוד מתעדכן אצלנו. ברגע שיתעדכן, החשבונית תגיע אליך במייל.'
        : 'מאשרים את התשלום מול חברת הסליקה…'}
    </p>
  )
}

export function Invoice({ number, url }: { number: string | null; url: string | null }) {
  if (!number) return <p className="text-sm text-stone-400">החשבונית תישלח אליך במייל.</p>
  return (
    <p className="text-sm text-stone-400">
      חשבונית מס קבלה מס&apos; {number} נשלחה אליך במייל.
      {url && <> <a href={url} target="_blank" rel="noopener noreferrer" className="underline font-bold text-lime-400">לצפייה בחשבונית</a></>}
    </p>
  )
}
