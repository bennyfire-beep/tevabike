'use client'
import { useEffect, useState } from 'react'

export default function PaidStatus({ code, paid: initial }: { code: string; paid: boolean }) {
  const [paid, setPaid] = useState(initial)
  const [gaveUp, setGaveUp] = useState(false)

  useEffect(() => {
    if (paid) return
    let tries = 0
    let timer: ReturnType<typeof setTimeout>
    let stop = false
    const tick = async () => {
      tries++
      try {
        const r = await fetch(`/api/pay/${code}`, { cache: 'no-store' })
        const d = await r.json()
        if (stop) return
        if (d.status === 'paid') { setPaid(true); return }
      } catch { /* try again */ }
      if (stop) return
      if (tries >= 20) { setGaveUp(true); return }
      timer = setTimeout(tick, 3000)
    }
    tick()
    return () => { stop = true; clearTimeout(timer) }
  }, [code, paid])

  if (paid) return (
    <div>
      <h1 className="text-3xl font-black mb-3">התשלום התקבל, תודה! 🎉</h1>
      <p>חשבונית מס קבלה נשלחת אליך במייל.</p>
    </div>
  )
  return (
    <p role="status" className="text-lg font-bold">
      {gaveUp
        ? 'אישור התשלום עוד לא הגיע אלינו. אם שילמת, אין צורך לשלם שוב. לבירור: בני 052-5708084'
        : 'מאשרים את התשלום מול חברת הסליקה…'}
    </p>
  )
}
