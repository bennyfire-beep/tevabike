'use client'
import { useSyncExternalStore } from 'react'
import { GEAR, GEAR_PDF, GEAR_STORAGE_KEY } from '@/lib/sleep-ride-2027'

// Packing checklist. Checked item ids (only ids, never personal details) are
// kept in localStorage under GEAR_STORAGE_KEY, so they come back after a
// refresh or a later visit, and stay in sync between open tabs. If storage is
// blocked (private mode, disabled cookies) the boxes still work for this
// visit and a short note says they will not be saved.

const VALID = new Set(GEAR.flatMap((c) => c.items.map((i) => i.id)))
const CHANGE = 'tevabike:gear-change'

// In-memory fallback when localStorage is unavailable.
let memory = ''
let storageOk = true

function read(): string {
  try {
    return localStorage.getItem(GEAR_STORAGE_KEY) ?? ''
  } catch {
    storageOk = false
    return memory
  }
}

function write(ids: string[]) {
  const v = JSON.stringify(ids)
  memory = v
  try {
    localStorage.setItem(GEAR_STORAGE_KEY, v)
    storageOk = true
  } catch {
    storageOk = false
  }
  window.dispatchEvent(new Event(CHANGE))
}

function subscribe(cb: () => void) {
  const onStorage = (e: StorageEvent) => { if (e.key === GEAR_STORAGE_KEY) cb() }
  window.addEventListener('storage', onStorage)
  window.addEventListener(CHANGE, cb)
  return () => {
    window.removeEventListener('storage', onStorage)
    window.removeEventListener(CHANGE, cb)
  }
}

function parse(raw: string): Set<string> {
  try {
    const a = JSON.parse(raw)
    return new Set(Array.isArray(a) ? a.filter((x): x is string => typeof x === 'string' && VALID.has(x)) : [])
  } catch {
    return new Set()
  }
}

export default function GearChecklist() {
  const raw = useSyncExternalStore(subscribe, read, () => '')
  const checked = parse(raw)
  const saved = useSyncExternalStore(subscribe, () => storageOk, () => true)

  const toggle = (id: string) => {
    const next = new Set(checked)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    write([...next])
  }

  const total = VALID.size
  const done = checked.size

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-bold" aria-live="polite">
          ארזתם <span dir="ltr">{done}/{total}</span> פריטים{done === total ? ' 🎉 הכול בתיק!' : ''}
        </p>
        <div className="flex flex-wrap gap-2">
          <a
            href={GEAR_PDF}
            download="sleep-and-ride-2027-ציוד.pdf"
            className="rounded-xl px-4 py-2.5 font-bold border-2 border-[var(--dark)] bg-white hover:bg-[var(--off-white)] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand)]"
          >
            📄 הורדת רשימת הציוד כקובץ PDF
          </a>
          {done > 0 && (
            <button
              type="button"
              onClick={() => write([])}
              className="rounded-xl px-4 py-2.5 font-bold underline text-[var(--dark)] focus-visible:outline-3 focus-visible:outline-[var(--brand)]"
            >
              ניקוי הסימונים
            </button>
          )}
        </div>
      </div>
      {!saved && (
        <p className="text-sm rounded-lg bg-white/70 p-3">
          הדפדפן חוסם שמירה, אז הסימונים יישמרו רק עד שתסגרו את העמוד.
        </p>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        {GEAR.map((cat) => (
          <fieldset key={cat.id} className="rounded-2xl bg-white p-5 shadow-sm">
            <legend className="sr-only">{cat.title}</legend>
            <h3 className="font-black text-lg mb-3 flex items-center gap-2" aria-hidden="true">
              <span className="text-2xl">{cat.icon}</span>
              {cat.title}
            </h3>
            <ul className="space-y-1">
              {cat.items.map((it) => {
                const id = `gear-${it.id}`
                const on = checked.has(it.id)
                return (
                  <li key={it.id}>
                    <label htmlFor={id} className="flex items-center gap-3 rounded-lg px-2 py-2 cursor-pointer hover:bg-[var(--off-white)] min-h-11">
                      <input
                        id={id}
                        type="checkbox"
                        checked={on}
                        onChange={() => toggle(it.id)}
                        className="w-5 h-5 shrink-0 accent-[var(--brand)] cursor-pointer"
                      />
                      <span className={on ? 'line-through opacity-60' : ''}>{it.label}</span>
                    </label>
                  </li>
                )
              })}
            </ul>
          </fieldset>
        ))}
      </div>
    </div>
  )
}
