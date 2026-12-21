'use client'
import { useEffect, useState } from 'react'
import { DATE_SHORT, FLYER, FLYER_ALT, FLYER_H, FLYER_PRICE, FLYER_W, PAGE_PATH, PRICE_KEY, START } from '@/lib/open-session'

// One linked card for the monthly Open Session & Burger, shown in the home
// page's upcoming-events area and on /calendar. The price comes from the
// coordinator's paid-events screen; until it loads, the flyer price shows.

export default function OpenSessionCard() {
  const [price, setPrice] = useState(FLYER_PRICE)
  useEffect(() => {
    fetch('/api/paid-events/open-session')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const p = Number((d?.prices ?? []).find((x: { key: string }) => x.key === PRICE_KEY)?.price) || 0
        if (p) setPrice(p)
      })
      .catch(() => {})
  }, [])

  return (
    <a
      href={PAGE_PATH}
      className="group flex flex-wrap items-stretch max-w-[960px] mx-auto rounded-[18px] overflow-hidden no-underline bg-[#EAE6E1] text-[#0C1814] border border-[#D4288A88] shadow-[0_0_32px_#D4288A33] focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-[#D4288A]"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={FLYER}
        alt={FLYER_ALT}
        width={FLYER_W}
        height={FLYER_H}
        loading="lazy"
        className="block w-full max-w-[340px] mx-auto h-auto object-contain basis-[260px] grow"
      />
      <div className="basis-[300px] grow p-7 text-center flex flex-col justify-center" dir="rtl">
        <div className="text-[#A81E6C] text-[13px] font-extrabold tracking-wider mb-1.5">🍔 חדש · פעם בחודש, מיני גרביטי ומעלה</div>
        <h2 className="m-0 mb-1.5 font-black text-[clamp(1.6rem,4vw,2.4rem)]" dir="ltr">OPEN SESSION &amp; BURGER</h2>
        <div dir="ltr" className="font-black text-[clamp(1.3rem,3.3vw,1.8rem)] mb-3">{DATE_SHORT} · {START}</div>
        <p className="m-0 mb-2 text-[15px]">יום שישי · מועדון טבע בייק, רקפת</p>
        <p className="m-0 mb-5 text-[15px]">סשן קפיצות ותרגילים, ואחריו המבורגרים על האש · {price} ₪ כולל המבורגר · הורים מתנדבים מוזמנים</p>
        <span className="btn-primary self-center inline-block">לפרטים והרשמה ←</span>
      </div>
    </a>
  )
}
