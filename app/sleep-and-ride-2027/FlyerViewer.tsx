'use client'
import { useRef, useState } from 'react'
import { FLYER, FLYER_ALT, FLYER_H, FLYER_W } from '@/lib/sleep-ride-2027'

// The whole flyer, never cropped. Click (or Enter) opens it in a native
// <dialog> (Esc closes, focus stays inside); there it can be zoomed to full
// size and downloaded.

export default function FlyerViewer() {
  const dialog = useRef<HTMLDialogElement>(null)
  const [zoom, setZoom] = useState(false)

  const btn = 'rounded-xl px-4 py-2.5 font-bold border-2 border-[var(--dark)] text-[var(--dark)] bg-white/70 hover:bg-white focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand)]'

  return (
    <figure className="w-full max-w-md mx-auto">
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        className="block w-full rounded-3xl overflow-hidden shadow-2xl cursor-zoom-in focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-[var(--brand)]"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={FLYER} alt={FLYER_ALT} width={FLYER_W} height={FLYER_H} className="block w-full h-auto" fetchPriority="high" />
        <span className="sr-only">לחיצה להגדלת הפלייר</span>
      </button>
      <figcaption className="flex flex-wrap gap-2 justify-center mt-4">
        <button type="button" className={btn} onClick={() => dialog.current?.showModal()}>🔍 הגדלה</button>
        <a className={btn} href={FLYER} download="sleep-and-ride-2027-tevabike.webp">⬇️ הורדת הפלייר</a>
      </figcaption>

      <dialog
        ref={dialog}
        onClose={() => setZoom(false)}
        aria-label="הפלייר בגודל מלא"
        className="m-auto p-0 bg-transparent max-w-[100vw] max-h-[100dvh] backdrop:bg-black/85"
      >
        <div className="flex flex-col items-center gap-3 p-3">
          <div className="flex gap-2 flex-wrap justify-center">
            <button type="button" className={btn} onClick={() => setZoom((z) => !z)} aria-pressed={zoom}>
              {zoom ? '➖ התאמה למסך' : '➕ גודל מלא'}
            </button>
            <a className={btn} href={FLYER} download="sleep-and-ride-2027-tevabike.webp">⬇️ הורדה</a>
            <button type="button" className={btn} onClick={() => dialog.current?.close()} autoFocus>✕ סגירה</button>
          </div>
          <div className={zoom ? 'overflow-auto max-w-[96vw] max-h-[82dvh]' : ''}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={FLYER}
              alt={FLYER_ALT}
              width={FLYER_W}
              height={FLYER_H}
              className={zoom ? 'block max-w-none w-[1024px] h-auto' : 'block w-auto h-auto max-h-[82dvh] max-w-[96vw] object-contain'}
            />
          </div>
        </div>
      </dialog>
    </figure>
  )
}
