'use client'
import { useState } from 'react'

/** The address of the open connection, with a button that copies it. */
export default function CopyAddress({ url }: { url: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setState('copied')
      setTimeout(() => setState('idle'), 3000)
    } catch { setState('failed') }
  }

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row">
        <code dir="ltr" className="flex min-h-12 flex-1 select-all items-center justify-center break-all rounded-xl border-2 border-[#1F3D2A] bg-white px-4 py-2 text-center font-sans text-base font-bold text-[#111C16]">{url}</code>
        <button type="button" onClick={copy} className="min-h-12 cursor-pointer rounded-xl bg-[#B51E77] px-7 text-lg font-black text-white hover:bg-[#96185F]">
          {state === 'copied' ? 'הועתק ✓' : 'העתקת הכתובת'}
        </button>
      </div>
      <p role="status" className="mt-2 min-h-6 text-sm">
        {state === 'copied' ? 'הכתובת הועתקה. עכשיו מדביקים אותה לפי השלבים למטה.' : state === 'failed' ? 'ההעתקה לא עבדה. לחצו לחיצה ארוכה על הכתובת והעתיקו.' : ''}
      </p>
    </div>
  )
}
