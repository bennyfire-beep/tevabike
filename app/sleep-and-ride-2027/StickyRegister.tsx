'use client'
import { useEffect, useState } from 'react'

// Phone-only register button pinned to the bottom. It hides while the
// hero button or the registration section is on screen, and the page reserves room under its
// last section (pb-32 on mobile) so it never covers content. It leaves the
// bottom-left corner free for the site's accessibility and contact buttons.

export default function StickyRegister({ fromPrice }: { fromPrice: number }) {
  // Hidden while the hero button or the registration section is on screen.
  const [hidden, setHidden] = useState(true)

  useEffect(() => {
    const targets = ['hero-cta', 'register'].map((id) => document.getElementById(id)).filter((e): e is HTMLElement => !!e)
    if (targets.length === 0 || typeof IntersectionObserver === 'undefined') return
    const seen = new Map<Element, boolean>()
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) seen.set(e.target, e.isIntersecting)
      setHidden([...seen.values()].some(Boolean))
    }, { rootMargin: '0px 0px -10% 0px' })
    targets.forEach((t) => io.observe(t))
    return () => io.disconnect()
  }, [])

  return (
    <div
      className={`md:hidden fixed bottom-3 right-3 left-20 z-50 transition-opacity ${hidden ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}
      aria-hidden={hidden}
    >
      <a
        href="#register"
        tabIndex={hidden ? -1 : 0}
        className="flex items-center justify-center gap-2 rounded-2xl py-3.5 px-4 text-lg font-black text-white shadow-xl bg-[var(--brand)] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--dark)]"
      >
        להרשמה למחנה
        <span className="font-bold text-base opacity-90">· החל מ־{fromPrice} ₪</span>
      </a>
    </div>
  )
}
