'use client'
import Image from 'next/image'
import { useState } from 'react'
import {
  CALENDAR_PRIORITY, CALENDAR_TYPES, CALENDAR_TYPE_META, DEFAULT_CTA, MONTHS_HE, canRegister, parseDay,
  type CalendarEventType, type CalendarItem,
} from '@/lib/calendar-events'

// Year calendar for /calendar: first the events people can register for, one
// linked card each, then the school year (Sep–Aug) or calendar year as 12
// month grids, coloured by type, with the events listed under each month.
//
// Pressing an event leads to its registration, from the card, from its line
// under the month and from its days in the grid. For screen readers and the
// keyboard the lines carry everything, so the grid is hidden from them.
//
// The page (app/calendar/page.tsx) reads the events and passes them in, with
// today's date in Israel, so the calendar is there before any script runs.

const PINK = '#D4288A'
const PINK_TEXT = '#A81E6C' // PINK for small text: enough contrast on white and on the page's background
const DARK = '#0C1814'
const GREY = '#56635C'
const DOW = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ש']
const DAYS_HE = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת']

const pad = (n: number) => String(n).padStart(2, '0')
const dayKey = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`

/** The school year starts in September: Jan–Aug belong to the year that started last September. */
const schoolStartYear = (now: Date) => (now.getMonth() >= 8 ? now.getFullYear() : now.getFullYear() - 1)

type Normalized = CalendarItem & { s: Date; e: Date }

/** "1 בינואר", "21–22 בינואר" or "25 ביולי – 1 באוגוסט". */
function longDates({ s, e }: Normalized) {
  const name = (d: Date) => `${d.getDate()} ב${MONTHS_HE[d.getMonth()]}`
  if (s.getTime() === e.getTime()) return name(s)
  if (s.getMonth() === e.getMonth() && s.getFullYear() === e.getFullYear()) return `${s.getDate()}–${name(e)}`
  return `${name(s)} – ${name(e)}`
}
/** Weekday before the date. A trip of a week or more goes without it. */
function weekdays({ s, e }: Normalized) {
  const nights = Math.round((e.getTime() - s.getTime()) / 864e5)
  if (nights === 0) return `יום ${DAYS_HE[s.getDay()]}, `
  return nights < 6 ? `${DAYS_HE[s.getDay()]}–${DAYS_HE[e.getDay()]}, ` : ''
}

const external = (link: string) => (link.startsWith('/') ? {} : { target: '_blank', rel: 'noopener noreferrer' })

const CSS = `
.tbcal a { color:inherit; text-decoration:none; }
.tbcal a:focus-visible, .tbcal button:focus-visible { outline:3px solid ${PINK_TEXT}; outline-offset:2px; }
.tbcal .sr { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap; }
.tbcal h2 { margin:0; font-size:clamp(24px,4vw,36px); font-weight:900; color:${DARK}; letter-spacing:-0.02em; }

.tbcal-open { list-style:none; margin:18px 0 56px; padding:0; display:grid; grid-template-columns:repeat(2,1fr); gap:16px; }
@media (max-width:860px) { .tbcal-open { grid-template-columns:1fr; } }
.tbcal-card { height:100%; display:flex; background:#fff; border:1px solid #D4288A66; border-radius:16px; overflow:hidden; box-shadow:0 2px 14px rgba(0,0,0,0.05); transition:border-color .2s, box-shadow .2s; }
.tbcal-card:hover { border-color:${PINK}; box-shadow:0 8px 26px #D4288A33; }
.tbcal-pic { position:relative; flex:0 0 132px; background:${DARK}; }
.tbcal-pic img { object-fit:cover; object-position:center top; }
@media (max-width:560px) { .tbcal-pic { flex-basis:104px; } }
.tbcal-body { flex:1; min-width:0; display:flex; flex-direction:column; align-items:flex-start; gap:4px; padding:16px; color:${DARK}; }
.tbcal-body b { color:${PINK_TEXT}; font-size:16px; font-weight:800; }
.tbcal-body h3 { margin:0; font-size:20px; font-weight:900; line-height:1.25; }
.tbcal-body p { margin:0 0 8px; font-size:15px; line-height:1.5; color:${GREY}; }
.tbcal-go { margin-top:auto; display:inline-flex; align-items:center; min-height:44px; padding:0 22px; border-radius:10px; background:${PINK_TEXT}; color:#fff; font-size:16px; font-weight:800; }

.tbcal-top { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:16px; margin-bottom:20px; }
.tbcal-top small { display:block; font-size:15px; font-weight:400; color:${GREY}; margin-top:2px; letter-spacing:0; }
.tbcal-controls { display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
.tbcal-seg { display:inline-flex; border:1px solid ${PINK_TEXT}; border-radius:10px; overflow:hidden; background:#fff; }
.tbcal-seg button, .tbcal-nav button { font:inherit; font-size:15px; color:${DARK}; background:transparent; border:0; min-height:44px; padding:0 14px; cursor:pointer; }
.tbcal-seg button[aria-pressed="true"] { background:${PINK_TEXT}; color:#fff; }
.tbcal-seg button:focus-visible { outline-offset:-5px; outline-color:currentColor; }
.tbcal-nav { display:inline-flex; gap:6px; }
.tbcal-nav button, .tbcal-past { border:1px solid ${PINK_TEXT}; color:${PINK_TEXT}; border-radius:10px; min-width:44px; background:#fff; }
.tbcal-nav button:hover, .tbcal-past:hover, .tbcal-seg button:hover:not([aria-pressed="true"]) { background:${PINK}12; }
.tbcal-past { font:inherit; font-size:15px; font-weight:700; min-height:44px; padding:0 18px; margin-bottom:20px; cursor:pointer; }
.tbcal-legend { display:flex; flex-wrap:wrap; gap:8px; margin-bottom:20px; }
.tbcal-chip { display:inline-flex; align-items:center; gap:8px; font:inherit; font-size:15px; color:${DARK}; background:#fff; border:1px solid #8E9691; border-radius:999px; min-height:44px; padding:0 14px 0 12px; cursor:pointer; }
.tbcal-chip i { width:14px; height:14px; border-radius:50%; display:inline-block; }
.tbcal-chip[aria-pressed="false"] { color:${GREY}; text-decoration:line-through; background:transparent; border-style:dashed; }
.tbcal-chip[aria-pressed="false"] i { opacity:.35; }

.tbcal-months { display:grid; grid-template-columns:repeat(3,1fr); gap:20px; align-items:start; }
@media (max-width:900px) { .tbcal-months { grid-template-columns:repeat(2,1fr); } }
@media (max-width:640px) { .tbcal-months { grid-template-columns:1fr; } }
.tbcal-month { border:1px solid #EAE6E1; border-top:5px solid ${PINK}; border-radius:14px; padding:12px 14px; background:#fff; box-shadow:0 2px 14px rgba(0,0,0,0.04); }
.tbcal-month > h3 { margin:0 0 10px; font-size:19px; font-weight:800; color:${DARK}; display:flex; justify-content:space-between; align-items:baseline; }
.tbcal-month > h3 span { font-size:14px; font-weight:400; color:${GREY}; }
.tbcal-grid { display:grid; grid-template-columns:repeat(7,1fr); gap:3px; text-align:center; }
.tbcal-dow { font-size:13px; color:${GREY}; padding-bottom:4px; }
.tbcal-day { position:relative; aspect-ratio:1/1; display:flex; align-items:center; justify-content:center; font-size:15px; border-radius:8px; font-variant-numeric:tabular-nums; color:${DARK}; }
.tbcal-day.shabbat { background:#F6EDF3; color:${GREY}; }
.tbcal-day.today { box-shadow:inset 0 0 0 2px ${PINK_TEXT}; font-weight:800; }
.tbcal-day.ev { font-weight:700; }
.tbcal .tbcal-day.go { text-decoration:underline; text-underline-offset:3px; }
.tbcal-day.go:hover { filter:brightness(1.15); }
.tbcal-day .more { position:absolute; bottom:3px; inset-inline-end:4px; width:5px; height:5px; border-radius:50%; background:currentColor; opacity:.85; }
.tbcal-caps { list-style:none; margin:10px 0 0; padding:10px 0 0; border-top:1px solid #EAE6E1; display:grid; gap:6px; font-size:15px; }
.tbcal-line { display:flex; gap:8px; align-items:baseline; line-height:1.35; color:${DARK}; }
.tbcal-line i { width:11px; height:11px; border-radius:50%; flex:none; transform:translateY(1px); }
.tbcal-line b { font-weight:700; font-variant-numeric:tabular-nums; white-space:nowrap; color:${GREY}; }
.tbcal-line small { display:block; color:${GREY}; font-size:14px; }
.tbcal .tbcal-line.go { margin:2px -8px; padding:10px 8px; border:1px solid #D4288A66; border-radius:10px; background:#D4288A0D; }
.tbcal .tbcal-line.go:hover { border-color:${PINK}; background:#D4288A1A; }
.tbcal-line em { display:block; margin-top:4px; font-style:normal; font-weight:800; color:${PINK_TEXT}; text-decoration:underline; text-underline-offset:3px; }
`

export default function YearCalendar({ events, today }: { events: CalendarItem[]; today: string }) {
  const now = parseDay(today)
  const [mode, setMode] = useState<'school' | 'cal'>('school')
  const [year, setYear] = useState(() => schoolStartYear(parseDay(today)))
  const [showPast, setShowPast] = useState(false)
  const [active, setActive] = useState<Set<CalendarEventType>>(() => new Set(CALENDAR_TYPES))

  const normalized: Normalized[] = events.map((ev) => ({ ...ev, s: parseDay(ev.start_date), e: parseDay(ev.end_date || ev.start_date) }))
  const open = normalized.filter((ev) => canRegister(ev, today))

  const resetToToday = (m: 'school' | 'cal') => setYear(m === 'school' ? schoolStartYear(now) : now.getFullYear())
  const switchMode = (m: 'school' | 'cal') => { setMode(m); resetToToday(m) }

  const startMonth = mode === 'school' ? 8 : 0
  const rangeStart = new Date(year, startMonth, 1)
  const rangeEnd = new Date(year, startMonth + 12, 0)

  const visible = normalized.filter((ev) => active.has(ev.type))
  const byDay: Record<string, Normalized[]> = {}
  for (const ev of visible) {
    for (let d = new Date(ev.s); d <= ev.e; d.setDate(d.getDate() + 1)) {
      const k = dayKey(d.getFullYear(), d.getMonth(), d.getDate())
      ;(byDay[k] ??= []).push(ev)
    }
  }

  // This year opens on the current month. What has passed is one press away.
  const months = Array.from({ length: 12 }, (_, i) => new Date(year, startMonth + i, 1))
  const thisMonth = new Date(now.getFullYear(), now.getMonth(), 1)
  const past = now <= rangeEnd ? months.filter((m) => m < thisMonth) : []
  const shown = showPast ? months : months.slice(past.length)

  const toggle = (t: CalendarEventType) => setActive((prev) => {
    const next = new Set(prev)
    if (next.has(t)) next.delete(t)
    else next.add(t)
    return next
  })

  return (
    <div className="tbcal">
      <style>{CSS}</style>

      {open.length > 0 && (
        <section aria-labelledby="tbcal-open-h">
          <h2 id="tbcal-open-h">אירועים פתוחים להרשמה</h2>
          <ul className="tbcal-open">
            {open.map((ev) => (
              <li key={ev.id}>
                <a className="tbcal-card" href={ev.link ?? undefined} {...external(ev.link ?? '/')}>
                  {ev.image && (
                    <div className="tbcal-pic"><Image src={ev.image} alt="" fill sizes="132px" /></div>
                  )}
                  <div className="tbcal-body">
                    <b>{weekdays(ev)}{longDates(ev)}</b>
                    <h3>{ev.title}</h3>
                    {ev.note && <p>{ev.note}</p>}
                    <span className="tbcal-go">{ev.cta ?? DEFAULT_CTA}</span>
                  </div>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <header className="tbcal-top">
        <h2 aria-live="polite">
          {mode === 'school'
            ? <>שנת פעילות {rangeStart.getFullYear()}–{String(rangeEnd.getFullYear()).slice(2)}
                <small>{MONTHS_HE[rangeStart.getMonth()]} {rangeStart.getFullYear()} עד {MONTHS_HE[rangeEnd.getMonth()]} {rangeEnd.getFullYear()}</small></>
            : <>{year}<small>ינואר עד דצמבר</small></>}
        </h2>
        <div className="tbcal-controls">
          <div className="tbcal-seg" role="group" aria-label="סוג תצוגה">
            <button type="button" aria-pressed={mode === 'school'} onClick={() => switchMode('school')}>שנת לימודים</button>
            <button type="button" aria-pressed={mode === 'cal'} onClick={() => switchMode('cal')}>שנה אזרחית</button>
          </div>
          <div className="tbcal-nav">
            <button type="button" aria-label="שנה קודמת" onClick={() => setYear(year - 1)}>›</button>
            <button type="button" onClick={() => resetToToday(mode)}>היום</button>
            <button type="button" aria-label="שנה הבאה" onClick={() => setYear(year + 1)}>‹</button>
          </div>
        </div>
      </header>

      <div className="tbcal-legend" role="group" aria-label="מה להציג בלוח">
        {CALENDAR_TYPES.map((t) => (
          <button key={t} type="button" className="tbcal-chip" aria-pressed={active.has(t)} onClick={() => toggle(t)}>
            <i style={{ background: CALENDAR_TYPE_META[t].bg }} />{CALENDAR_TYPE_META[t].label}
          </button>
        ))}
      </div>

      {past.length > 0 && (
        <button type="button" className="tbcal-past" aria-expanded={showPast} onClick={() => setShowPast(!showPast)}>
          {showPast ? 'הסתרת החודשים שעברו' : 'הצגת החודשים שעברו'}
        </button>
      )}

      <div className="tbcal-months">
        {shown.map((first) => {
          const y = first.getFullYear()
          const m = first.getMonth()
          const daysIn = new Date(y, m + 1, 0).getDate()
          const offset = first.getDay() // 0 = Sunday
          const mEnd = new Date(y, m + 1, 0)
          const inMonth = visible.filter((ev) => ev.s <= mEnd && ev.e >= first)

          return (
            <section key={`${y}-${m}`} className="tbcal-month" aria-labelledby={`tbcal-${y}-${m}`}>
              <h3 id={`tbcal-${y}-${m}`}>{MONTHS_HE[m]} <span>{y}</span></h3>
              <div className="tbcal-grid" aria-hidden="true">
                {DOW.map((d) => <div key={d} className="tbcal-dow">{d}</div>)}
                {Array.from({ length: offset }, (_, b) => <div key={`b${b}`} />)}
                {Array.from({ length: daysIn }, (_, idx) => {
                  const d = idx + 1
                  const k = dayKey(y, m, d)
                  const evs = byDay[k]
                  const linked = evs?.find((ev) => canRegister(ev, today))
                  // A day that leads to a registration takes that event's colour.
                  const top = linked?.type ?? (evs ? CALENDAR_PRIORITY.find((p) => evs.some((ev) => ev.type === p)) : undefined)
                  const cls = ['tbcal-day']
                  if (!top && (offset + d - 1) % 7 === 6) cls.push('shabbat')
                  if (k === today) cls.push('today')
                  if (top) cls.push('ev')
                  const look = {
                    title: evs?.map((ev) => ev.title).join(' | '),
                    style: top ? { background: CALENDAR_TYPE_META[top].bg, color: CALENDAR_TYPE_META[top].fg } : undefined,
                  }
                  const inside = <>{d}{evs && evs.length > 1 && <span className="more" />}</>
                  return linked?.link
                    ? <a key={k} className={`${cls.join(' ')} go`} href={linked.link} {...external(linked.link)} tabIndex={-1} {...look}>{inside}</a>
                    : <div key={k} className={cls.join(' ')} {...look}>{inside}</div>
                })}
              </div>

              {inMonth.length === 0 ? <p className="sr">אין אירועים בחודש הזה</p> : (
                <ul className="tbcal-caps">
                  {inMonth.map((ev) => {
                    const sameDay = ev.s.getTime() === ev.e.getTime()
                    const sameMonth = ev.s.getMonth() === ev.e.getMonth() && ev.s.getFullYear() === ev.e.getFullYear()
                    const when = sameDay ? `${ev.s.getDate()}`
                      : sameMonth ? `${ev.s.getDate()}–${ev.e.getDate()}`
                      : `${ev.s.getDate()}/${ev.s.getMonth() + 1} – ${ev.e.getDate()}/${ev.e.getMonth() + 1}`
                    const go = canRegister(ev, today) ? ev.link : null
                    const inside = (
                      <>
                        <i style={{ background: CALENDAR_TYPE_META[ev.type].bg }} />
                        <b aria-hidden="true">{when}</b>
                        <span>
                          <span className="sr">{longDates(ev)}, {CALENDAR_TYPE_META[ev.type].label}: </span>
                          {ev.title}{ev.note && <small>{ev.note}</small>}
                          {go && <em>{ev.cta ?? DEFAULT_CTA}</em>}
                        </span>
                      </>
                    )
                    return (
                      <li key={ev.id}>
                        {go
                          ? <a className="tbcal-line go" href={go} {...external(go)}>{inside}</a>
                          : <div className="tbcal-line">{inside}</div>}
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          )
        })}
      </div>
    </div>
  )
}
