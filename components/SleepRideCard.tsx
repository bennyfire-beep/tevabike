'use client'
import { useEffect, useState } from 'react'
import { FLYER, FLYER_ALT, FLYER_H, FLYER_W, FLYER_PRICES, PAGE_PATH, CAMP_PLACE } from '@/lib/sleep-ride-2027'

// One linked card for the Sleep & Ride camp (21–22.1.2027), shown in the home
// page's upcoming-events area and on /calendar. Prices come from the
// coordinator's paid-events screen; until they load, the flyer prices show.

export default function SleepRideCard() {
  const [prices, setPrices] = useState(FLYER_PRICES)
  useEffect(() => {
    fetch('/api/paid-events/sleep-and-ride-2027')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const get = (k: string) => Number((d?.prices ?? []).find((p: { key: string }) => p.key === k)?.price) || 0
        const member = get('member'), guest = get('guest')
        if (member && guest) setPrices({ member, guest })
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
        <div className="text-[#A81E6C] text-[13px] font-extrabold tracking-wider mb-1.5">🏕️ חדש · מחנה לינה לילדים ולנוער</div>
        <h2 className="m-0 mb-1.5 font-black text-[clamp(1.8rem,4.5vw,2.6rem)]" dir="ltr">SLEEP &amp; RIDE</h2>
        <div dir="ltr" className="font-black text-[clamp(1.3rem,3.3vw,1.8rem)] mb-3">21–22.1.2027</div>
        <p className="m-0 mb-2 text-[15px]">חמישי 14:30 עד שישי 12:00 · {CAMP_PLACE}</p>
        <p className="m-0 mb-5 text-[15px]">
          אימון שטח, סדנת כיוון בולמים, לילה עם החברים וסשן רכיבה ביער · {prices.member} ₪ לחברי טבע בייק · {prices.guest} ₪ לאורחים
        </p>
        <span className="btn-primary self-center inline-block">לפרטים והרשמה ←</span>
      </div>
    </a>
  )
}
