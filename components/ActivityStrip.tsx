import ActivityIcon from '@/components/ActivityIcon'
import {
  DEFAULT_CTA, activityIcon, canRegister, longDates, parseDay, weekdays, type CalendarItem,
} from '@/lib/calendar-events'

// The coming activities, right under the home page's opening: one tile each,
// the whole tile leads to the registration. Same list as /calendar
// (lib/calendar-read.ts), so an activity shows up and drops off by itself.

const MAX = 6

const CSS = `
.tbact { background:#fff; padding:28px 20px 36px; }
.tbact-in { max-width:1160px; margin:0 auto; }
.tbact-top { display:flex; flex-wrap:wrap; align-items:center; gap:2px 24px; margin-bottom:18px; }
.tbact h2 { margin:0; font-size:clamp(24px,3.4vw,34px); font-weight:900; letter-spacing:-0.02em; color:#0C1814; }
.tbact-all { display:inline-flex; align-items:center; min-height:44px; font-size:16px; font-weight:800; color:#A81E6C; text-decoration:underline; text-underline-offset:4px; }
.tbact-mine { display:inline-flex; align-items:center; min-height:44px; padding:0 18px; border-radius:12px; background:#7B2CBF; color:#fff; font-size:16px; font-weight:800; text-decoration:none; }
.tbact-mine:hover { background:#5A189A; }
.tbact ul { list-style:none; margin:0; padding:0; display:grid; grid-template-columns:repeat(auto-fit,minmax(168px,1fr)); gap:14px; }
@media (max-width:620px) { .tbact ul { grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; } }
.tbact-tile { height:100%; display:flex; flex-direction:column; align-items:center; text-align:center; gap:6px; padding:18px 10px 14px; color:#0C1814; text-decoration:none; background:#FBF7FC; border:1px solid #7B2CBF33; border-radius:18px; transition:transform .2s, border-color .2s, box-shadow .2s; }
.tbact-tile:hover { transform:translateY(-3px); border-color:#D4288A; box-shadow:0 12px 28px rgba(123,44,191,0.18); }
.tbact a:focus-visible { outline:3px solid #A81E6C; outline-offset:3px; border-radius:18px; }
.tbact-tile b { margin-top:6px; font-size:15px; font-weight:800; line-height:1.3; color:#7B2CBF; }
.tbact-tile h3 { margin:0; font-size:18px; font-weight:900; line-height:1.25; }
.tbact-tile em { margin-top:auto; padding-top:4px; font-style:normal; font-size:16px; font-weight:800; color:#A81E6C; }
@media (prefers-reduced-motion:reduce) { .tbact-tile { transition:none; } .tbact-tile:hover { transform:none; } }
`

export default function ActivityStrip({ events, today }: { events: CalendarItem[]; today: string }) {
  const open = events.filter((ev) => canRegister(ev, today)).slice(0, MAX)
  if (open.length === 0) return null

  return (
    <section className="tbact" dir="rtl" aria-labelledby="tbact-h">
      <style>{CSS}</style>
      <div className="tbact-in">
        <div className="tbact-top">
          <h2 id="tbact-h">הפעילויות הקרובות שלנו</h2>
          <a className="tbact-all" href="/calendar">לכל הפעילויות ולוח השנה</a>
          <a className="tbact-mine" href="#yoman">הפעילויות ביומן שלי</a>
        </div>
        <ul>
          {open.map((ev) => {
            const range = { s: parseDay(ev.start_date), e: parseDay(ev.end_date || ev.start_date) }
            const out = ev.link?.startsWith('/') ? {} : { target: '_blank', rel: 'noopener noreferrer' }
            return (
              <li key={ev.id}>
                <a className="tbact-tile" href={ev.link ?? undefined} {...out}>
                  <ActivityIcon name={activityIcon(ev)} />
                  <b>{ev.end_date ? '' : weekdays(range)}{longDates(range)}</b>
                  <h3>{ev.title}</h3>
                  <em>{ev.cta ?? DEFAULT_CTA}</em>
                </a>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
