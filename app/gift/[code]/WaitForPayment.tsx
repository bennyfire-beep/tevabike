'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'

// Shown between iCredit's redirect and its IPN. Refreshes the server page until
// the card is active, for about a minute.
export default function WaitForPayment() {
  const router = useRouter()
  const [tries, setTries] = useState(0)
  const gaveUp = tries >= 20
  useEffect(() => {
    if (gaveUp) return
    const t = setTimeout(() => { router.refresh(); setTries((n) => n + 1) }, 3000)
    return () => clearTimeout(t)
  }, [tries, gaveUp, router])
  return (
    <p role="status" className="text-lg font-bold text-center">
      {gaveUp
        ? 'אישור התשלום עוד לא הגיע אלינו. אם שילמת, אין צורך לשלם שוב: הכרטיס יישלח למייל. לבירור: בני 052-5708084'
        : 'מאשרים את התשלום מול חברת הסליקה…'}
    </p>
  )
}
