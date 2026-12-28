'use client'
import Image from 'next/image'
import { useState } from 'react'
import { OPTION_LABEL, rampOrderUrl, rampPrice, RAMPS_LIVE, setSaving, type RampOption, type RampProduct } from '@/lib/ramps'

const OPTIONS: RampOption[] = ['kit', 'assembled']

export default function RampCard({ product, featured = false }: { product: RampProduct; featured?: boolean }) {
  const [option, setOption] = useState<RampOption>('assembled')

  return (
    <article className={`flex flex-col rounded-2xl bg-white p-5 ${featured ? 'border-[3px] border-[#D4288A] sm:col-span-2 lg:col-span-3' : 'border border-[#E3DED6]'}`}>
      <div className={featured ? 'grid grid-cols-2 items-center gap-4 lg:grid-cols-4' : 'flex h-40 items-center justify-center'}>
        {product.images.map((im) => (
          <Image key={im.src} src={im.src} width={im.width} height={im.height} alt={featured ? '' : `הדמיה של ${product.name}`} className="max-h-40 w-full object-contain" />
        ))}
      </div>

      <h2 className="mt-4 text-2xl font-black">{product.name}</h2>
      <p>{product.text}</p>
      <p className="text-[#4C5A52]">{product.size}</p>

      <fieldset className="mt-4 grid grid-cols-2 gap-2">
        <legend className="sr-only">{`איך לקבל: ${product.name}`}</legend>
        {OPTIONS.map((o) => (
          <label
            key={o}
            className={`cursor-pointer rounded-xl border-2 px-3 py-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[#D4288A] ${option === o ? 'border-[#152A1E] bg-[#152A1E] text-white' : 'border-[#C9C3B8] bg-white'}`}
          >
            <input type="radio" name={`option-${product.slug}`} value={o} checked={option === o} onChange={() => setOption(o)} className="sr-only" />
            <span className="block text-sm">{OPTION_LABEL[o]}</span>
            <span className="block text-xl font-black">{rampPrice(product.price[o])}</span>
          </label>
        ))}
      </fieldset>

      {featured && <p className="mt-3 font-bold text-[#B51E77]">{`חוסכים ${rampPrice(setSaving(option))} לעומת קנייה בנפרד`}</p>}

      <div className="mt-auto pt-4">
        {RAMPS_LIVE ? (
          <a
            href={rampOrderUrl(product, option)}
            target="_blank"
            rel="noopener noreferrer"
            className="block rounded-xl bg-[#C2207C] px-4 py-3 text-center text-lg font-black text-white transition-colors hover:bg-[#A31967]"
          >
            הזמנה בוואטסאפ
          </a>
        ) : (
          <p className="rounded-xl bg-[#E3DED6] px-4 py-3 text-center text-lg font-black">ההזמנות ייפתחו בקרוב</p>
        )}
        <p className="mt-3 text-center text-sm">
          הוראות הרכבה:{' '}
          {product.guides.map((g, i) => (
            <span key={g.href}>
              {i > 0 && ', '}
              <a href={g.href} target="_blank" className="underline underline-offset-2">{g.label}</a>
            </span>
          ))}
        </p>
      </div>
    </article>
  )
}
