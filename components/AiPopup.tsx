'use client'
// פופ-אפ קטן בדף הבית ובחנות: אפשר לחבר את טבע בייק לעוזר ה-AI, עם קישור ל-/ai.
// מוצג פעם אחת לגולש, ושוב רק אחרי 30 יום.
import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'

const PAGES = ['/', '/shop']
const SEEN_KEY = 'tb_ai_popup_seen'
const SHOW_AGAIN_MS = 30 * 24 * 60 * 60 * 1000
const DELAY_MS = 8000

export default function AiPopup() {
  const pathname = usePathname()
  const ref = useRef<HTMLDialogElement>(null)
  const here = PAGES.includes(pathname ?? '')

  useEffect(() => {
    if (!here) return
    try {
      if (Date.now() - Number(localStorage.getItem(SEEN_KEY) ?? 0) < SHOW_AGAIN_MS) return
    } catch { return } // no storage: it would come back on every page
    const t = setTimeout(() => {
      // Never over another window, and never while someone is typing or ordering.
      if (document.querySelector('[role="dialog"], dialog[open], .fixed.inset-0') || document.activeElement?.matches('input, textarea, select')) return
      ref.current?.showModal()
      try { localStorage.setItem(SEEN_KEY, String(Date.now())) } catch { /* shown anyway */ }
    }, DELAY_MS)
    return () => clearTimeout(t)
  }, [here])

  if (!here) return null
  return (
    <dialog
      ref={ref} dir="rtl" aria-labelledby="ai-title"
      onClick={(e) => { if (e.target === e.currentTarget) ref.current?.close() }}
      className="m-auto w-[min(380px,calc(100vw-32px))] rounded-2xl bg-[#F5F2EE] p-0 text-[#111C16] backdrop:bg-black/60"
    >
      <div className="p-6">
        <h2 id="ai-title" className="text-2xl font-black leading-tight">משתמשים ב-Claude <span className="whitespace-nowrap">או ב-ChatGPT?</span></h2>
        <p className="mt-2 text-lg leading-relaxed">אפשר לחבר אליהם את טבע בייק, ולהירשם לחוג או לקנות בחנות בשיחה.</p>
        <a href="/ai" className="mt-5 flex min-h-12 items-center justify-center rounded-xl bg-[#B51E77] px-5 text-lg font-black text-white hover:bg-[#96185F]">איך מחברים</a>
        <button type="button" onClick={() => ref.current?.close()} className="mt-2 min-h-11 w-full cursor-pointer font-bold underline underline-offset-4">לא עכשיו</button>
      </div>
    </dialog>
  )
}
