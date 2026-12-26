'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Rider } from '@/lib/tricks/model'
import { type BotReply, reply } from '@/lib/tricks/bot'
import { type State, markRead, say } from '@/lib/tricks/store'
import { Icon } from './Art'
import { type Go, rankOf } from './TricksApp'

// הדפדפנים עוד לא מגדירים את הטיפוסים של זיהוי דיבור
interface Rec { lang: string; interimResults: boolean; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null; start(): void; abort(): void }
type RecCtor = new () => Rec
const recCtor = () => { const w = window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor }; return w.SpeechRecognition ?? w.webkitSpeechRecognition }

type Voice = 'off' | 'listen' | 'speak'
const START = ['מה האתגר של היום?', 'איך עושים באני הופ?', 'כמה נקודות יש לי?']

export default function Bot({ s, me, go }: { s: State; me: Rider; go: Go }) {
  const [text, setText] = useState('')
  const [last, setLast] = useState<BotReply | null>(null)
  const [voice, setVoice] = useState<Voice>('off')
  const [heard, setHeard] = useState('')
  const [err, setErr] = useState('')
  const on = useRef(false)
  const rec = useRef<Rec | null>(null)
  const end = useRef<HTMLDivElement>(null)
  const ctx = useRef({ s, me })
  useEffect(() => { ctx.current = { s, me } })
  const msgs = s.msgs.filter(m => m.userId === me.id)

  useEffect(() => { markRead(me.id); end.current?.scrollIntoView({ block: 'end', behavior: 'instant' }) }, [me.id, msgs.length, last])

  const stop = useCallback(() => {
    on.current = false; rec.current?.abort(); rec.current = null
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel()
    setVoice('off'); setHeard('')
  }, [])
  useEffect(() => stop, [stop])

  function answer(input: string): BotReply {
    const c = ctx.current
    say(me.id, 'me', input)
    const r = reply(input, { rider: c.me, clips: c.s.clips, rank: rankOf(c.s, me.id) })
    say(me.id, 'bot', r.text); setLast(r)
    return r
  }
  function send(input: string) { const v = input.trim().slice(0, 300); if (v) { answer(v); setText('') } }

  function speak(t: string, then: () => void) {
    if (typeof speechSynthesis === 'undefined') return then()
    const u = new SpeechSynthesisUtterance(t.replace(/ס״מ/g, 'סנטימטר').replace(/־/g, ' '))
    u.lang = 'he-IL'
    const v = speechSynthesis.getVoices().find(x => /^(he|iw)/i.test(x.lang)); if (v) u.voice = v
    let fired = false; const once = () => { if (!fired) { fired = true; clearTimeout(guard); then() } }
    // יש דפדפנים בלי קול בעברית שלא מודיעים על סיום; לא נתקעים בגללם
    const guard = setTimeout(once, 4000 + t.length * 110)
    u.onend = once; u.onerror = once
    setVoice('speak'); speechSynthesis.cancel(); speechSynthesis.speak(u)
  }
  function listen(quiet = 0) {
    const C = recCtor(); if (!C || !on.current) return
    const r = new C(); rec.current = r; r.lang = 'he-IL'; r.interimResults = true
    let final = ''; let failed = ''
    r.onresult = e => { const x = e.results[e.results.length - 1]; setHeard(x[0].transcript); if (x.isFinal) final = x[0].transcript }
    r.onerror = e => { failed = e.error }
    r.onend = () => {
      if (!on.current || rec.current !== r) return
      setHeard('')
      if (final.trim()) { const a = answer(final.trim()); return speak(a.text, () => { if (on.current) listen() }) }
      if (failed === 'not-allowed' || failed === 'service-not-allowed') { setErr('אין אישור למיקרופון. אפשר לאשר בהגדרות הדפדפן, או לכתוב.'); return stop() }
      if (failed && failed !== 'no-speech') { setErr('זיהוי הדיבור לא עובד כרגע. אפשר להמשיך בכתיבה.'); return stop() }
      if (quiet >= 1) return stop()
      listen(quiet + 1)
    }
    setVoice('listen')
    try { r.start() } catch { setErr('לא הצלחנו להפעיל את המיקרופון.'); stop() }
  }
  function talk() {
    setErr('')
    if (voice !== 'off') return stop()
    if (!me.voiceOk) return setErr('ההורה לא אישר שיחה בקול בהרשמה. אפשר לכתוב לי.')
    if (!recCtor()) return setErr('הדפדפן הזה לא תומך בשיחה בקול. נסו Chrome או Safari, או כתבו לי.')
    on.current = true; listen()
  }

  return (
    <section className="tg-bot">
      <header><span className="tg-face" data-v={voice}><Icon name="bot" size={34} /></span><div><h1>חישוק</h1><p>בוט, לא בן אדם</p></div></header>
      <div className="tg-msgs" role="log" aria-label="שיחה עם חישוק">
        {msgs.map(m => <p key={m.id} className={m.from}>{m.text}</p>)}
        {last?.action && <button className="tg-btn small" onClick={() => go(last.action!.go, last.action!.trick)}>{last.action.label}</button>}
        <div ref={end} className="tg-end" />
      </div>
      <div className="tg-say">
        {err && <p className="tg-err" role="alert">{err}</p>}
        {voice !== 'off' ? <p className="tg-live" aria-live="polite">{voice === 'listen' ? heard || 'אני מקשיב...' : 'חישוק מדבר...'}</p>
          : <div className="tg-chips">{(last?.ask ?? START).map(q => <button key={q} onClick={() => send(q)}>{q}</button>)}</div>}
        <form onSubmit={e => { e.preventDefault(); send(text) }}>
          <button type="button" className={`tg-mic${voice !== 'off' ? ' on' : ''}`} onClick={talk} aria-label={voice === 'off' ? 'לדבר עם חישוק' : 'לסיים את השיחה'}><Icon name={voice === 'off' ? 'mic' : 'stop'} /></button>
          <input value={text} onChange={e => setText(e.target.value)} placeholder="שאלו את חישוק" aria-label="הודעה לחישוק" maxLength={300} autoComplete="off" />
          <button className="tg-send" aria-label="שליחה" disabled={!text.trim()}><Icon name="send" /></button>
        </form>
      </div>
    </section>
  )
}
