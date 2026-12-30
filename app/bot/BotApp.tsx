'use client'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import Track, { type Mode } from './Track'
import Results, { type ResultView } from './Results'
import { canRecord, hasNative, hush, listenNative, record, speak, unlockSpeech, type Recording } from './voice'
import type { Activity } from '@/lib/bot/activities'
import type { Turn } from '@/lib/bot/ai'
import type { BotAnswer } from '@/lib/bot/answer'
import { applyHints, changed, promptOf, readHints, readSignUp, tidy, wantsOut, type Hints, type SignUp } from '@/lib/bot/signup'
import { aloud, canSay, nobodySpoke, said } from '@/lib/bot/spoken'
import { CARDS, GROUPS, type Card } from '@/lib/bot/tricks'
import { payPath } from '@/lib/payment-links'
import { HELP_CONTACT, isQuestion, nextStep, parseAnswer, type Answers, type Step, type StepId } from '@/lib/register-bot'
import './bot.css'

// The customers' app. It knows only what it is handed here and by /api/bot/*:
// public text. The one thing it can send is a registration, one way.

type Go = 'register' | 'tricks' | 'results' | 'game'
type Item = {
  id: number
  from: 'bot' | 'me'
  text?: string
  card?: string
  results?: ResultView[]
  show?: 'home' | 'activities' | 'tricks' | 'game' | 'results-link'
  group?: Card['group']
  /** Show these activities only. */
  only?: string[]
  link?: { href: string; label: string }
}
type Reg = { answers: Answers; order: StepId[]; id: string; hints: Hints }
type Who = 'adult' | 'kid'
type InstallEvent = Event & { prompt: () => Promise<void> }

const WHO_KEY = 'tb_bot_who'
const FEDERATION = 'https://israelcycling.org.il'
const HELLO = 'היי, מה נשמע? אני הבוט של טבע בייק. דברו איתי חופשי, או בחרו:'
const KID_REGISTER = 'איזה כיף שבא לכם להצטרף! להרשמה צריך הורה. תביאו אותו, הוא ילחץ למטה על "אני ההורה" ונמשיך יחד.'

const newId = () => {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 15) | 64
  b[8] = (b[8] & 63) | 128
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}
const post = (url: string, body: unknown) =>
  fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

export default function BotApp({ activities, preview }: { activities: Activity[]; preview: boolean }) {
  const [who, setWho] = useState<Who | null | undefined>(undefined)
  const [items, setItems] = useState<Item[]>([{ id: 0, from: 'bot', text: HELLO }, { id: 1, from: 'bot', show: 'home' }])
  const [mode, setMode] = useState<Mode>('idle')
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState('')
  const [reg, drawReg] = useState<Reg | null>(null)
  /** The registration as it is this moment: a spoken answer can arrive before the screen was redrawn. */
  const regNow = useRef<Reg | null>(null)
  const setReg = (x: Reg | null) => { regNow.current = x; drawReg(x) }
  const current = () => {
    const at = regNow.current
    const n = at ? nextStep(at.answers) : null
    return { reg: at, step: n?.kind === 'ask' ? n.step : null }
  }
  const [saveFailed, setSaveFailed] = useState(false)
  const [sound, setSound] = useState(true)
  const [menu, setMenu] = useState(false)
  const [installed, setInstalled] = useState(true)
  const [ios, setIos] = useState(false)
  const [micOk, setMicOk] = useState(false)

  const level = useRef(0)
  const nextItem = useRef(2)
  const rec = useRef<Recording | null>(null)
  /** The conversation so far, kept only here, so the bot follows what was said. */
  const talkLog = useRef<Turn[]>([{ who: 'bot', text: HELLO }])
  const offer = useRef<BotAnswer['offer']>(undefined)
  /** Who is being registered, when it was said before the activity was picked. */
  const pending = useRef<Hints>({})
  const choosing = useRef(false)
  const install = useRef<InstallEvent | null>(null)
  const voiceNote = useRef(false)
  /** This conversation is spoken: questions are read aloud and the microphone opens after them. */
  const byVoice = useRef(false)
  /** What is being said now. A newer one makes the older one's ending count for nothing. */
  const turn = useRef(0)
  const opening = useRef(false)
  /** Spoken answers in a row that were not understood. */
  const misses = useRef(0)
  const native = useRef(false)
  const toldVoice = useRef(false)
  /** The newest version of what a sound that ends later has to call. */
  const now = useRef<{ talk: (auto?: boolean) => void; heardText: (t: string) => void }>({ talk: () => {}, heardText: () => {} })
  const end = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)

  const next = reg ? nextStep(reg.answers) : null
  const step = next?.kind === 'ask' ? next.step : null

  const add = useCallback((x: Omit<Item, 'id'>) => {
    const id = nextItem.current++
    setItems((l) => [...l, { ...x, id }])
  }, [])

  useEffect(() => {
    let saved: Who | null = null
    try { const v = localStorage.getItem(WHO_KEY); saved = v === 'adult' || v === 'kid' ? v : null } catch { /* asked each time */ }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- known only on the device
    setWho(saved)
    setMicOk(canRecord())
    setIos(/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))
    setInstalled(window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true)
    window.speechSynthesis?.getVoices() // starts loading the list
    // On a preview the saved icon must carry the preview's pass (app.webmanifest/route.ts).
    const pass = new URLSearchParams(location.search).get('app')
    if (preview && pass && /^[A-Za-z0-9]{10,64}$/.test(pass)) history.replaceState(null, '', `/bot?_vercel_share=${pass}&app=${pass}`)
    const onInstall = (e: Event) => { e.preventDefault(); install.current = e as InstallEvent }
    window.addEventListener('beforeinstallprompt', onInstall)
    const onHide = () => { if (document.hidden) { turn.current++; rec.current?.cancel(); rec.current = null; hush() } }
    document.addEventListener('visibilitychange', onHide)
    return () => {
      window.removeEventListener('beforeinstallprompt', onInstall)
      document.removeEventListener('visibilitychange', onHide)
      rec.current?.cancel(); hush()
    }
  }, [preview])

  useEffect(() => {
    if (items.length <= 2) return
    // The last question goes to the top, so a long answer is read from its start.
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const mine = end.current?.parentElement?.querySelectorAll('.tb-msg.me')
    const at = mine?.[mine.length - 1] ?? end.current
    at?.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' })
  }, [items, busy, step?.id])

  /** Says it on the track: aloud when there is a voice, otherwise the rider jumps for about as long. */
  function perform(text: string, loud: boolean, listen = false) {
    const mine = ++turn.current
    setMode('speak')
    const rest = () => {
      if (turn.current !== mine) return
      setMode('idle')
      if (listen && loud && sound && misses.current < 2) now.current.talk(true)
    }
    if (loud && sound && text) {
      if (speak(text, rest)) return
      if (!voiceNote.current) {
        voiceNote.current = true
        add({ from: 'bot', text: 'בטלפון הזה אין קול בעברית, אז אני עונה בכתב.' })
      }
    }
    setTimeout(rest, Math.min(6000, 1500 + text.length * 25))
  }

  function choose(w: Who) {
    try { localStorage.setItem(WHO_KEY, w) } catch { /* asked again next time */ }
    setWho(w)
    unlockSpeech()
    perform('', false)
  }

  function open(go: Go) {
    hush()
    if (go === 'register') {
      add({ from: 'me', text: 'הרשמה לפעילות' })
      if (who === 'kid') { add({ from: 'bot', text: KID_REGISTER }); perform('', false); return }
      add({ from: 'bot', text: 'לאן נרשמים? לחוג שבועי אני רושם אתכם כאן. לפעילות מיוחדת נפתח הטופס שלה.' })
      add({ from: 'bot', show: 'activities' })
      choosing.current = true
    } else if (go === 'tricks') {
      add({ from: 'me', text: 'תרגילים וקפיצות' })
      add({ from: 'bot', text: 'בחרו תרגיל, או פשוט שאלו אותי.', })
      add({ from: 'bot', show: 'tricks', group: 'basics' })
    } else if (go === 'results') {
      add({ from: 'me', text: 'מי מוביל בעולם?' })
      void loadResults()
      return
    } else {
      add({ from: 'me', text: 'המשחק' })
      add({ from: 'bot', show: 'game' })
    }
    perform('', false)
  }

  async function loadResults() {
    setBusy(true); setMode('think')
    try {
      const d = await (await fetch('/api/bot/results')).json()
      if (d.results?.length) add({ from: 'bot', results: d.results })
      else add({ from: 'bot', text: 'לא הצלחתי לקרוא תוצאות עכשיו, אז אני לא מנחש. נסו שוב עוד מעט.' })
    } catch { add({ from: 'bot', text: 'אין חיבור. בדקו את האינטרנט ונסו שוב.' }) }
    add({ from: 'bot', show: 'results-link' })
    setBusy(false); perform('', false)
  }

  async function ask(q: string, aloud: boolean, full = q) {
    setBusy(true); setMode('think')
    let a: BotAnswer & { resultsData?: ResultView[] } = { text: 'אין חיבור. בדקו את האינטרנט ונסו שוב.', by: 'unsure' }
    try {
      const d = await (await post('/api/bot/ask', { question: full, adult: who === 'adult', history: talkLog.current.slice(-12), offer: offer.current })).json()
      if (typeof d.text === 'string') a = d
    } catch { /* the text above */ }
    offer.current = a.offer
    let say = a.text
    if (a.results) {
      const r = a.resultsData ?? []
      const top = r[0]
      say = top
        ? `${top.title} ${top.year}. ${[top.men[0] && `בגברים ראשון ${top.men[0].name}`, top.men[1] && `שני ${top.men[1].name}`, top.women[0] && `בנשים ראשונה ${top.women[0].name}`].filter(Boolean).join(', ')}.`
        : 'לא הצלחתי לקרוא את התוצאות עכשיו, אז אני לא מנחש.'
      add({ from: 'bot', text: say })
      if (r.length) add({ from: 'bot', results: r })
    } else if (a.card) add({ from: 'bot', card: a.card })
    else {
      // Registering is a parent's step, so a child gets that answer and not the list.
      if (a.go === 'register' && who === 'kid') say = KID_REGISTER
      add({ from: 'bot', text: say })
    }
    if (a.go === 'register' && who !== 'kid') { add({ from: 'bot', show: 'activities' }); choosing.current = true }
    if (a.go === 'tricks') add({ from: 'bot', show: 'tricks', group: 'basics' })
    talkLog.current.push({ who: 'user', text: q }, { who: 'bot', text: say })
    if (a.go === 'game') add({ from: 'bot', show: 'game' })
    if (a.go === 'results' && !a.results) add({ from: 'bot', show: 'results-link' })
    setBusy(false)
    perform(say, aloud)
  }

  // ── registration for a weekly class ───────────────────────────────────────
  /** Asks the next question, aloud too when the conversation is spoken. */
  function put(st: Step, text: string) {
    add({ from: 'bot', text, link: st.link })
    perform(aloud(text, st), byVoice.current, canSay(st))
  }

  function startClass(hints: Hints = {}, shown = 'חוג שבועי') {
    const { answers, filled } = applyHints({}, hints)
    const n = nextStep(answers)
    if (shown) add({ from: 'me', text: shown })
    if (n.kind === 'external') { add({ from: 'bot', text: n.text, link: n.link }); return }
    if (n.kind !== 'ask') return
    setReg({ answers, order: filled, id: newId(), hints })
    setSaveFailed(false)
    if (byVoice.current && !toldVoice.current) {
      toldVoice.current = true
      add({ from: 'bot', text: 'נעבור סעיף סעיף. מה שתגידו בקול עובר תמלול ולא נשמר אצלנו. מייל ופרטים רפואיים כותבים, לא אומרים.' })
    }
    put(n.step, promptOf(n.step, answers, hints))
  }

  /** Someone asked in words to be registered. Read here on the phone, not sent to the AI. */
  function signUp(want: SignUp, words: string) {
    add({ from: 'me', text: words })
    if (want.kind === 'class') { const h = { ...pending.current, ...want.hints }; pending.current = {}; startClass(h, ''); return }
    const one = want.kind === 'activity' && want.ids.length === 1 ? activities.find((a) => a.id === want.ids[0]) : undefined
    const text = one ? `סבבה, ${one.title}, ${one.when}. ההרשמה בטופס שלה, ובסופו התשלום או ההמשך:`
      : want.kind === 'activity' ? 'יש כמה כאלה. למה התכוונתם?'
      : want.kind === 'missing' ? 'לא מצאתי פעילות כזאת אצלנו. אלה הפעילויות שפתוחות עכשיו, לאיזו מהן?'
      : 'בשמחה! לאיזו פעילות נרשמים? לחוג שבועי אני שואל כאן שאלה אחרי שאלה.'
    add({ from: 'bot', text })
    add({ from: 'bot', show: 'activities', only: want.kind === 'activity' ? want.ids : undefined })
    talkLog.current.push({ who: 'user', text: 'רוצה להירשם' }, { who: 'bot', text })
    offer.current = undefined
    choosing.current = true
    pending.current = want.kind === 'open' ? want.hints : {}
    perform(text, byVoice.current, !one)
  }

  async function save(a: Answers, id: string) {
    setBusy(true); setMode('think'); setSaveFailed(false)
    try {
      const r = await post('/api/register-bot', { id, answers: a, utm_source: 'app' })
      const d = await r.json()
      if (!r.ok || !d.ok) throw new Error(d.error || 'משהו השתבש. נסו שוב.')
      setReg(null)
      if (d.test) add({ from: 'bot', text: `זו גרסת ניסיון, אז כלום לא נשמר ולא נשלח. באתר החי ההרשמה הייתה נקלטת: ${d.label}${d.amount ? `, ₪${d.amount} לחודש, ואז תשלום באשראי` : ''}.` })
      else if (d.payCode) add({ from: 'bot', text: `נרשמתם! נשאר לשלם ₪${d.amount} עבור החודש הראשון, בעמוד מאובטח.`, link: { href: payPath(d.payCode), label: `לתשלום ₪${d.amount} באשראי` } })
      else add({ from: 'bot', text: 'נרשמתם! לא חויבתם עכשיו. ניצור איתכם קשר להמשך.' })
      setBusy(false); perform(d.test ? 'סיימנו. זו גרסת ניסיון, אז כלום לא נשמר.' : d.payCode ? 'נרשמתם! נשאר לשלם, לחצו על הכפתור.' : 'נרשמתם! ניצור איתכם קשר.', byVoice.current)
    } catch (e) {
      setSaveFailed(true); setBusy(false); setMode('idle')
      add({ from: 'bot', text: e instanceof Error && !(e instanceof TypeError) && !(e instanceof SyntaxError) ? e.message : 'אין חיבור. בדקו את האינטרנט ונסו שוב.' })
    }
  }

  function answer(raw: string, shown = raw) {
    const { reg, step } = current()
    if (!reg || !step) return
    const more = step.id === 'notes' ? {} : readHints(raw)
    // "אני אמא" in the middle of an adult's registration: it is the child who is registered.
    const swap = more.type === 'kids' && reg.answers.type === 'adults'
    const hints: Hints = { ...reg.hints, ...more, ...(swap ? { child_age: more.child_age } : {}) }
    add({ from: 'me', text: shown })
    setDraft('')
    const p = parseAnswer(step, tidy(step, raw))
    const fix = !p.ok && !swap ? changed(reg.answers, more) : null
    if (!p.ok && !swap && !fix) {
      misses.current++
      const text = step.id === 'confirm' ? 'מה לתקן? אפשר להגיד למשל "בעצם בן 10" או "בעצם ביריה", או ללחוץ "חזרה שלב".' : byVoice.current ? p.error.replace(/^כתבו/, 'אמרו או כתבו') : p.error
      add({ from: 'bot', text })
      perform(text, byVoice.current, canSay(step))
      return
    }
    misses.current = 0
    const base: Answers = swap ? {} : fix ? fix.answers : { ...reg.answers, ...(p.ok ? { [step.id]: p.value } : {}) }
    const { answers: a, filled } = applyHints(base, hints)
    const n = nextStep(a)
    if (n.kind === 'external') { add({ from: 'bot', text: n.text, link: n.link }); setReg(null); return }
    setReg({ ...reg, answers: a, hints, order: swap ? filled : fix ? [...reg.order.filter((k) => k in base), ...filled] : [...reg.order, step.id, ...filled] })
    if (n.kind === 'ask') put(n.step, (swap ? 'הבנתי, רושמים ילד/ה. ' : fix ? `${fix.what} ` : '') + promptOf(n.step, a, hints))
    else void save(a, reg.id)
  }

  function stop() {
    turn.current++; rec.current?.cancel(); rec.current = null; hush(); byVoice.current = false; setMode('idle')
    setReg(null); setSaveFailed(false)
    add({ from: 'bot', text: 'עצרנו את ההרשמה. כלום לא נשמר. אני כאן אם תרצו משהו אחר.' })
  }

  /** Right after "which activity?", "מורזין" alone is an answer. */
  function wanted(v: string): SignUp | null {
    const picking = choosing.current
    choosing.current = false
    const direct = readSignUp(v, activities)
    if (direct || !picking || /[?؟]\s*$/.test(v)) return direct
    const w = readSignUp(`להירשם ל${v.replace(/^ל/, '')}`, activities)
    return w && (w.kind === 'class' || w.kind === 'activity') ? w : null
  }

  function back() {
    const last = reg?.order[reg.order.length - 1]
    if (!reg || !last || busy) return
    const a = { ...reg.answers }
    delete a[last]
    // What is taken back is asked, not filled in again.
    const hints: Hints = { ...reg.hints }
    if (last in hints) delete hints[last as keyof Hints]
    setReg({ answers: a, order: reg.order.slice(0, -1), id: newId(), hints })
    setSaveFailed(false)
    const n = nextStep(a)
    misses.current = 0
    if (n.kind === 'ask') put(n.step, promptOf(n.step, a, hints))
  }

  /** One thing the visitor said, typed or spoken. */
  async function take(v: string, shown = v) {
    const { reg, step } = current()
    // Only a question leaves the phone during a registration. An answer, even an unclear one, stays here.
    if (reg && step && !isQuestion(step, v)) {
      if (step.id !== 'notes' && wantsOut(v)) { add({ from: 'me', text: shown }); setDraft(''); stop(); return }
      answer(v, shown)
      return
    }
    setDraft('')
    const want = !reg && who === 'adult' ? wanted(v) : null
    if (want) { signUp(want, shown); return }
    add({ from: 'me', text: shown })
    await ask(v, byVoice.current && !reg, reg?.answers.branch && !/חוג/.test(v) ? `${v.replace(/[?؟]\s*$/, '')} חוג ${reg.answers.branch}?` : v)
    if (reg && step) put(step, `נחזור להרשמה. ${step.id === 'confirm' ? 'הפרטים שלמעלה נכונים?' : promptOf(step, reg.answers, reg.hints)}`)
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const v = draft.trim()
    if (!v || busy) return
    // Whoever types an answer that could have been said wants to go on typing.
    if (canSay(step)) byVoice.current = false
    turn.current++; rec.current?.cancel(); rec.current = null; hush()
    await take(v)
  }

  // ── voice ─────────────────────────────────────────────────────────────────
  /** Opens the microphone: from a tap, or by itself after a spoken question. */
  async function talk(auto = false) {
    if (rec.current) { if (!auto) rec.current.stop(); return }
    if (busy || opening.current) return
    const mine = ++turn.current
    hush(); setMenu(false)
    if (!auto) { unlockSpeech(); misses.current = 0 }
    if (native.current) {
      try { rec.current = listenNative((t) => { rec.current = null; setMode('idle'); now.current.heardText(t) }); setMode('listen'); return }
      catch { native.current = false }
    }
    opening.current = true
    setMode('listen')
    try {
      const r = await record((l) => { level.current = l }, (sound) => {
        rec.current = null
        if (sound instanceof ArrayBuffer) { void heard(sound); return }
        setMode('idle')
        if (sound === 'blocked') add({ from: 'bot', text: 'המיקרופון פתוח אבל לא מגיע ממנו קול. אם אתם בשיחת טלפון, סיימו אותה ולחצו שוב.' })
        else if (sound === 'quiet' && !auto) add({ from: 'bot', text: 'לא שמעתי. לחצו על המיקרופון ודברו קרוב לטלפון.' })
      })
      // Something else happened while the phone was asking for permission.
      if (turn.current !== mine) r.cancel()
      else rec.current = r
    } catch (e) {
      setMode('idle')
      if (!auto) add({ from: 'bot', text: (e as Error).name === 'NotAllowedError' ? 'אין לי הרשאה למיקרופון. אשרו אותה כשהטלפון שואל, או בהגדרות הדפדפן, ולחצו שוב.' : 'לא הצלחתי לפתוח את המיקרופון. אם אתם בשיחת טלפון, סיימו אותה ונסו שוב.' })
    } finally { opening.current = false }
  }

  function heardText(raw: string) {
    const { step } = current()
    const text = said(raw, step)
    if (!text || nobodySpoke(raw, step)) {
      misses.current++
      add({ from: 'bot', text: 'לא שמעתי טוב. לחצו על המיקרופון ונסו שוב.' })
      return
    }
    byVoice.current = true
    void take(text, step?.id === 'phone' || step?.id === 'child_age' ? text : raw)
  }

  async function heard(wav: ArrayBuffer) {
    setBusy(true); setMode('think')
    let error = 'אין חיבור. בדקו את האינטרנט ונסו שוב.'
    try {
      const r = await fetch('/api/bot/voice', { method: 'POST', headers: { 'Content-Type': 'audio/wav', 'x-bot-adult': '1' }, body: wav })
      const d = await r.json()
      if (r.ok && d.text) { setBusy(false); setMode('idle'); now.current.heardText(d.text); return }
      error = d.error ?? error
      // Our speech service is full: from here the phone's own one listens.
      if ((r.status === 429 || r.status === 503) && hasNative()) { native.current = true; error = 'לא קלטתי. לחצו שוב על המיקרופון ואמרו עוד פעם.' }
    } catch { /* the text above */ }
    setBusy(false); setMode('idle')
    add({ from: 'bot', text: error })
  }

  useLayoutEffect(() => { now.current = { talk: (auto) => void talk(auto), heardText } })

  async function addToHome() {
    setMenu(false)
    if (install.current) { const e = install.current; install.current = null; await e.prompt(); return }
    add({ from: 'bot', text: ios
      ? 'באייפון, בדפדפן ספארי:\n1. לוחצים על כפתור השיתוף, ריבוע עם חץ למעלה. אם הוא לא מופיע, לוחצים קודם על שלוש הנקודות.\n2. גוללים ובוחרים "הוספה למסך הבית".\n3. לוחצים "הוסף".'
      : 'באנדרואיד, בדפדפן כרום:\n1. לוחצים על שלוש הנקודות למעלה.\n2. בוחרים "הוספה למסך הבית" או "התקנת האפליקציה".\n3. מאשרים.' })
  }

  const talkable = who === 'adult' && micOk && canSay(step)
  return (
    <main className="tb-bot">
      <section className="tb-top">
        <div className="tb-bar">
          {/* eslint-disable-next-line @next/next/no-img-element -- a small static logo */}
          <img src="/logo.png" alt="טבע בייק" width={118} height={31} />
          <div className="tb-bar-btns">
            <button type="button" onClick={() => { if (sound) hush(); setSound(!sound) }} aria-pressed={sound} aria-label={sound ? 'השתקת הקול' : 'הפעלת הקול'}><Speaker on={sound} /></button>
            <button type="button" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-label="תפריט">☰</button>
          </div>
        </div>
        <div className="tb-track"><Track mode={mode} level={level} /></div>
        <p className="tb-state" role="status">{mode === 'listen' ? 'מקשיב…' : mode === 'think' ? 'חושב…' : ''}</p>
        {preview && <p className="tb-preview">גרסת ניסיון: הרשמות לא נשמרות</p>}
        {menu && (
          <div className="tb-menu">
            {!installed && <button type="button" onClick={addToHome}>שמירה על מסך הבית</button>}
            {who && <button type="button" onClick={() => { setMenu(false); setReg(null); setWho(null) }}>{who === 'kid' ? 'אני ההורה' : 'החלפת משתמש'}</button>}
            <a href="/" target="_blank" rel="noopener">לאתר טבע בייק</a>
            <a href="/privacy" target="_blank" rel="noopener">פרטיות</a>
            <a href="/accessibility" target="_blank" rel="noopener">נגישות</a>
          </div>
        )}
      </section>

      <section className="tb-log" role="log" aria-live="polite" onClickCapture={() => setMenu(false)}>
        {who === null ? (
          <div className="tb-gate">
            <h1>מי איתי?</h1>
            <button type="button" className="tb-main" onClick={() => choose('adult')}>הורה או רוכב מעל 18</button>
            <button type="button" className="tb-alt" onClick={() => choose('kid')}>ילד/ה או נוער</button>
            <p>אני בוט, לא בן אדם, ואני יכול לטעות. שאלות חופשיות והקלטות של מבוגרים, גם בהרשמה בקול, עוברות לשירות בינה מלאכותית או לזיהוי הדיבור של הטלפון. אצלנו הן לא נשמרות.</p>
          </div>
        ) : who && items.map((m) => <Bubble key={m.id} item={m} activities={activities} kid={who === 'kid'} onGo={(g) => { pending.current = {}; open(g) }} onClass={() => { const h = pending.current; pending.current = {}; startClass(h) }} onCard={(c) => { add({ from: 'me', text: c.title }); add({ from: 'bot', card: c.id }); perform(c.short, false) }} />)}
        {busy && <div className="tb-dots" aria-label="רגע"><i /><i /><i /></div>}
        <div ref={end} />
      </section>

      {who && (
        <section className="tb-foot" onClickCapture={() => setMenu(false)}>
          {saveFailed && reg && <button type="button" className="tb-main" disabled={busy} onClick={() => save(reg.answers, reg.id)}>לנסות שוב</button>}
          {step?.options && (
            <div className="tb-chips tb-options">
              {step.options.map((o) => <button key={o.value} type="button" disabled={busy} onClick={() => answer(o.value, step.id === 'notes' ? 'אין' : o.label)}>{step.id === 'notes' ? 'אין' : o.label}{o.hint && <small>{o.hint}</small>}</button>)}
            </div>
          )}
          {reg ? (
            <div className="tb-links">
              {reg.order.length > 0 && <button type="button" disabled={busy} onClick={back}>חזרה שלב</button>}
              <button type="button" disabled={busy} onClick={stop}>ביטול ההרשמה</button>
            </div>
          ) : items.length > 2 && (
            <div className="tb-chips tb-quick">
              {who === 'kid' && <button type="button" onClick={() => { setWho(null) }}>אני ההורה</button>}
              {who === 'adult' && <button type="button" onClick={() => open('register')}>הרשמה</button>}
              <button type="button" onClick={() => open('tricks')}>תרגילים</button>
              <button type="button" onClick={() => open('results')}>תוצאות</button>
              <button type="button" onClick={() => open('game')}>המשחק</button>
            </div>
          )}
          <form onSubmit={submit} noValidate>
            <input
              ref={input} value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={step?.id === 'notes' ? 1000 : 300}
              aria-label={step ? 'התשובה שלכם' : 'שאלה לבוט'} placeholder={mode === 'listen' ? 'מקשיב…' : step && talkable ? 'דברו או כתבו' : step?.input ? 'כתבו כאן' : step ? 'או כתבו שאלה' : talkable ? 'כתבו או דברו איתי…' : 'כתבו לי…'}
              inputMode={step?.input === 'number' ? 'numeric' : step?.input === 'tel' ? 'tel' : step?.input === 'email' ? 'email' : 'text'}
              autoComplete={step?.id === 'full_name' ? 'name' : step?.id === 'phone' ? 'tel' : step?.id === 'email' ? 'email' : 'off'}
            />
            {draft.trim() || !talkable
              ? <button type="submit" className="tb-send" disabled={busy || !draft.trim()} aria-label="שליחה"><Send /></button>
              : <button type="button" className={`tb-send tb-mic${mode === 'listen' ? ' on' : ''}`} disabled={busy} onClick={() => talk()} aria-label={mode === 'listen' ? 'סיימתי לדבר' : 'לדבר עם הבוט'}>{mode === 'listen' ? <Stop /> : <Mic />}</button>}
          </form>
        </section>
      )}
    </main>
  )
}

const Svg = ({ d, fill }: { d: string; fill?: boolean }) => <svg viewBox="0 0 24 24" width={25} height={25} aria-hidden="true" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
const Mic = () => <Svg d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5 11.5a7 7 0 0 0 14 0M12 18.5V22" />
const Speaker = ({ on }: { on: boolean }) => <Svg d={on ? 'M4 9.5v5h3.5L12 18.5V5.5L7.5 9.5ZM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11' : 'M4 9.5v5h3.5L12 18.5V5.5L7.5 9.5ZM16 9.5l5 5M21 9.5l-5 5'} />
const Stop = () => <Svg fill d="M7 7h10v10H7z" />
const Send = () => <Svg d="M20 12H4m7-7-7 7 7 7" />

function Bubble({ item, activities, kid, onGo, onClass, onCard }: {
  item: Item; activities: Activity[]; kid: boolean; onGo: (g: Go) => void; onClass: () => void; onCard: (c: Card) => void
}) {
  const [group, setGroup] = useState<Card['group']>(item.group ?? 'basics')
  if (item.show === 'home') return (
    <div className="tb-tiles">
      <button type="button" onClick={() => onGo('register')}>הרשמה לפעילות</button>
      <button type="button" onClick={() => onGo('tricks')}>תרגילים וקפיצות</button>
      <button type="button" onClick={() => onGo('results')}>מי מוביל בעולם</button>
      <button type="button" onClick={() => onGo('game')}>המשחק <small>בקרוב</small></button>
    </div>
  )
  if (item.show === 'activities') return (
    <ul className="tb-acts">
      {!item.only && <li><div><strong>חוג שבועי</strong><span>ילדים, נוער ומבוגרים. נרשמים כאן בצ׳אט</span></div><button type="button" onClick={onClass}>להרשמה</button></li>}
      {activities.filter((a) => !item.only || item.only.includes(a.id)).map((a) => (
        <li key={a.id}><div><strong>{a.title}</strong><span>{a.when}{a.note && ` · ${a.note}`}</span><em>{a.needs}</em></div><a href={a.link} target="_blank" rel="noopener">{a.cta}</a></li>
      ))}
    </ul>
  )
  if (item.show === 'tricks') return (
    <div className="tb-tricks">
      <div className="tb-tabs">{GROUPS.map((g) => <button key={g.id} type="button" aria-pressed={g.id === group} onClick={() => setGroup(g.id)}>{g.label}</button>)}</div>
      <div className="tb-chips">{CARDS.filter((c) => c.group === group).map((c) => <button key={c.id} type="button" onClick={() => onCard(c)}>{c.title}</button>)}</div>
    </div>
  )
  if (item.show === 'game') return (
    <div className="tb-game">
      <strong>המשחק של טבע בייק בבנייה</strong>
      <p>כאן תראו איך אתם מתקדמים בתרגילים. הוא ייפתח רק אחרי שיהיה אישור הורים מסודר, ובינתיים אנחנו לא אוספים כלום: לא שמות, לא תמונות ולא סרטונים.</p>
      <button type="button" onClick={() => onGo('tricks')}>בינתיים, לתרגילים</button>
    </div>
  )
  if (item.show === 'results-link') return (
    <p className="tb-note">תוצאות ודירוג בישראל מתפרסמים באתר איגוד האופניים. <a href={FEDERATION} target="_blank" rel="noopener noreferrer">לאתר האיגוד</a></p>
  )
  if (item.results) return <Results results={item.results} />
  if (item.card) {
    const c = CARDS.find((x) => x.id === item.card)
    return c ? <TrickCard card={c} kid={kid} /> : null
  }
  return (
    <div className={`tb-msg ${item.from}`}>
      {item.text?.split(/(05\d-\d{7})/).map((t, i) => (i % 2 ? <a key={i} className="tel" dir="ltr" href={`tel:${t}`}>{t}</a> : t))}
      {item.link && <a href={item.link.href} target="_blank" rel="noopener">{item.link.label}</a>}
    </div>
  )
}

function TrickCard({ card: c, kid }: { card: Card; kid: boolean }) {
  return (
    <article className="tb-card">
      <h2>{c.title}</h2>
      <p>{c.short}</p>
      {c.before && <div className="before"><h3>לפני שמנסים</h3><ul>{c.before.map((x) => <li key={x}>{x}</li>)}</ul></div>}
      {c.steps && <ol>{c.steps.map((x) => <li key={x}>{x}</li>)}</ol>}
      {c.mistake && <p><b>טעות נפוצה:</b> {c.mistake}</p>}
      {c.safety && <p className="safe"><b>בטיחות:</b> {c.safety}</p>}
      {kid && c.group === 'jumps' && <p className="safe">קופצים רק כשיש מבוגר או מדריך לידכם.</p>}
      <p className="ask">רוצים ללמוד את זה איתנו? {HELP_CONTACT}</p>
    </article>
  )
}
