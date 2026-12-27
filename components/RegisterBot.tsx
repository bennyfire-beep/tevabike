'use client'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { payPath } from '@/lib/payment-links'
import {
  HELP_CONTACT, OPEN_BOT_EVENT, isQuestion, nextStep, parseAnswer, splitName,
  type Answers, type StepId,
} from '@/lib/register-bot'

// Registration chat: a floating button on the pages where people look for a
// class, and a chat window that registers them. The questions come from
// lib/register-bot.ts; free questions go to /api/register-bot/ask. Card details
// are never typed here: payment happens on iCredit's own page.

const PURPLE = '#7c3aed'
const PINK = '#db2777'
const INK = '#1a1230'
const FONT = 'Heebo, Arial, sans-serif'
const PAGES = ['/', '/register', '/haifa']

type Msg = { id: number; from: 'bot' | 'me'; text: string; link?: { href: string; label: string } }
type Result = { payCode: string | null; payExpected: boolean; amount: number | null }

const newId = () => {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 15) | 64
  b[8] = (b[8] & 63) | 128
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

/** Campaign tags that ContactWidget keeps for the session. */
const savedUtm = () => {
  try { return JSON.parse(sessionStorage.getItem('tb_utm') ?? '{}') } catch { return {} }
}

/** Plain text with clickable http(s) links. */
function Text({ children }: { children: string }) {
  return <>{children.split(/(https?:\/\/[^\s)\]]+)/g).map((part, i) =>
    /^https?:\/\//.test(part)
      ? <a key={i} href={part} target="_blank" rel="noopener noreferrer" style={{ color: PURPLE, textDecoration: 'underline', overflowWrap: 'anywhere' }}>{part}</a>
      : part)}</>
}

function greeting(): Msg[] {
  const first = nextStep({})
  return first.kind === 'ask' ? [{ id: 0, from: 'bot', text: first.step.prompt }] : []
}

export default function RegisterBot() {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [msgs, setMsgs] = useState<Msg[]>(greeting)
  const [answers, setAnswers] = useState<Answers>({})
  const [order, setOrder] = useState<StepId[]>([])
  const [regId, setRegId] = useState('')
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState<'' | 'ask' | 'save' | 'pay'>('')
  const [failed, setFailed] = useState(false)
  const [result, setResult] = useState<Result | null>(null)

  const nextMsgId = useRef(1)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const titleId = useId()

  const next = nextStep(answers)
  const step = next.kind === 'ask' ? next.step : null

  const say = useCallback((from: Msg['from'], text: string, link?: Msg['link']) => {
    const id = nextMsgId.current++
    setMsgs((m) => [...m, { id, from, text, link }])
  }, [])

  const close = useCallback(() => {
    setOpen(false)
    triggerRef.current?.focus()
  }, [])

  useEffect(() => {
    const show = () => setOpen(true)
    window.addEventListener(OPEN_BOT_EVENT, show)
    return () => window.removeEventListener(OPEN_BOT_EVENT, show)
  }, [])

  // iPhone's back button restores this page exactly as it was left.
  useEffect(() => {
    const back = (e: PageTransitionEvent) => { if (e.persisted) setBusy('') }
    window.addEventListener('pageshow', back)
    return () => window.removeEventListener('pageshow', back)
  }, [])

  useEffect(() => {
    if (!open) return
    dialogRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); close(); return }
      if (e.key !== 'Tab' || !dialogRef.current) return
      const f = Array.from(dialogRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), a[href]'))
      if (!f.length) return
      const at = document.activeElement
      if (e.shiftKey && (at === f[0] || at === dialogRef.current)) { e.preventDefault(); f[f.length - 1].focus() }
      else if (!e.shiftKey && at === f[f.length - 1]) { e.preventDefault(); f[0].focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, close])

  useEffect(() => { if (open) endRef.current?.scrollIntoView({ block: 'end' }) }, [open, msgs, busy, result])
  // Typing steps: put the cursor in the box. Choice steps leave the phone keyboard closed.
  useEffect(() => { if (open && step?.input) inputRef.current?.focus() }, [open, step?.id, step?.input])

  async function save(a: Answers, id: string) {
    setBusy('save')
    setFailed(false)
    try {
      const r = await fetch('/api/register-bot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, answers: a, ...savedUtm() }),
      })
      const d = await r.json()
      if (!r.ok || !d.ok) throw new Error(d.error || 'משהו השתבש. נסו שוב.')
      setResult(d)
      say('bot', d.payCode
        ? `נרשמתם! 🎉\nנשאר לשלם ₪${d.amount} עבור החודש הראשון. פרטי הכרטיס מוזנים בעמוד המאובטח של iCredit ולא נשמרים אצלנו.`
        : d.payExpected
          ? `נרשמתם! 🎉\nלא הצלחתי לפתוח תשלום כרגע. ניצור איתכם קשר להשלמת התשלום.`
          : 'נרשמתם! 🎉\nלא חייבנו אתכם עכשיו. ניצור איתכם קשר בקרוב להמשך.')
    } catch (e) {
      setFailed(true)
      say('bot', e instanceof Error && !(e instanceof TypeError) && !(e instanceof SyntaxError) ? e.message : 'אין חיבור. בדקו את האינטרנט ונסו שוב.')
    }
    setBusy('')
  }

  function answer(raw: string, shown = raw) {
    if (!step || busy) return
    const p = parseAnswer(step, raw)
    say('me', shown)
    setDraft('')
    if (!p.ok) { say('bot', p.error); return }
    const a = { ...answers, [step.id]: p.value }
    setAnswers(a)
    setOrder((o) => [...o, step.id])
    const n = nextStep(a)
    if (n.kind === 'ask') say('bot', n.step.prompt, n.step.link)
    else if (n.kind === 'external') say('bot', n.text, n.link)
    else {
      const id = regId || newId()
      setRegId(id)
      void save(a, id)
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const v = draft.trim()
    if (!v || !step || busy) return
    // Typed text that is not one of the options is treated as a question too.
    const unknownChoice = !step.input && v.length > 12 && !parseAnswer(step, v).ok
    if (!isQuestion(step, v) && !unknownChoice) { answer(v); return }
    say('me', v)
    setDraft('')
    setBusy('ask')
    let text = `לא הצלחתי לענות כרגע. אפשר לשאול את ${HELP_CONTACT}.`
    try {
      const r = await fetch('/api/register-bot/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: v }),
      })
      const d = await r.json()
      if (r.ok && d.answer) text = d.answer
    } catch { /* the fallback text above */ }
    say('bot', text)
    say('bot', step.id === 'confirm' ? 'נחזור להרשמה: הפרטים שלמעלה נכונים?' : `נחזור להרשמה. ${step.id === 'type' ? 'את מי רושמים?' : step.prompt}`, step.link)
    setBusy('')
  }

  function back() {
    const last = order[order.length - 1]
    if (!last || busy) return
    const a = { ...answers }
    delete a[last]
    setAnswers(a)
    setOrder((o) => o.slice(0, -1))
    setRegId('') // changed answers are a new registration, not a resend
    setFailed(false)
    const n = nextStep(a)
    if (n.kind === 'ask') say('bot', `חזרנו שלב. ${n.step.id === 'type' ? 'את מי רושמים?' : n.step.prompt}`, n.step.link)
  }

  function restart() {
    setMsgs(greeting()); setAnswers({}); setOrder([]); setRegId(''); setDraft(''); setFailed(false); setResult(null)
  }

  async function pay() {
    if (!result?.payCode || busy) return
    setBusy('pay')
    const { first, last } = splitName(answers.full_name ?? '')
    try {
      const r = await fetch(`/api/pay/${result.payCode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ first_name: first, last_name: last, email: answers.email, phone: answers.phone }),
      })
      const d = await r.json()
      if (r.ok && d.payUrl) { window.location.assign(d.payUrl); return }
      say('bot', d.error ?? 'לא הצלחתי לפתוח את עמוד התשלום. נסו שוב.', { href: payPath(result.payCode), label: 'לעמוד התשלום שלכם' })
    } catch {
      say('bot', 'אין חיבור. בדקו את האינטרנט ונסו שוב.')
    }
    setBusy('')
  }

  if (!PAGES.includes(pathname ?? '')) return null

  const pill: React.CSSProperties = {
    minHeight: 44, padding: '8px 16px', borderRadius: 22, border: `1.5px solid ${PURPLE}`, background: '#fff',
    color: '#5b21b6', fontFamily: FONT, fontSize: 15, fontWeight: 700, cursor: 'pointer', textAlign: 'right',
  }
  const main: React.CSSProperties = {
    width: '100%', minHeight: 50, border: 'none', borderRadius: 12, background: PURPLE, color: '#fff',
    fontFamily: FONT, fontSize: 17, fontWeight: 800, cursor: 'pointer',
  }
  const quiet: React.CSSProperties = {
    minHeight: 36, padding: '4px 8px', border: 'none', background: 'none', color: '#5f5478',
    fontFamily: FONT, fontSize: 14, textDecoration: 'underline', cursor: 'pointer',
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="rb-trigger"
        style={{
          position: 'fixed', bottom: 24, right: 24, zIndex: 9998, height: 56, borderRadius: 28, padding: '0 20px',
          display: open ? 'none' : 'flex', alignItems: 'center', gap: 8, background: PURPLE, color: '#fff',
          border: '3px solid #fff', boxShadow: '0 4px 18px rgba(26,18,48,0.4)',
          fontFamily: FONT, fontSize: 16, fontWeight: 800, cursor: 'pointer',
        }}
      >
        <span aria-hidden="true" style={{ fontSize: 20 }}>💬</span>
        <span>הרשמה בצ&apos;אט</span>
      </button>

      {open && (
        <div
          role="presentation"
          onMouseDown={(e) => { if (e.target === e.currentTarget) close() }}
          className="rb-backdrop"
          style={{ position: 'fixed', inset: 0, zIndex: 10000, background: 'rgba(20,10,35,0.55)', direction: 'rtl', fontFamily: FONT }}
        >
          <style>{`
            .rb-window { position:absolute; inset:0; height:100dvh; }
            @media (min-width:640px) { .rb-window { inset:auto 24px 24px auto; width:410px; height:min(680px, calc(100dvh - 48px)); border-radius:18px; } }
            .rb-window button:focus-visible, .rb-window a:focus-visible, .rb-window input:focus-visible { outline:3px solid ${PINK}; outline-offset:2px; }
          `}</style>
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            className="rb-window"
            style={{ background: '#f6f3fb', color: INK, display: 'flex', flexDirection: 'column', overflow: 'hidden', outline: 'none' }}
          >
            <div style={{ background: PURPLE, color: '#fff', padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
              <h2 id={titleId} style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>הרשמה לחוגי טבע בייק</h2>
              <button type="button" onClick={close} aria-label="סגירת הצ'אט" style={{ background: 'rgba(255,255,255,0.2)', border: 'none', color: '#fff', width: 44, height: 44, borderRadius: 10, fontSize: 20, cursor: 'pointer' }}>✕</button>
            </div>

            <div role="log" aria-live="polite" style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
              {msgs.map((m) => (
                <div key={m.id} style={{
                  alignSelf: m.from === 'bot' ? 'flex-start' : 'flex-end', maxWidth: '85%', padding: '10px 14px', borderRadius: 14,
                  background: m.from === 'bot' ? '#fff' : '#e4d8fb', color: INK, fontSize: 16, lineHeight: 1.5,
                  whiteSpace: 'pre-line', overflowWrap: 'anywhere',
                }}>
                  <Text>{m.text}</Text>
                  {m.link && <a href={m.link.href} target="_blank" rel="noopener noreferrer" style={{ display: 'block', marginTop: 8, color: '#5b21b6', fontWeight: 700, textDecoration: 'underline' }}>{m.link.label}</a>}
                </div>
              ))}
              {(busy === 'ask' || busy === 'save') && <div style={{ alignSelf: 'flex-start', color: '#5f5478', fontSize: 15 }}>{busy === 'ask' ? 'בודק…' : 'שומר את ההרשמה…'}</div>}
              <div ref={endRef} />
            </div>

            <div style={{ flexShrink: 0, background: '#fff', borderTop: '1px solid #ddd3ee', padding: '12px 16px calc(12px + env(safe-area-inset-bottom))', maxHeight: '55%', overflowY: 'auto' }}>
              {result ? (
                <>
                  {result.payCode && (
                    <button type="button" onClick={pay} disabled={!!busy} style={{ ...main, background: PINK, opacity: busy ? 0.6 : 1 }}>
                      {busy === 'pay' ? 'פותחים את עמוד התשלום…' : `לתשלום ₪${result.amount} באשראי`}
                    </button>
                  )}
                  <button type="button" onClick={restart} disabled={!!busy} style={quiet}>לרשום עוד מישהו</button>
                </>
              ) : failed ? (
                <button type="button" onClick={() => save(answers, regId)} disabled={!!busy} style={main}>לנסות שוב</button>
              ) : step ? (
                <>
                  {step.options && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                      {step.options.map((o) => (
                        <button key={o.value} type="button" disabled={!!busy} onClick={() => answer(o.value, o.label)} style={{ ...pill, opacity: busy ? 0.6 : 1 }}>
                          {o.label}
                          {o.hint && <span style={{ display: 'block', fontSize: 13, fontWeight: 500, color: '#5f5478' }}>{o.hint}</span>}
                        </button>
                      ))}
                    </div>
                  )}
                  <form onSubmit={submit} noValidate style={{ display: 'flex', gap: 8 }}>
                    <input
                      ref={inputRef}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      aria-label={step.input ? 'התשובה שלכם' : 'שאלה לבוט'}
                      placeholder={step.input ? 'כתבו כאן' : 'או כתבו שאלה'}
                      inputMode={step.input === 'number' ? 'numeric' : step.input === 'tel' ? 'tel' : step.input === 'email' ? 'email' : 'text'}
                      autoComplete={step.id === 'full_name' ? 'name' : step.id === 'phone' ? 'tel' : step.id === 'email' ? 'email' : 'off'}
                      maxLength={step.id === 'notes' ? 1000 : 300}
                      style={{ flex: 1, minWidth: 0, minHeight: 46, padding: '0 12px', fontSize: 16, borderRadius: 10, border: '1.5px solid #b9a9d6', color: INK, background: '#fff', fontFamily: FONT }}
                    />
                    <button type="submit" disabled={!!busy || !draft.trim()} style={{ ...main, width: 'auto', minHeight: 46, padding: '0 18px', fontSize: 16, opacity: busy || !draft.trim() ? 0.5 : 1 }}>שליחה</button>
                  </form>
                </>
              ) : null}
              {!result && order.length > 0 && !busy && (
                <div style={{ marginTop: 6 }}>
                  <button type="button" onClick={back} style={quiet}>חזרה שלב אחד</button>
                  <button type="button" onClick={restart} style={quiet}>להתחיל מחדש</button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
