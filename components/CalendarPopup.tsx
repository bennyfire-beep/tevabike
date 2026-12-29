'use client'
// "הפעילויות ביומן שלי": choose who rides, leave an email, and every activity comes to
// the calendar as an invitation, on any phone or computer (lib/activity-updates.ts).
// Without an email: a calendar to subscribe to (app/calendar/[feed]/route.ts).
//
// Opens from any link to #yoman, so /calendar#yoman can be sent to parents, and by
// itself once a month at most, never over another window and never while typing.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { CONSENT, OPEN_HASH } from '@/lib/activity-optin'
import type { FeedName } from '@/lib/calendar-feed'

export type PopupActivity = { id: string; title: string; when: string; for: FeedName }

const SEEN_KEY = 'tb_yoman_seen'
const DONE_KEY = 'tb_yoman_done'
const SHOW_AGAIN_MS = 30 * 24 * 60 * 60 * 1000
const DELAY_MS = 7000

const CSS = `
.tbyo { margin:auto; padding:0; border:0; border-radius:22px; width:min(480px,calc(100vw - 24px)); max-height:calc(100dvh - 24px); overflow-y:auto; background:#fff; color:#0C1814; font-family:inherit; }
.tbyo::backdrop { background:rgba(24,8,40,.66); }
.tbyo-top { position:relative; padding:24px 22px 20px; background:linear-gradient(135deg,#7B2CBF 0%,#5A189A 100%); color:#fff; }
.tbyo h2 { margin:0; padding-left:52px; font-size:26px; font-weight:900; line-height:1.2; letter-spacing:-0.01em; }
.tbyo-top p { margin:8px 0 0; font-size:16px; line-height:1.5; }
.tbyo-x { position:absolute; top:14px; left:14px; width:44px; height:44px; border:0; border-radius:22px; background:rgba(255,255,255,.18); color:#fff; font-size:18px; cursor:pointer; }
.tbyo-body { padding:18px 22px 22px; display:grid; gap:16px; }
.tbyo fieldset { margin:0; padding:0; border:0; }
.tbyo legend { padding:0; margin-bottom:8px; font-size:17px; font-weight:800; }
.tbyo legend small { font-size:15px; font-weight:400; color:#56635C; }
.tbyo-who { display:grid; grid-template-columns:1fr 1fr; gap:10px; }
.tbyo-who label { position:relative; display:flex; align-items:center; gap:10px; min-height:64px; padding:10px 12px; border:2px solid #C9B3DC; border-radius:14px; font-size:16px; font-weight:700; line-height:1.3; cursor:pointer; }
.tbyo-who label:has(input:checked) { border-color:#7B2CBF; background:#F5EDFB; }
.tbyo input[type=checkbox] { flex:none; width:22px; height:22px; margin:0; accent-color:#7B2CBF; }
.tbyo-list { list-style:none; margin:0; padding:12px 14px; border-radius:14px; background:#FBF7FC; display:grid; gap:6px; font-size:15px; }
.tbyo-list b { color:#7B2CBF; }
.tbyo-mail { display:grid; gap:6px; font-size:16px; font-weight:700; }
.tbyo-mail input { width:100%; min-height:48px; padding:10px 12px; box-sizing:border-box; border:1.5px solid #8B7A99; border-radius:12px; background:#fff; color:#0C1814; font:inherit; font-weight:400; direction:ltr; text-align:right; }
.tbyo-ok { display:flex; gap:10px; align-items:flex-start; font-size:15px; line-height:1.45; cursor:pointer; }
.tbyo-btn { display:flex; align-items:center; justify-content:center; width:100%; min-height:52px; padding:8px 16px; box-sizing:border-box; border:0; border-radius:14px; background:#7B2CBF; color:#fff; font:inherit; font-size:18px; font-weight:800; text-align:center; text-decoration:none; cursor:pointer; }
.tbyo-btn:hover { background:#5A189A; }
.tbyo-btn:disabled { opacity:.6; cursor:default; }
.tbyo-btn.light { background:#fff; color:#7B2CBF; border:2px solid #7B2CBF; font-size:16px; min-height:48px; }
.tbyo-err { margin:0; color:#A11212; font-size:15px; font-weight:700; }
.tbyo details { border-top:1px solid #E5DCEC; padding-top:12px; }
.tbyo summary { min-height:32px; font-size:15px; font-weight:700; color:#7B2CBF; cursor:pointer; }
.tbyo details p { margin:6px 0 10px; font-size:15px; line-height:1.5; color:#3F4A45; }
.tbyo details div { display:grid; gap:8px; }
.tbyo-steps { margin:0; padding-right:22px; display:grid; gap:8px; font-size:17px; line-height:1.5; }
.tbyo a:focus-visible, .tbyo button:focus-visible, .tbyo input:focus-visible, .tbyo summary:focus-visible { outline:3px solid #D4288A; outline-offset:2px; }
.tbyo-x:focus-visible { outline-color:#fff; }
`

const read = (key: string) => { try { return localStorage.getItem(key) } catch { return null } }
const write = (key: string) => { try { localStorage.setItem(key, String(Date.now())) } catch { /* it may come back */ } }

const never = () => () => {}
/** An iPad says it is a Mac, and only the touch screen tells them apart. */
const deviceNow = () => {
  const ua = navigator.userAgent
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios'
  return /Android/.test(ua) ? 'android' : 'computer'
}

export default function CalendarPopup({ activities }: { activities: PopupActivity[] }) {
  const ref = useRef<HTMLDialogElement>(null)
  const device = useSyncExternalStore(never, deviceNow, () => 'computer')
  const host = useSyncExternalStore(never, () => (window.location.host === 'tevabike.com' ? 'www.tevabike.com' : window.location.host), () => 'www.tevabike.com')
  const [adult, setAdult] = useState(false)
  const [parent, setParent] = useState(false)
  const [state, setState] = useState<'form' | 'sending' | 'sent' | 'preview'>('form')
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)

  const feed: FeedName | null = adult && parent ? 'all' : adult ? 'adults' : parent ? 'kids' : null
  const mine = feed ? activities.filter((a) => feed === 'all' || a.for === 'all' || a.for === feed) : []
  const address = `${host}/calendar/${feed ?? 'all'}.ics`

  const show = useCallback(() => {
    if (!ref.current?.open) ref.current?.showModal()
    write(SEEN_KEY)
  }, [])

  useEffect(() => {
    const onHash = () => { if (window.location.hash === OPEN_HASH) show() }
    onHash()
    window.addEventListener('hashchange', onHash)
    const t = setTimeout(() => {
      if (read(DONE_KEY) || Date.now() - Number(read(SEEN_KEY) ?? 0) < SHOW_AGAIN_MS) return
      if (document.querySelector('[role="dialog"], dialog[open]') || document.activeElement?.matches('input, select, textarea')) return
      show()
    }, DELAY_MS)
    return () => { window.removeEventListener('hashchange', onHash); clearTimeout(t) }
  }, [show])

  // Pressing the same link again has to open it again.
  const closed = () => {
    if (window.location.hash === OPEN_HASH) history.replaceState(null, '', window.location.pathname + window.location.search)
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    if (!feed) { setError('סמנו קודם מי רוכב.'); return }
    setError(''); setState('sending')
    try {
      const r = await fetch('/api/activity-updates', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: f.get('email'), audience: feed, consent: f.get('consent') === 'on' }),
      })
      const d = await r.json()
      if (r.ok && d.ok) { write(DONE_KEY); setState(d.preview ? 'preview' : 'sent'); return }
      setError(d.error || 'משהו השתבש. נסו שוב.')
    } catch { setError('אין חיבור. בדקו את האינטרנט ונסו שוב.') }
    setState('form')
  }

  async function copy() {
    try { await navigator.clipboard.writeText(`https://${address}`); setCopied(true) } catch { setError(`הכתובת: https://${address}`) }
  }

  const done = state === 'sent' || state === 'preview'
  return (
    <dialog ref={ref} className="tbyo" dir="rtl" aria-labelledby="tbyo-h" onClose={closed} onClick={(e) => { if (e.target === e.currentTarget) ref.current?.close() }}>
      <style>{CSS}</style>
      <div className="tbyo-top">
        <h2 id="tbyo-h">{done ? 'שלחנו לכם מייל' : 'הפעילויות שלנו, ישר ביומן שלכם'}</h2>
        {!done && <p>כל פעילות חדשה נכנסת ליומן עם קישור להרשמה. אם התאריך זז, היומן זז איתו.</p>}
        <button type="button" className="tbyo-x" aria-label="סגירה" onClick={() => ref.current?.close()}>✕</button>
      </div>

      <div className="tbyo-body">
        {done ? (
          <>
            {state === 'preview' && <p className="tbyo-err">זו תצוגה: המייל לא נשמר ולא נשלח כלום. באתר עצמו יופיע ההמשך הזה:</p>}
            <ol className="tbyo-steps">
              <li>פותחים את המייל ומקישים <b>כן</b> בהזמנה שבראש המייל.</li>
              <li>לוחצים על <b>אישור</b> בגוף המייל, וכל הפעילויות מגיעות ליומן.</li>
            </ol>
            <p style={{ margin: 0, fontSize: 15, color: '#56635C' }}>לא הגיע? כדאי להציץ בספאם.</p>
            <button type="button" className="tbyo-btn" onClick={() => ref.current?.close()}>סגירה</button>
          </>
        ) : (
          <form onSubmit={submit} style={{ display: 'grid', gap: 16 }}>
            <fieldset>
              <legend>מי רוכב? <small>אפשר לסמן את שניהם</small></legend>
              <div className="tbyo-who">
                <label><input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} />אני, מבוגר/ת שרוכב/ת</label>
                <label><input type="checkbox" checked={parent} onChange={(e) => setParent(e.target.checked)} />הילד/ה שלי, ואני ההורה</label>
              </div>
            </fieldset>

            <div aria-live="polite">
              {mine.length > 0 && (
                <ul className="tbyo-list" aria-label="מה ייכנס ליומן">
                  {mine.map((a) => <li key={a.id}><b>{a.when}</b> · {a.title}</li>)}
                </ul>
              )}
            </div>

            <label className="tbyo-mail">המייל שמחובר ליומן שלכם
              <input name="email" type="email" required maxLength={200} autoComplete="email" inputMode="email" placeholder="name@gmail.com" />
            </label>
            <label className="tbyo-ok"><input type="checkbox" name="consent" required />{CONSENT}</label>
            {error && <p role="alert" className="tbyo-err">{error}</p>}
            <button type="submit" className="tbyo-btn" disabled={state === 'sending'}>{state === 'sending' ? 'שולח…' : 'שלחו לי ליומן'}</button>
          </form>
        )}

        {!done && feed && (
          <details>
            <summary>מעדיפים בלי מייל?</summary>
            {device === 'android' ? (
              <>
                <p>גוגל מאפשרת להוסיף יומן כזה רק ממחשב. פותחים את העמוד הזה במחשב, ומשם הוא מופיע גם בטלפון.</p>
                <div><button type="button" className="tbyo-btn light" onClick={copy}>{copied ? 'הכתובת הועתקה' : 'העתקת כתובת היומן'}</button></div>
              </>
            ) : (
              <>
                <p>היומן מתווסף פעם אחת ומתעדכן לבד, אבל לאט יותר ובלי התראה: גוגל ואפל קובעות מתי, ולפעמים זה לוקח יום.</p>
                <div>
                  {device === 'computer' && (
                    <a className="tbyo-btn light" target="_blank" rel="noopener noreferrer" onClick={() => write(DONE_KEY)}
                      href={`https://calendar.google.com/calendar/render?cid=${encodeURIComponent(`webcal://${address}`)}`}>הוספה ליומן גוגל</a>
                  )}
                  <a className="tbyo-btn light" href={`webcal://${address}`} onClick={() => write(DONE_KEY)}>{device === 'ios' ? 'הוספה ליומן של האייפון' : 'הוספה ליומן של אפל'}</a>
                  <button type="button" className="tbyo-btn light" onClick={copy}>{copied ? 'הכתובת הועתקה' : 'העתקת כתובת היומן'}</button>
                </div>
              </>
            )}
          </details>
        )}
      </div>
    </dialog>
  )
}
