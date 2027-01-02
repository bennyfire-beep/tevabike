'use client'
import { mailAloud, mailHeard, type Part } from '@/lib/bot/mail'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import Track, { type Mode } from './Track'
import Results, { type ResultView } from './Results'
import { canRecord, closeMic, hush, micIsOpen, micAway, micBack, micOpens, record, restMic, speak, unlockSpeech, type Recording, lastLevels, setStudio } from './voice'
import type { Activity } from '@/lib/bot/activities'
import type { Turn } from '@/lib/bot/ai'
import type { BotAnswer } from '@/lib/bot/answer'
import { aboutActivity, aloudForm, amountOf, fixField, formFor, formStep, plainly, readField, saidAgain, startForm, type Form, type FormStep, type Got, type Prices } from '@/lib/bot/forms'
import { asksActivities, closest, complete } from '@/lib/bot/lexicon'
import { ASK_TO_REMEMBER, dropTalk, firstName, forget, readMemory, readTalk, saveMemory, saveTalk, wantsForget, welcomeBack, withSubject, type Subject } from '@/lib/bot/remember'
import { knownName, nearNames } from '@/lib/bot/names'
import { isNo, isYes } from '@/lib/bot/smalltalk'
import { applyHints, changed, promptOf, readHints, readSignUp, tidy, wantsOut, type Hints, type SignUp } from '@/lib/bot/signup'
import { aloud, canSay, nobodySpoke, numbers, pauseAfter, phoneHeard, said, sameWords, showPhone } from '@/lib/bot/spoken'
import { CARDS, findCards, GROUPS, type Card } from '@/lib/bot/tricks'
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
  /** Buttons that say something for the visitor. */
  choices?: string[]
}
/** A registration in the middle: for a weekly class, or for an activity with a form of its own. */
type Reg = { answers: Answers; order: StepId[]; id: string; hints: Hints; form?: { f: Form; activity: Activity; got: Got; order: string[]; prices: Prices | null } }
/** What is left to pay, on the sheet that opens at the end. No href: a preview. */
type Pay = { title: string; amount: number | null; href: string | null; mail: boolean }
type Who = 'adult' | 'kid'
type InstallEvent = Event & { prompt: () => Promise<void> }

const WHO_KEY = 'tb_bot_who'
const FEDERATION = 'https://israelcycling.org.il'
const SILENT = 'silent'
/** Shown when an age was not understood. Someone older says or types it. */
const MAIL_AGAIN = 'אז נתקן. אמרו רק את מה שלפני השטרודל, אות אחרי אות באנגלית, או תקנו כאן למטה.'
const TYPE_IT = 'עדיין לא קלטתי. הכי בטוח לכתוב את זה כאן למטה.'
const NO_AGE = 'לא קלטתי את הגיל. לחצו עליו כאן למטה, או כתבו אותו.'
const AGES = Array.from({ length: 14 }, (_, i) => String(i + 5))
const HELLO = 'היי, מה נשמע? אני הבוט של טבע בייק. דברו איתי חופשי, או בחרו:'
const KID_REGISTER = 'איזה כיף שבא לכם להצטרף! להרשמה צריך הורה. תביאו אותו, הוא ילחץ למטה על "אני ההורה" ונמשיך יחד.'

/** Someone asks to be told something: never an answer to a question of the registration. */
const TELL_ME = /^(?:רגע[, ]+|סליחה[, ]+|שנייה[, ]+|אבל )?(?:תגידו? לי|תגיד|ספרו? לי|תספרו? לי|תסבירו? לי|רוצה לדעת|רצינו לדעת|רציתי לדעת|רציתי לשאול|אני שואל|יש לי שאלה)(?:\s|$)/
/** More words than any answer here has: people are talking near the phone. */
const AROUND_US = 10
const LOST_TWICE = 'בואו נעשה את זה קל. אפשר להגיד "פעילויות", "תרגילים" או "תוצאות", או ללחוץ כאן:'
/** Choices read aloud, when an answer was missed twice. */
const orList = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')}, או ${l[l.length - 1]}` : l[0] ?? '')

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

const onIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
/** Milliseconds, for measuring how long things take. */
const clock = () => Math.round(performance.now())

/** Reads an answer that comes a line at a time: sentences first, and the whole answer last. */
async function readParts(r: Response, part: (t: string) => void) {
  const reader = r.body!.getReader(), text = new TextDecoder()
  let rest = '', done: (BotAnswer & { resultsData?: ResultView[] }) | null = null
  for (;;) {
    const x = await reader.read()
    rest += x.value ? text.decode(x.value, { stream: true }) : ''
    const lines = rest.split('\n')
    rest = lines.pop() ?? ''
    for (const l of lines) {
      if (!l) continue
      const d = JSON.parse(l)
      if (typeof d.part === 'string') part(d.part)
      else if (d.done) done = d.done
    }
    if (x.done) return done
  }
}

/** The question that a registration is at. null: all is answered. */
function stepOf(r: Reg | null): Step | FormStep | null {
  if (!r) return null
  if (r.form) return formStep(r.form.f, r.form.activity.title, r.form.got, r.form.prices)
  const n = nextStep(r.answers)
  return n.kind === 'ask' ? n.step : null
}
const fieldOf = (s: Step | FormStep | null) => (s && 'field' in s ? s.field : null)
const sayStep = (s: Step | FormStep, text: string) => ('field' in s ? aloudForm(s, text) : aloud(text, s))

export default function BotApp({ activities, preview }: { activities: Activity[]; preview: boolean }) {
  /** Remembering someone between visits waits for Benny's yes. On the live site only the talk that is open now is remembered. */
  const remembers = preview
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
    return { reg: regNow.current, step: stepOf(regNow.current) }
  }
  const [saveFailed, setSaveFailed] = useState(false)
  const [sound, setSound] = useState(true)
  const [menu, setMenu] = useState(false)
  const [installed, setInstalled] = useState(true)
  const [ios, setIos] = useState(false)
  const [micOk, setMicOk] = useState(false)
  const [nimrod, setNimrod] = useState(false)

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
  /** A spoken conversation is going on: the bot answers aloud and then listens by itself, until it is ended. */
  const byVoice = useRef(false)
  const [live, drawLive] = useState(false)
  const setLive = (on: boolean) => { byVoice.current = on; drawLive(on) }
  /** What the bot says now, to tell its own voice from people's. */
  const lastSaid = useRef('')
  const [picked, setPicked] = useState<string[]>([])
  const [pay, setPay] = useState<Pay | null>(null)
  /** What is being said now. A newer one makes the older one's ending count for nothing. */
  const turn = useRef(0)
  const opening = useRef(false)
  const awake = useRef(0)
  /** Spoken answers in a row that were not understood. */
  const misses = useRef(0)
  const unfixed = useRef(false)
  /** The question now open was not understood once: what can be tapped is shown. */
  const [stuck, setStuck] = useState(false)
  /** "התכוונתם ל...?": the choice that a yes stands for. */
  const guess = useRef<{ step: string; label: string; said?: boolean } | null>(null)
  /** The speech service was sure of what it just wrote. */
  const heardWell = useRef(true)
  /** A name or an age that was read back and confirmed. */
  const confirmed = useRef('')
  const doubts = useRef(0)
  /** Answers in a row that the bot had nothing for. */
  const lost = useRef(0)
  /** Times in a row that people near the phone were heard and not answered. */
  const noise = useRef(0)
  /** What this talk is about, and what "yes" to the opening goes on with. */
  const subjects = useRef<Subject[]>([])
  const before = useRef<string[]>([])
  const goOn = useRef<Subject | null>(null)
  const myName = useRef('')
  const askedToRemember = useRef(false)
  /** The answer being taken was spoken. */
  const spokenAnswer = useRef(false)
  /** A name was just taken from speech: it is read back, and can be corrected. */
  const [named, setNamed] = useState<'' | 'name' | 'phone'>('')
  /** The part of a phone number that was heard so far. */
  const partOfPhone = useRef('')
  const partOfMail = useRef<Part>({})
  /** What was heard last was just read back, so "לא, ..." is about it. */
  const echoed = useRef(false)
  /** How long each part of the last spoken turn took, in milliseconds. Only a preview sends it, as numbers. */
  const pace = useRef({ wait: 0, words: 0, reply: 0, voice: 0 })
  /** Prices that were read ahead, so a sign-up begins at once. */
  const priceList = useRef(new Map<string, Promise<Prices | null>>())
  /** Someone spoke in this visit, so the end is said aloud too. */
  const spoke = useRef(false)
  const toldVoice = useRef(false)
  /** The microphone was held while the app was in the background, and may have gone silent there. */
  const fromAway = useRef(false)
  /** The phone is showing its own question about the microphone. */
  const [asking, setAsking] = useState(false)
  /** The newest version of what a sound that ends later has to call. */
  const now = useRef<{ talk: (auto?: boolean) => void; heardText: (t: string, sure?: boolean) => void }>({ talk: () => {}, heardText: () => {} })
  const end = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)

  const step = stepOf(reg)
  const field = fieldOf(step)

  const add = useCallback((x: Omit<Item, 'id'>) => {
    const id = nextItem.current++
    setItems((l) => [...l, { ...x, id }])
  }, [])

  useEffect(() => {
    if (items.length <= 2) return
    // The last question goes to the top, so a long answer is read from its start.
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const mine = end.current?.parentElement?.querySelectorAll('.tb-msg.me')
    const at = mine?.[mine.length - 1] ?? end.current
    at?.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' })
  }, [items, busy, step?.id])

  /** Keeps the talk for a reload, and goes into every question, so each answer sees all of it. */
  function log(...t: Turn[]) {
    talkLog.current.push(...t)
    if (who === 'adult') saveTalk(talkLog.current)
  }

  /** An adult opened the bot: go on with the talk that was cut, or with what is remembered from last time. */
  function greet() {
    const turns = readTalk()
    if (turns.filter((t) => t.who === 'user').length) {
      talkLog.current = turns
      setItems([{ id: 0, from: 'bot', text: HELLO }, { id: 1, from: 'bot', show: 'home' },
        ...turns.slice(1).slice(-8).map((t): Item => ({ id: nextItem.current++, from: t.who === 'user' ? 'me' : 'bot', text: t.text })),
        { id: nextItem.current++, from: 'bot', text: 'אני כאן, ממשיכים מאותו מקום.' }])
      return
    }
    const m = remembers ? readMemory() : null
    if (!m || m === 'no') return
    myName.current = m.name
    subjects.current = m.subjects
    before.current = m.subjects.map((s) => s.title)
    const w = welcomeBack(m, ['class', ...activities.map((a) => a.id)])
    goOn.current = w.go
    talkLog.current = [{ who: 'bot', text: w.text }]
    setItems([{ id: 0, from: 'bot', text: w.text, choices: w.go ? ['כן, להמשיך', 'משהו אחר'] : undefined }, { id: 1, from: 'bot', show: 'home' }])
  }

  /** Notes what the talk is about. Kept for next time only after a yes. */
  function about(s: Subject) {
    if (who !== 'adult') return
    subjects.current = withSubject(subjects.current, s)
    const m = remembers ? readMemory() : null
    if (m && m !== 'no') saveMemory({ name: myName.current, subjects: subjects.current })
  }
  function aboutWords(q: string) {
    const words = q.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 3)
    const best = activities.map((a) => ({ a, n: a.title.split(/\s+/).filter((t) => t.length > 3 && words.some((w) => w === t || w.slice(1) === t)).length })).sort((x, y) => y.n - x.n)[0]
    if (best?.n) { about({ kind: 'activity', id: best.a.id, title: best.a.title }); return }
    const c = findCards(q)[0]
    if (c && c.score >= 2) about({ kind: 'trick', id: c.card.id, title: c.card.title })
  }

  /** Asked once, in writing, when there is something worth remembering. */
  function offerToRemember() {
    if (!remembers || who !== 'adult' || askedToRemember.current || regNow.current || !subjects.current.length || readMemory() !== null) return
    askedToRemember.current = true
    add({ from: 'bot', text: ASK_TO_REMEMBER, choices: ['כן, תזכור אותי', 'לא, תודה'] })
  }

  /** A button under something the bot said. */
  function pick(c: string) {
    if (busy) return
    if (c === 'כן, תזכור אותי') {
      saveMemory({ name: myName.current, subjects: subjects.current })
      add({ from: 'me', text: c }); add({ from: 'bot', text: 'מעולה, אזכור. כדי למחוק: בתפריט למעלה, "לשכוח אותי".' }); return
    }
    if (c === 'לא, תודה') { saveMemory('no'); add({ from: 'me', text: c }); add({ from: 'bot', text: 'אין בעיה, לא שמרתי כלום.' }); return }
    void take(c)
  }

  function forgetMe() {
    forget(); setMenu(false)
    subjects.current = []; before.current = []; goOn.current = null; myName.current = ''; askedToRemember.current = true
    talkLog.current = [{ who: 'bot', text: HELLO }]
    setItems([{ id: 0, from: 'bot', text: HELLO }, { id: 1, from: 'bot', show: 'home' }, { id: nextItem.current++, from: 'bot', text: 'מחקתי. אני לא זוכר מהשיחות הקודמות כלום.' }])
  }

  useEffect(() => {
    let saved: Who | null = null
    try { const v = localStorage.getItem(WHO_KEY); saved = v === 'adult' || v === 'kid' ? v : null } catch { /* asked each time */ }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- known only on the device
    setWho(saved)
    if (saved === 'adult') greet()
    setMicOk(canRecord())
    setIos(onIphone())
    setInstalled(window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true)
    window.speechSynthesis?.getVoices() // starts loading the list
    // On a preview the saved icon must carry the preview's pass (app.webmanifest/route.ts).
    const pass = new URLSearchParams(location.search).get('app')
    if (preview && pass && /^[A-Za-z0-9]{10,64}$/.test(pass)) history.replaceState(null, '', `/bot?_vercel_share=${pass}&app=${pass}`)
    const onInstall = (e: Event) => { e.preventDefault(); install.current = e as InstallEvent }
    window.addEventListener('beforeinstallprompt', onInstall)
    const onHide = () => {
      if (!document.hidden) { fromAway.current = micBack(); return }
      turn.current++; rec.current?.cancel(); rec.current = null; hush(); micAway(onIphone()); byVoice.current = false; drawLive(false); setMode('idle')
    }
    document.addEventListener('visibilitychange', onHide)
    return () => {
      window.removeEventListener('beforeinstallprompt', onInstall)
      document.removeEventListener('visibilitychange', onHide)
      rec.current?.cancel(); hush(); closeMic()
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- greets once, when the page opens
  }, [preview])

  /** Says it on the track: aloud when there is a voice, otherwise the rider jumps for about as long. */
  function perform(text: string, loud: boolean) {
    const mine = ++turn.current
    rec.current?.cancel(); rec.current = null
    setMode('speak')
    const listens = () => byVoice.current && canSay(current().step)
    const rest = () => {
      if (turn.current !== mine) return
      if (rec.current) { rec.current.ready?.(); setMode('listen'); return }
      setMode('idle')
      if (listens()) now.current.talk(true)
    }
    if (loud && sound && text) {
      lastSaid.current = text
      const asked = clock()
      if (speak(text, rest, () => { pace.current.voice = clock() - asked })) {
        // The microphone hears people over the bot's own voice, so it can be interrupted.
        if (listens() && micIsOpen()) void listen(mine, true)
        return
      }
      if (!voiceNote.current) {
        voiceNote.current = true
        add({ from: 'bot', text: 'בטלפון הזה אין קול בעברית, אז אני עונה בכתב.' })
      }
    }
    setTimeout(rest, listens() ? 400 : Math.min(6000, 1500 + text.length * 25))
  }

  /**
   * An answer that is still being written: each full sentence is said as soon as
   * it is here. The microphone hears people over all of it, as in `perform`.
   */
  function sayAsItComes() {
    const mine = ++turn.current
    rec.current?.cancel(); rec.current = null
    const queue: string[] = []
    let saying = false, all = false, silent = false
    let over: () => void = () => {}
    const finished = new Promise<void>((r) => { over = r })
    const listens = () => byVoice.current && canSay(current().step)
    const next = () => {
      if (turn.current !== mine) { over(); return }
      if (saying) return
      if (queue.length && !silent) {
        const text = queue.splice(0).join(' '), asked = clock()
        saying = true
        setMode('speak')
        lastSaid.current = `${lastSaid.current} ${text}`.trim()
        if (speak(text, () => { saying = false; next() }, () => { pace.current.voice ||= clock() - asked })) {
          if (listens() && micIsOpen() && !rec.current && !opening.current) void listen(mine, true)
          return
        }
        saying = false; silent = true
      }
      if (!all) return
      over()
    }
    lastSaid.current = ''; pace.current.voice = 0
    return {
      say(text: string) { if (text) queue.push(text); next() },
      /** Everything was handed over. Resolves when it was said, or cut short. */
      end() { all = true; next(); return finished },
      /** Nobody spoke over it and nothing else began. */
      still: () => turn.current === mine,
      /** After the last word: the turn is the person's. */
      rest() {
        if (turn.current !== mine) return
        if (silent) { perform(lastSaid.current, true); return }
        if (rec.current) { rec.current.ready?.(); setMode('listen'); return }
        setMode('idle')
        if (listens()) now.current.talk(true)
      },
    }
  }

  /** Ends the spoken conversation and lets go of the microphone. With a text it is only a pause: going on asks for no new permission. */
  function hangUp(text?: string) {
    turn.current++
    rec.current?.cancel(); rec.current = null
    hush(); setLive(false); setMode('idle')
    if (text) restMic(); else closeMic()
    if (text) add({ from: 'bot', text })
  }

  function choose(w: Who) {
    try { localStorage.setItem(WHO_KEY, w) } catch { /* asked again next time */ }
    setWho(w)
    if (w === 'adult') greet()
    else { dropTalk(); talkLog.current = [{ who: 'bot', text: HELLO }]; before.current = []; goOn.current = null; setItems([{ id: 0, from: 'bot', text: HELLO }, { id: 1, from: 'bot', show: 'home' }]) }
    unlockSpeech()
    perform('', false)
  }

  function open(go: Go) {
    hush()
    if (go === 'register') {
      add({ from: 'me', text: 'הרשמה לפעילות' })
      if (who === 'kid') { add({ from: 'bot', text: KID_REGISTER }); perform('', false); return }
      add({ from: 'bot', text: 'לאן נרשמים? בוחרים, ואני שואל כאן שאלה אחרי שאלה.' })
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
    const asked = clock()
    /** The answer as it is written, when it is said aloud. */
    let voice: ReturnType<typeof sayAsItComes> | null = null
    let given = '', bubble = -1
    const part = (t: string) => {
      if (!voice) { voice = sayAsItComes(); pace.current.reply = clock() - asked; bubble = nextItem.current; setBusy(false) }
      given = `${given} ${t}`.trim()
      const id = bubble, text = given
      if (nextItem.current === id) add({ from: 'bot', text }); else setItems((l) => l.map((x) => (x.id === id ? { ...x, text } : x)))
      voice.say(t)
    }
    try {
      const stream = aloud && who === 'adult' && sound
      const r = await post('/api/bot/ask', { question: full, adult: who === 'adult', history: talkLog.current.slice(-60), offer: offer.current, spoken: aloud, before: before.current, doing: regNow.current ? regNow.current.form?.activity.id ?? 'class' : undefined, ...(stream ? { parts: true } : {}) })
      const d = r.headers.get('content-type')?.includes('ndjson') ? await readParts(r, part) : await r.json()
      if (typeof d?.text === 'string') a = d
      else if (given) a = { text: given, by: 'smart' }
    } catch { if (given) a = { text: given, by: 'smart' } }
    if (!given) pace.current.reply = clock() - asked
    // People talked near the phone: nothing is said, and the talk goes on.
    if (a.quiet && !given) {
      setItems((l) => l.filter((x, i) => !(i === l.length - 1 && x.from === 'me')))
      setBusy(false); setMode('idle')
      if (!regNow.current) { if (++noise.current < 4) now.current.talk(true); else hangUp('יש קצת רעש מסביב. אני כאן, לחצו על המיקרופון כשתרצו להמשיך.') }
      return
    }
    noise.current = 0
    // Nothing to answer with twice in a row: choices, not the same sentence.
    lost.current = a.by === 'unsure' && !a.go ? lost.current + 1 : 0
    const easy = lost.current >= 2 && !regNow.current
    if (easy) { a = { text: LOST_TWICE, by: 'unsure' }; lost.current = 0 }
    if (a.by !== 'fence') aboutWords(q)
    // In the middle of a registration its own question comes next, so the answer does not end with another one.
    if (regNow.current && a.go === 'register') a = { ...a, text: a.text.replace(/ על מה לספר[^?]*\?$/, '') }
    offer.current = a.offer
    if (voice) {
      const v: ReturnType<typeof sayAsItComes> = voice
      const flat = (s: string) => s.replace(/\s+/g, ' ').trim()
      const id = bubble, tail = flat(a.text).startsWith(flat(given)) ? flat(a.text).slice(flat(given).length).trim() : ''
      const text = tail ? a.text : given
      setItems((l) => l.map((x) => (x.id === id ? { ...x, text } : x)))
      log({ who: 'user', text: q }, { who: 'bot', text })
      v.say(tail)
      const said = v.end()
      const act = activities.find((x) => x.id === a.start)
      if (act) void pricesOf(act)
      await said
      if (!v.still()) return
      if (a.start && who === 'adult' && !regNow.current) {
        if (a.start === 'class') { startClass(readHints(q), ''); return }
        if (act) { await startActivity(act, readHints(q)); return }
      }
      v.rest()
      return
    }
    // The smart brain understood which activity was meant.
    const begin = a.start && who === 'adult' && !regNow.current ? a.start : null
    if (begin) {
      log({ who: 'user', text: q }, { who: 'bot', text: a.text })
      setBusy(false)
      if (a.text) add({ from: 'bot', text: a.text })
      const act = activities.find((x) => x.id === begin)
      if (begin === 'class') { startClass(readHints(q), ''); return }
      if (act) { await startActivity(act, readHints(q)); return }
    }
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
      if (a.go === 'register' && who === 'kid') say = asksActivities(q) ? `${a.text.replace(/ על מה לספר[^?]*\?$/, '')} להרשמה צריך הורה: הוא ילחץ למטה על "אני ההורה".` : KID_REGISTER
      add({ from: 'bot', text: say })
    }
    if (a.go === 'register' && who !== 'kid') { add({ from: 'bot', show: 'activities' }); choosing.current = true }
    if (a.go === 'tricks') add({ from: 'bot', show: 'tricks', group: 'basics' })
    if (easy) add({ from: 'bot', show: 'home' })
    log({ who: 'user', text: q }, { who: 'bot', text: say })
    if (a.go === 'game') add({ from: 'bot', show: 'game' })
    if (a.go === 'results' && !a.results) add({ from: 'bot', show: 'results-link' })
    setBusy(false)
    perform(say, aloud)
    if (talkLog.current.filter((t) => t.who === 'user').length >= 3) offerToRemember()
  }

  // ── registration for a weekly class ───────────────────────────────────────
  /** Asks the next question, aloud too when the conversation is spoken. */
  function put(st: Step | FormStep, text: string) {
    setPicked([]); setStuck(false); guess.current = null; doubts.current = 0; partOfPhone.current = ''; partOfMail.current = {}
    add({ from: 'bot', text, link: st.link })
    perform(sayStep(st, text), byVoice.current)
  }

  const tellVoice = () => {
    if (!byVoice.current || toldVoice.current) return
    toldVoice.current = true
    add({ from: 'bot', text: 'נעבור סעיף סעיף. מה שתגידו בקול עובר תמלול ולא נשמר אצלנו. פרטים רפואיים כותבים, לא אומרים.' })
  }

  /** The public prices of an activity. Without them the price is shown on the payment page. */
  function pricesOf(activity: Activity): Promise<Prices | null> {
    const slug = formFor(activity.link)?.slug
    if (!slug) return Promise.resolve(null)
    const had = priceList.current.get(slug)
    if (had) return had
    const got = fetch(`/api/bot/prices?slug=${slug}`, { signal: AbortSignal.timeout(6000) }).then((r) => r.json())
      .then((d) => (d?.prices && Object.keys(d.prices).length ? (d.prices as Prices) : null)).catch(() => null)
    priceList.current.set(slug, got)
    void got.then((p) => { if (!p) priceList.current.delete(slug) })
    return got
  }

  /** An activity with a form of its own: asked here when the bot knows the form, otherwise its page opens. */
  async function startActivity(activity: Activity, hints: Hints = {}, shown = '') {
    if (shown) add({ from: 'me', text: shown })
    choosing.current = false
    about({ kind: 'activity', id: activity.id, title: activity.title })
    log({ who: 'user', text: `רוצה להירשם ל: ${activity.title}` }, { who: 'bot', text: 'פתחתי את ההרשמה.' })
    const f = formFor(activity.link)
    if (!f) {
      const text = `${activity.title}, ${activity.when}. ההרשמה בעמוד הפעילות:`
      add({ from: 'bot', text, link: { href: activity.link, label: activity.cta } })
      perform(`לפעילות הזאת נרשמים בעמוד שלה. לחצו על הכפתור.`, byVoice.current)
      return
    }
    setBusy(true); setMode('think')
    const prices = await pricesOf(activity)
    setBusy(false)
    const { answers: got, filled } = startForm(f, hints)
    const next: Reg = { answers: {}, order: [], id: newId(), hints, form: { f, activity, got, order: filled, prices } }
    setReg(next)
    setSaveFailed(false)
    tellVoice()
    const st = stepOf(next)
    const only = amountOf(f, {}, prices)
    if (st) put(st, `בשמחה! ${activity.title}, ${activity.when}${only !== null && f.slug ? `, ₪${only}` : ''}.\n${st.prompt}`)
  }

  function startClass(hints: Hints = {}, shown = 'חוג שבועי') {
    const { answers, filled } = applyHints({}, hints)
    const n = nextStep(answers)
    if (shown) add({ from: 'me', text: shown })
    if (n.kind === 'external') { add({ from: 'bot', text: n.text, link: n.link }); return }
    if (n.kind !== 'ask') return
    setReg({ answers, order: filled, id: newId(), hints })
    about({ kind: 'activity', id: 'class', title: 'חוג שבועי' })
    log({ who: 'user', text: 'רוצה להירשם לחוג שבועי' }, { who: 'bot', text: 'פתחתי את ההרשמה.' })
    setSaveFailed(false)
    tellVoice()
    put(n.step, promptOf(n.step, answers, hints))
  }

  /** Someone asked in words to be registered. Read here on the phone, not sent to the AI. */
  function signUp(want: SignUp, words: string) {
    add({ from: 'me', text: words })
    if (want.kind === 'class') { const h = { ...pending.current, ...want.hints }; pending.current = {}; startClass(h, ''); return }
    const one = want.kind === 'activity' && want.ids.length === 1 ? activities.find((a) => a.id === want.ids[0]) : undefined
    if (one) { const h = { ...pending.current, ...readHints(words) }; pending.current = {}; void startActivity(one, h); return }
    const text = want.kind === 'activity' ? 'יש כמה כאלה. למה התכוונתם?'
      : want.kind === 'missing' ? 'לא מצאתי פעילות כזאת אצלנו. אלה הפעילויות שפתוחות עכשיו, לאיזו מהן?'
      : 'בשמחה! לאיזו פעילות נרשמים?'
    add({ from: 'bot', text })
    add({ from: 'bot', show: 'activities', only: want.kind === 'activity' ? want.ids : undefined })
    log({ who: 'user', text: 'רוצה להירשם' }, { who: 'bot', text })
    offer.current = undefined
    choosing.current = true
    pending.current = want.kind === 'open' ? want.hints : {}
    perform(text, byVoice.current)
  }

  /** Registered. What is left is to pay: a sheet opens, and the link stays in the chat. */
  function toPay(p: Pay) {
    const label = p.amount !== null ? `לתשלום ₪${p.amount} באשראי` : 'לתשלום באשראי'
    add({ from: 'bot', text: p.href
      ? `נרשמתם ל${/^[A-Za-z]/.test(p.title) ? '-' : ''}${p.title}! נשאר רק לשלם, והמקום נשמר אחרי התשלום.${p.mail ? ' אם החלון ייסגר, הקישור יגיע גם במייל.' : ''}`
      : `נרשמתם ל${/^[A-Za-z]/.test(p.title) ? '-' : ''}${p.title}! זו גרסת ניסיון, אז כלום לא נשמר, לא נשלח מייל ואין תשלום.`, link: p.href ? { href: p.href, label } : undefined })
    hangUp()
    setPay(p)
    perform('נרשמתם! נשאר רק לשלם, לחצו על הכפתור.', sound && spoke.current)
  }

  async function saveForm(x: NonNullable<Reg['form']>) {
    const amount = amountOf(x.f, x.got, x.prices)
    myName.current = firstName(x.got.parent ?? x.got.rider ?? '') || myName.current
    const ended = () => { about({ kind: 'activity', id: x.activity.id, title: x.activity.title, done: true }); log({ who: 'bot', text: `נרשמו ל: ${x.activity.title}.` }); offerToRemember() }
    if (preview) { setReg(null); toPay({ title: x.activity.title, amount, href: null, mail: false }); ended(); return }
    setBusy(true); setMode('think'); setSaveFailed(false)
    try {
      const r = await post(x.f.api, { ...x.f.body(x.got, x.activity), via: 'bot' })
      const d = await r.json().catch(() => null)
      if (!r.ok) throw new Error(d?.error || 'משהו השתבש. נסו שוב.')
      setReg(null); setBusy(false)
      if (d?.payUrl && /^https:\/\//.test(d.payUrl)) { toPay({ title: x.activity.title, amount: typeof d.price === 'number' ? d.price : amount, href: d.payUrl, mail: d.reminder === true }); ended(); return }
      const text = d?.included ? 'נרשמתם! הטיול כלול במנוי, אין מה לשלם.' : 'נרשמתם! ניצור איתכם קשר להמשך.'
      add({ from: 'bot', text }); perform(text, byVoice.current); ended()
    } catch (e) {
      setSaveFailed(true); setBusy(false); setMode('idle')
      add({ from: 'bot', text: e instanceof Error && !(e instanceof TypeError) && !(e instanceof SyntaxError) ? `${e.message}\nאפשר לתקן עם "חזרה שלב", או לנסות שוב.` : 'אין חיבור. בדקו את האינטרנט ונסו שוב.' })
    }
  }

  async function save(a: Answers, id: string) {
    myName.current = firstName(a.full_name ?? '') || myName.current
    const ended = () => { about({ kind: 'activity', id: 'class', title: 'חוג שבועי', done: true }); log({ who: 'bot', text: 'נרשמו לחוג שבועי.' }); offerToRemember() }
    setBusy(true); setMode('think'); setSaveFailed(false)
    try {
      const r = await post('/api/register-bot', { id, answers: a, utm_source: 'app' })
      const d = await r.json()
      if (!r.ok || !d.ok) throw new Error(d.error || 'משהו השתבש. נסו שוב.')
      setReg(null); setBusy(false)
      if (d.test ? d.payExpected : d.payCode) { toPay({ title: d.label, amount: d.amount, href: d.payCode ? payPath(d.payCode) : null, mail: d.reminder === true }); ended(); return }
      const text = d.test ? 'סיימנו. זו גרסת ניסיון, אז כלום לא נשמר ולא נשלח.' : 'נרשמתם! לא חויבתם עכשיו. ניצור איתכם קשר להמשך.'
      add({ from: 'bot', text }); perform(text, byVoice.current); ended()
    } catch (e) {
      setSaveFailed(true); setBusy(false); setMode('idle')
      add({ from: 'bot', text: e instanceof Error && !(e instanceof TypeError) && !(e instanceof SyntaxError) ? e.message : 'אין חיבור. בדקו את האינטרנט ונסו שוב.' })
    }
  }

  /**
   * A spoken answer that fits none of the choices. People talking near the phone
   * are let pass; a word that sounds like a choice is offered; the second time
   * the choices are read out. Returns what to say, or null when it was handled.
   */
  function notOneOf(st: Step | FormStep, raw: string): string | null {
    const labels = (st.options ?? []).map((o) => o.label)
    if (spokenAnswer.current && labels.length) {
      const i = closest(labels, raw)
      if (i !== null) { guess.current = { step: st.id, label: labels[i] }; return `התכוונתם ל${/^[א-ת]/.test(labels[i]) ? '' : '-'}${labels[i]}?` }
    }
    if (labels.length && labels.length <= 5) return misses.current > 1 ? `אפשר להגיד: ${orList(labels)}. או ללחוץ כאן למטה.` : `לא קלטתי. ${orList(labels)}?`
    return null
  }

  /** A name nobody has, or an age that was heard badly, is read back before it is written. */
  function doubt(st: Step | FormStep, kind: 'name' | 'age', value: string): boolean {
    if (!spokenAnswer.current || confirmed.current === value) return false
    const [first, ...rest] = value.split(' ')
    if (heardWell.current && (kind === 'age' || knownName(value))) return false
    guess.current = { step: st.id, label: value, said: true }
    const near = kind === 'name' && !knownName(value) ? nearNames(first).map((n) => [n, ...rest].join(' ')) : []
    const text = `שמעתי ${kind === 'age' ? `גיל ${value}` : value}. נכון?${++doubts.current > 1 ? ' אם לא, הכי בטוח לכתוב כאן למטה.' : ''}`
    add({ from: 'bot', text, choices: ['כן', ...near] })
    perform(text, byVoice.current)
    return true
  }

  function answer(raw: string, shown = raw) {
    const { reg, step } = current()
    if (!reg || !step) return
    if (reg.form && 'field' in step) { answerForm(reg, reg.form, step, raw, shown); return }
    // "לא, 12" right after "רשמתי: גיל 11".
    const otherAge = echoed.current && reg.answers.child_age ? /^(?:(?:לא נכון|לא|טעות|בעצם|סליחה)[,. ]+(?:אמרתי |הוא |היא )?(?:בן |בת |גיל )?|(?:אמרתי |הוא |היא )?(?:בן |בת |גיל )|(?=\d\d))(\d{1,2})[.!]?$/.exec(numbers(raw))?.[1] : undefined
    if (otherAge && otherAge === reg.answers.child_age) { add({ from: 'me', text: shown }); setDraft(''); put(step, `כן, גיל ${otherAge}. ${promptOf(step, reg.answers, reg.hints)}`); return }
    const more = step.id === 'notes' ? {} : otherAge ? { child_age: otherAge } : readHints(raw)
    // "אני אמא" in the middle of an adult's registration: it is the child who is registered.
    const swap = more.type === 'kids' && reg.answers.type === 'adults'
    const hints: Hints = { ...reg.hints, ...more, ...(swap ? { child_age: more.child_age } : {}) }
    add({ from: 'me', text: shown })
    setDraft('')
    const p = otherAge ? { ok: false as const, error: '' } : parseAnswer(step, tidy(step, raw))
    if (p.ok && !swap && (step.id === 'child_name' || step.id === 'full_name' || step.id === 'child_age') && doubt(step, step.id === 'child_age' ? 'age' : 'name', p.value)) return
    const fix = !p.ok && !swap ? changed(reg.answers, more, step.id === 'confirm' ? raw : renamed(raw, reg.order[reg.order.length - 1] === 'full_name')) : null
    if (p.ok && step.id === 'confirm' && unfixed.current) { again(promptOf(step, reg.answers, hints)); return }
    if (!p.ok && !swap && !fix) {
      misses.current++; setStuck(true)
      if (step.id === 'confirm') unfixed.current = true
      const offer = step.id === 'confirm' ? null : notOneOf(step, raw)
      const text = byVoice.current && misses.current > 2 && !step.options ? TYPE_IT : step.id === 'child_age' && !/\d/.test(raw) ? NO_AGE : offer ? offer : step.id === 'confirm' ? 'מה לתקן? אפשר להגיד למשל "בעצם בן 10" או "בעצם ביריה", או ללחוץ "חזרה שלב".' : byVoice.current ? p.error.replace(/^כתבו/, 'אמרו או כתבו') : p.error
      add({ from: 'bot', text })
      perform(text, byVoice.current)
      return
    }
    misses.current = 0; unfixed.current = false
    const base: Answers = swap ? {} : fix ? fix.answers : { ...reg.answers, ...(p.ok ? { [step.id]: p.value } : {}) }
    const { answers: a, filled } = applyHints(base, hints)
    const n = nextStep(a)
    if (n.kind === 'external') { add({ from: 'bot', text: n.text, link: n.link }); setReg(null); return }
    setReg({ ...reg, answers: a, hints, order: swap ? filled : fix ? [...reg.order.filter((k) => k in base), ...filled] : [...reg.order, step.id, ...filled] })
    const name = spokenAnswer.current && p.ok && (step.id === 'child_name' || step.id === 'full_name') ? p.value : ''
    const phone = spokenAnswer.current && p.ok && step.id === 'phone' ? p.value : ''
    setNamed(name ? 'name' : phone ? 'phone' : '')
    const age = spokenAnswer.current && p.ok && step.id === 'child_age' ? p.value : ''
    echoed.current = !!age
    if (n.kind === 'ask') put(n.step, (swap ? 'הבנתי, רושמים ילד/ה. ' : fix ? `${fix.what} ` : name ? `רשמתי: ${name}. ` : age ? `רשמתי: גיל ${age}. ` : phone ? `רשמתי: ${showPhone(phone)}. ` : '') + promptOf(n.step, a, hints))
    else void save(a, reg.id)
  }

  /** Right after a name was read back, "לא, בני להט" is the name said again. */
  function renamed(raw: string, own: boolean) {
    const m = named === 'name' ? /^(?:לא נכון|לא|טעות|בעצם)[,. ]+(?:אמרתי |זה |קוראים לי |קוראים לו |קוראים לה )?(.+)$/.exec(raw.trim()) : null
    return m ? `השם${own ? ' שלי' : ''} ${m[1].replace(/^ה?שם( שלי| שלו| שלה)?( הוא)? /, '')}` : ''
  }

  /** Something was wrong and could not be corrected: a "yes" right after it is not yet a yes to the details. */
  function again(details: string) {
    unfixed.current = false
    const text = `רגע לפני שממשיכים, זה מה שכתוב עכשיו.\n${details}`
    add({ from: 'bot', text }); perform('זה מה שכתוב עכשיו. לרשום ככה? אפשר להגיד כן, או ללחוץ חזרה שלב.', byVoice.current)
  }

  function answerForm(reg: Reg, x: NonNullable<Reg['form']>, st: FormStep, raw: string, shown: string) {
    add({ from: 'me', text: shown })
    setDraft('')
    const redone = echoed.current ? saidAgain(x.f, x.got, x.order[x.order.length - 1], raw) : null
    const r = redone ? { ok: false as const, error: '' } : readField(st.field, raw)
    if (r.ok && !redone && (st.field.kind === 'name' || st.field.kind === 'age') && doubt(st, st.field.kind, r.value)) return
    const fixed = redone ?? (r.ok ? null : fixField(x.f, x.got, renamed(raw, x.order[x.order.length - 1] === 'parent') || raw))
    if (r.ok && st.field.kind === 'confirm' && unfixed.current) { again(st.prompt); return }
    if (!r.ok && !fixed) {
      misses.current++; setStuck(true)
      if (st.field.kind === 'confirm') unfixed.current = true
      const offer = st.field.kind === 'confirm' ? null : notOneOf(st, raw)
      const text = byVoice.current && misses.current > 2 && !st.options ? TYPE_IT  : st.field.kind === 'age' ? NO_AGE : offer ? offer : st.field.kind === 'confirm' ? 'מה לתקן? אפשר להגיד למשל "בעצם בן 10", או ללחוץ "חזרה שלב".' : byVoice.current ? r.error.replace(/^כתבו/, 'אמרו או כתבו') : r.error
      add({ from: 'bot', text }); perform(text, byVoice.current)
      return
    }
    misses.current = 0; unfixed.current = false
    const got = fixed ?? { ...x.got, [st.field.key]: r.ok ? r.value : '' }
    const form = { ...x, got, order: fixed ? x.order.filter((k) => k in got) : [...x.order, st.field.key] }
    const next: Reg = { ...reg, form }
    setReg(next)
    const after = stepOf(next)
    const name = spokenAnswer.current && r.ok && st.field.kind === 'name' ? r.value : ''
    const phone = spokenAnswer.current && r.ok && st.field.kind === 'phone' ? showPhone(r.value) : ''
    setNamed(name ? 'name' : phone ? 'phone' : '')
    const heardAs = name || phone || (spokenAnswer.current && r.ok && r.value ? (st.field.key === 'group' ? r.value : st.field.kind === 'age' ? `גיל ${r.value}` : '') : '')
    echoed.current = !!heardAs || (!!fixed && echoed.current)
    const changes = fixed ? Object.keys(fixed).filter((k) => fixed[k] !== x.got[k]).map((k) => fixed[k]) : []
    if (after) put(after, (fixed ? ((named || redone) && changes.length === 1 ? `תיקנתי: ${redone && changes[0] === got.age ? 'גיל ' : ''}${changes[0]}. ` : redone && !changes.length ? `כן, גיל ${got.age}. ` : 'תיקנתי. ') : heardAs ? `רשמתי: ${heardAs}. ` : '') + after.prompt)
    else void saveForm(form)
  }

  function stop() {
    turn.current++; rec.current?.cancel(); rec.current = null; hush(); setMode('idle')
    setReg(null); setSaveFailed(false)
    const text = 'עצרנו את ההרשמה. כלום לא נשמר. אני כאן אם תרצו משהו אחר.'
    add({ from: 'bot', text }); perform(text, byVoice.current)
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
    if (reg?.form && !busy) {
      const x = reg.form
      const last = x.order[x.order.length - 1]
      if (!last) return
      const got = { ...x.got }
      delete got[last]
      const next: Reg = { ...reg, form: { ...x, got, order: x.order.slice(0, -1) } }
      setReg(next); setSaveFailed(false); misses.current = 0
      const st = stepOf(next)
      if (st) put(st, st.prompt)
      return
    }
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
    const g = guess.current
    guess.current = null
    if (g && reg && step?.id === g.step && isYes(v.replace(/[.,!]/g, '').trim())) { confirmed.current = g.label; answer(g.label, shown); return }
    // "לא, אמיר": said again, or only "no".
    const redo = g?.said && reg && step?.id === g.step ? /^(?:לא נכון|ממש לא|לא|טעות)(?:[,. ]+(?:אמרתי |זה |קוראים ל[והי] )?(.*))?$/.exec(v.trim()) : null
    if (redo) {
      const rest = (redo[1] ?? '').trim()
      if (rest.length > 1) { answer(rest, shown); return }
      add({ from: 'me', text: shown }); setDraft('')
      const text = 'סליחה. אפשר להגיד שוב לאט, או לכתוב כאן למטה.'
      add({ from: 'bot', text }); perform(text, byVoice.current); return
    }
    if (g && step && isNo(v.replace(/[.,!]/g, '').trim())) { add({ from: 'me', text: shown }); setDraft(''); put(step, step.options ? `אז מה מתאים: ${orList(step.options.map((o) => o.label))}?` : step.prompt); return }
    const last = goOn.current
    goOn.current = null
    if (last && !reg && (v === 'כן, להמשיך' || isYes(v.replace(/[.,!]/g, '').trim()))) {
      add({ from: 'me', text: shown }); setDraft('')
      const a = activities.find((x) => x.id === last.id)
      if (last.kind === 'trick') { const c = CARDS.find((x) => x.id === last.id); if (c) { add({ from: 'bot', card: c.id }); log({ who: 'user', text: c.title }, { who: 'bot', text: c.short }); perform(c.short, byVoice.current); return } }
      else if (last.id === 'class') { startClass({}, ''); return }
      else if (a) { await startActivity(a); return }
    }
    if (last && !reg && (v === 'משהו אחר' || isNo(v.replace(/[.,!]/g, '').trim()))) { add({ from: 'me', text: shown }); setDraft(''); const text = 'בשמחה. מה בא לכם היום?'; add({ from: 'bot', text }); log({ who: 'bot', text }); perform(text, byVoice.current); return }
    if (wantsForget(v)) { forgetMe(); return }
    // Only a question leaves the phone during a registration. An answer, even an unclear one, stays here.
    if (reg && step && (!(isQuestion(step, v) || (step.id !== 'notes' && (TELL_ME.test(v) || asksActivities(v)))) || ('field' in step && plainly(step.field, v)))) {
      if (step.id !== 'notes' && wantsOut(v)) { add({ from: 'me', text: shown }); setDraft(''); stop(); return }
      answer(v, shown)
      return
    }
    setDraft('')
    const want = !reg && who === 'adult' ? wanted(v) : null
    if (want) { signUp(want, shown); return }
    add({ from: 'me', text: shown })
    const known = reg?.form ? aboutActivity(reg.form.f, reg.form.activity, reg.form.got, reg.form.prices, v) : null
    if (known && step) { put(step, `${known}\nנחזור להרשמה. ${step.prompt}`); return }
    await ask(v, byVoice.current, reg?.answers.branch && !/חוג/.test(v) ? `${v.replace(/[?؟]\s*$/, '')} חוג ${reg.answers.branch}?` : v)
    if (reg && step) put(step, `נחזור להרשמה. ${step.id === 'confirm' ? 'הפרטים שלמעלה נכונים?' : reg.form ? step.prompt : promptOf(step, reg.answers, reg.hints)}`)
  }

  /** A digit of the phone number by hand: the bot stops listening, and the number waits for "אישור". */
  function tap(v: string) {
    if (rec.current || mode === 'speak') { turn.current++; rec.current?.cancel(); rec.current = null; hush(); setMode('idle') }
    partOfPhone.current = ''
    setDraft(v)
  }

  async function submit(e: React.SyntheticEvent) {
    e.preventDefault()
    const typed = draft.trim()
    if ((!typed && !picked.length) || busy) return
    const v = field?.kind === 'many' && picked.length ? [...picked, ...(typed ? [typed] : [])].join('|') : typed
    turn.current++; rec.current?.cancel(); rec.current = null; hush()
    if (field?.kind === 'many') { answer(v, v.split('|').map((x) => field.options?.find((o) => o.value === x)?.label ?? x).join(', ')); return }
    await take(v)
  }

  // ── voice ─────────────────────────────────────────────────────────────────
  /** The button: starts a conversation, cuts the bot short, says "I finished", or ends the conversation. */
  function mic() {
    const r = rec.current
    if (!r) { void talk(); return }
    if (mode === 'speak') { turn.current++; hush(); r.ready?.(); setMode('listen'); return }
    // Only a pause: the next press goes on without a new permission. "סיום השיחה" lets go of the microphone.
    if (r.heard && !r.heard()) { hangUp('עצרתי. לחצו על המיקרופון כשתרצו להמשיך.'); return }
    r.stop()
  }

  /** Opens the microphone: from a tap, or by itself when the bot has finished its answer. */
  async function talk(auto = false) {
    if (rec.current || busy || opening.current) return
    const mine = ++turn.current
    hush(); setMenu(false)
    if (!auto) { unlockSpeech(); misses.current = 0; spoke.current = true; setLive(true); wake() }
    setMode('listen')
    await listen(mine, false, auto)
  }

  /** When a talk begins: the server wakes and the prices are read while the person is still speaking. */
  function wake() {
    if (awake.current && clock() - awake.current < 4 * 60_000) return
    awake.current = clock()
    for (const u of ['/api/bot/voice', '/api/bot/ask']) void fetch(u).catch(() => null)
    for (const x of activities) void pricesOf(x)
  }

  /** One turn of listening. `over`: the bot is still speaking, and a voice louder than its own cuts it short. */
  async function listen(mine: number, over: boolean, auto = true) {
    opening.current = true
    if (!micIsOpen()) setAsking(true)
    try {
      const r = await record((l) => { level.current = l }, (sound, silence = 0) => {
        if (sound === 'cancelled') return
        rec.current = null
        pace.current.wait = Math.round(silence * 1000)
        const held = fromAway.current
        fromAway.current = false
        if (sound instanceof ArrayBuffer) { void heard(sound); return }
        if (sound === 'blocked' && held && turn.current === mine) { void listen(mine, false, auto); return }
        hangUp(sound === 'blocked' ? 'המיקרופון פתוח אבל לא מגיע ממנו קול. אם אתם בשיחת טלפון, סיימו אותה ולחצו שוב.' : 'אני כאן. לחצו על המיקרופון כשתרצו להמשיך.')
      }, { wait: 30, free: !current().step, pause: pauseAfter(current().step), over: over ? () => { turn.current++; hush(); setMode('listen') } : undefined })
      // Something else happened while the phone was asking for permission.
      if (turn.current !== mine) r.cancel()
      else rec.current = r
    } catch (e) {
      if (over) return
      hangUp(auto ? 'המיקרופון נסגר. לחצו עליו כדי להמשיך לדבר.' : (e as Error).name === 'NotAllowedError' ? 'אין לי הרשאה למיקרופון. אשרו אותה כשהטלפון שואל, או בהגדרות הדפדפן, ולחצו שוב.' : 'לא הצלחתי לפתוח את המיקרופון. אם אתם בשיחת טלפון, סיימו אותה ונסו שוב.')
    } finally { opening.current = false; setAsking(false) }
  }

  /** Something in it answers the question, or corrects an answer. */
  const fits = (st: Step | FormStep, text: string) => ('field' in st ? readField(st.field, text).ok && !['name', 'text'].includes(st.field.kind) : parseAnswer(st, tidy(st, text)).ok && !['child_name', 'full_name', 'city'].includes(st.id)) || Object.keys(readHints(text)).length > 0

  /** A mail address said aloud: shown, read back, and written only after a yes. false: this was something else. */
  function heardMail(step: Step | FormStep, raw: string): boolean {
    const v = raw.trim()
    if (guess.current && /^(כן|נכון|בדיוק|מעולה|מושלם|מאשר|מאשרת|יופי)([ ,.!]|$)/.test(v)) { spokenAnswer.current = true; void take('כן', raw); spokenAnswer.current = false; return true }
    if (wantsOut(raw) || (isQuestion(step, raw) && !/@|שטרודל|כרוכית/.test(raw))) return false
    const no = !!guess.current && /^(לא נכון|ממש לא|לא|טעות)[\s,.!]*$/.test(v)
    const m = no ? { have: partOfMail.current, say: MAIL_AGAIN } : mailHeard(raw, partOfMail.current)
    if (!m) return false
    if ('mail' in m) {
      misses.current = 0
      guess.current = { step: step.id, label: m.mail, said: true }
      // Only what comes before the @ is usually wrong, so that alone can be said again.
      partOfMail.current = { host: m.mail.split('@')[1] }
      setDraft(m.mail)
      add({ from: 'bot', text: `כתבתי ככה:\n${m.mail}\nנכון? אפשר גם לתקן כאן למטה.`, choices: ['כן'] })
      perform(`${mailAloud(m.mail)}. נכון? זה כתוב על המסך.`, true)
      return true
    }
    guess.current = null
    partOfMail.current = m.have
    setDraft(m.have.user ? `${m.have.user}@` : '')
    const say = !no && ++misses.current > 2 ? TYPE_IT : m.say
    add({ from: 'bot', text: say }); perform(say, true)
    return true
  }

  function heardText(raw: string, sure = true) {
    heardWell.current = sure
    const { step } = current()
    // The microphone caught the bot itself: not an answer.
    // An address repeats words of the question ("ג'ימייל נקודה קום"), so there only the bot's own sentence counts.
    if (sameWords(raw, lastSaid.current) && (step?.id !== 'email' || /המסך|למשל|אמרו|כתובת|לכתוב|למטה/.test(raw))) { now.current.talk(true); return }
    // Words of the club and of riding that came out wrong are completed. A name or a number is left as it was heard.
    const pickOne = !step || !!step.options
    const text = said(pickOne ? complete(raw) : raw, step)
    if (step?.id === 'email' && heardMail(step, raw)) return
    // Far more words than an answer to this question has, and nothing in them fits it: people near the phone.
    if (step && step.id !== 'notes' && raw.split(/\s+/).length > AROUND_US && !wantsOut(raw) && !isQuestion(step, raw) && !TELL_ME.test(raw) && !asksActivities(raw) && !fits(step, text)) {
      if (++noise.current < 4) now.current.talk(true)
      else { noise.current = 0; hangUp('יש קצת רעש מסביב. אני זוכר איפה עצרנו. לחצו על המיקרופון כשתרצו להמשיך.') }
      return
    }
    if (!text || nobodySpoke(raw, step)) {
      if (++misses.current >= 3) hangUp('לא שמעתי טוב. אפשר לכתוב, או ללחוץ שוב על המיקרופון.')
      else now.current.talk(true)
      return
    }
    if (step?.id === 'phone' && !wantsOut(raw) && !isQuestion(step, raw)) {
      const p = phoneHeard(raw, partOfPhone.current, misses.current)
      if (!('number' in p)) {
        // Shown as digits in the line below, where they can be corrected by hand. What was misheard is not shown.
        misses.current = p.have.length > partOfPhone.current.length ? 0 : misses.current + 1
        setStuck(true)
        partOfPhone.current = p.have
        setDraft(p.have)
        add({ from: 'bot', text: p.say }); perform(p.say, true)
        return
      }
      spokenAnswer.current = true
      void take(p.number, showPhone(p.number))
      spokenAnswer.current = false
      return
    }
    spokenAnswer.current = true
    void take(text, step?.id === 'phone' || step?.id === 'child_age' ? text : raw)
    spokenAnswer.current = false
  }

  async function heard(wav: ArrayBuffer) {
    setBusy(true); setMode('think')
    let error = 'אין חיבור. בדקו את האינטרנט ונסו שוב.'
    const sent = clock()
    try {
      const r = await fetch('/api/bot/voice', { method: 'POST', headers: { 'Content-Type': 'audio/wav', 'x-bot-adult': '1', 'x-bot-hint': current().step?.id ?? 'talk', ...(preview ? { 'x-bot-sound': `opens=${micOpens()},ms=${Math.round((wav.byteLength - 44) / 32)},wait=${pace.current.wait},words=${pace.current.words},reply=${pace.current.reply},voice=${pace.current.voice},floor=${Math.round(lastLevels().floor * 1e5)},top=${Math.round(lastLevels().top * 1e5)}` } : {}) }, body: wav })
      const d = await r.json()
      pace.current = { ...pace.current, words: clock() - sent, reply: 0, voice: 0 }
      if (r.ok && d.text) { setBusy(false); setMode('idle'); now.current.heardText(d.text, d.sure !== false); return }
      error = r.status === 422 || r.status === 400 ? SILENT : d.error ?? error
      if (r.status === 429) error = 'דיברנו הרבה, והשמיעה שלי צריכה לנוח כמה דקות. אפשר להמשיך בכתב, אני זוכר הכול.'
    } catch { /* the text above */ }
    setBusy(false)
    if (error === SILENT) setStuck(true)
    if (error === SILENT && ++misses.current < 3) { setMode('idle'); now.current.talk(true); return }
    hangUp(error === SILENT ? 'לא שמעתי טוב. אפשר לכתוב, או ללחוץ שוב על המיקרופון.' : error)
  }

  // Where the site has a key for it, the bot speaks in Nimrod's voice.
  useEffect(() => { fetch('/api/bot/say').then((r) => r.json()).then((d) => { setStudio(d?.on === true); setNimrod(d?.on === true) }).catch(() => null) }, [])

  useLayoutEffect(() => { now.current = { talk: (auto) => { setTimeout(() => void talk(auto), 0) }, heardText } })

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
        <p className="tb-state" role="status">{asking ? 'מחכה לאישור…' : mode === 'listen' ? 'מקשיב…' : mode === 'think' ? 'חושב…' : ''}</p>
        {preview && <p className="tb-preview">גרסת ניסיון: הרשמות לא נשמרות. הקול: {nimrod ? 'נמרוד' : 'של הטלפון'}</p>}
        {menu && (
          <div className="tb-menu">
            {!installed && <button type="button" onClick={addToHome}>שמירה על מסך הבית</button>}
            {who && <button type="button" onClick={() => { setMenu(false); setReg(null); setWho(null) }}>{who === 'kid' ? 'אני ההורה' : 'החלפת משתמש'}</button>}
            {remembers && who === 'adult' && <button type="button" onClick={forgetMe}>לשכוח אותי</button>}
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
            <p>אני בוט, לא בן אדם, ואני יכול לטעות. שאלות חופשיות והקלטות של מבוגרים, גם בהרשמה בקול, עוברות לשירות בינה מלאכותית או לזיהוי הדיבור של הטלפון. התשובות מוקראות בקול של הטלפון או בשירות הקראה. אצלנו הן לא נשמרות.</p>
          </div>
        ) : who && items.map((m) => <Bubble key={m.id} item={m} activities={activities} kid={who === 'kid'} onGo={(g) => { pending.current = {}; open(g) }} onActivity={(x) => { const h = pending.current; pending.current = {}; void startActivity(x, h, x.title) }} onClass={() => { const h = pending.current; pending.current = {}; startClass(h) }} onCard={(c) => { add({ from: 'me', text: c.title }); add({ from: 'bot', card: c.id }); about({ kind: 'trick', id: c.id, title: c.title }); log({ who: 'user', text: c.title }, { who: 'bot', text: c.short }); perform(c.short, false) }} onPick={pick} />)}
        {busy && <div className="tb-dots" aria-label="רגע"><i /><i /><i /></div>}
        <div ref={end} />
      </section>

      {who && (
        <section className="tb-foot" onClickCapture={() => setMenu(false)}>
          {saveFailed && reg && <button type="button" className="tb-main" disabled={busy} onClick={() => (reg.form ? saveForm(reg.form) : save(reg.answers, reg.id))}>לנסות שוב</button>}
          {step?.id === 'phone' && (stuck || live) && (
            <div className="tb-pad" role="group" aria-label="לוח ספרות" dir="ltr">
              {[...'123456789', '<', '0', '>'].map((k) => k === '<'
                ? <button key={k} type="button" disabled={busy || !draft} onClick={() => tap(draft.slice(0, -1))} aria-label="מחיקת ספרה">מחיקה</button>
                : k === '>' ? <button key={k} type="button" className="ok" disabled={busy || !/^0\d{8,9}$/.test(draft.replace(/\D/g, ''))} onClick={(e) => submit(e)}>אישור</button>
                : <button key={k} type="button" disabled={busy} onClick={() => tap((draft.replace(/\D/g, '') + k).slice(0, 10))}>{k}</button>)}
            </div>
          )}
          {step?.id === 'child_age' && (stuck || live) && (
            <div className="tb-chips tb-options" role="group" aria-label="גיל">
              {AGES.map((n) => <button key={n} type="button" disabled={busy} onClick={() => answer(n, n)}>{n}</button>)}
            </div>
          )}
          {step?.options && (
            <div className="tb-chips tb-options">
              {field?.kind === 'many' ? <>
                {step.options.map((o) => { const on = picked.includes(o.value); return <button key={o.value} type="button" aria-pressed={on} disabled={busy} onClick={() => setPicked(on ? picked.filter((x) => x !== o.value) : [...picked, o.value])}>{o.label}{o.hint && <small>{o.hint}</small>}</button> })}
                {field.skip && !picked.length && !draft.trim() && <button type="button" disabled={busy} onClick={() => answer('', field.skip)}>{field.skip}</button>}
              </> : step.options.map((o) => { const label = !field && step.id === 'notes' ? 'אין' : o.label; return <button key={o.value} type="button" disabled={busy} onClick={() => answer(o.value, label)}>{label}{o.hint && <small>{o.hint}</small>}</button> })}
            </div>
          )}
          {field?.kind === 'many' && (picked.length > 0 || draft.trim()) && <button type="button" className="tb-main" disabled={busy} onClick={(e) => submit(e)}>סיימתי</button>}
          {live && <div className="tb-live"><span>{asking ? 'כשהטלפון שואל על המיקרופון, לחצו ״אישור״. אחרי זה מדברים חופשי.' : 'השיחה פתוחה. דברו חופשי, אני מקשיב אחרי כל תשובה.'}</span><button type="button" onClick={() => hangUp()}>סיום השיחה</button></div>}
          {reg ? (
            <div className="tb-links">
              {named && <button type="button" disabled={busy} onClick={() => { setNamed(''); back() }}>{named === 'phone' ? 'המספר לא נכון' : 'השם לא נכון'}</button>}
              {!named && (reg.form?.order ?? reg.order).length > 0 && <button type="button" disabled={busy} onClick={back}>חזרה שלב</button>}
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
              aria-label={step ? 'התשובה שלכם' : 'שאלה לבוט'} placeholder={asking ? 'מחכה לאישור למיקרופון…' : mode === 'listen' ? 'מקשיב…' : step && talkable ? 'דברו או כתבו' : step?.input ? 'כתבו כאן' : step ? 'או כתבו שאלה' : talkable ? 'כתבו או דברו איתי…' : 'כתבו לי…'}
              inputMode={step?.input === 'number' ? 'numeric' : step?.input === 'tel' ? 'tel' : step?.input === 'email' ? 'email' : 'text'}
              autoComplete={step?.id === 'full_name' ? 'name' : step?.id === 'phone' ? 'tel' : step?.id === 'email' ? 'email' : 'off'}
            />
            {draft.trim() || !talkable
              ? <button type="submit" className="tb-send" disabled={busy || !draft.trim()} aria-label="שליחה"><Send /></button>
              : <button type="button" className={`tb-send tb-mic${mode === 'listen' ? ' on' : ''}`} disabled={busy} onClick={mic} aria-label={mode === 'listen' ? 'סיימתי לדבר' : 'לדבר עם הבוט'}>{mode === 'listen' ? <Stop /> : <Mic />}</button>}
          </form>
        </section>
      )}
      {pay && <PaySheet pay={pay} onClose={() => setPay(null)} />}
    </main>
  )
}

const Svg = ({ d, fill }: { d: string; fill?: boolean }) => <svg viewBox="0 0 24 24" width={25} height={25} aria-hidden="true" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
const Mic = () => <Svg d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5 11.5a7 7 0 0 0 14 0M12 18.5V22" />
const Speaker = ({ on }: { on: boolean }) => <Svg d={on ? 'M4 9.5v5h3.5L12 18.5V5.5L7.5 9.5ZM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11' : 'M4 9.5v5h3.5L12 18.5V5.5L7.5 9.5ZM16 9.5l5 5M21 9.5l-5 5'} />
const Stop = () => <Svg fill d="M7 7h10v10H7z" />
const Send = () => <Svg d="M20 12H4m7-7-7 7 7 7" />

/** Opens by itself when a registration is done. Closing it leaves the same link in the chat. */
function PaySheet({ pay, onClose }: { pay: Pay; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const [tried, setTried] = useState(false)
  useEffect(() => {
    box.current?.focus()
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])
  const label = pay.amount !== null ? `לתשלום ₪${pay.amount}` : 'לתשלום'
  return (
    <div className="tb-pay" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby="tb-pay-title" tabIndex={-1}>
        <h2 id="tb-pay-title">נשאר רק לשלם</h2>
        <p>{pay.title}</p>
        {pay.amount !== null && <strong>₪{pay.amount}</strong>}
        {pay.href
          ? <a className="tb-main" href={pay.href} target="_blank" rel="noopener" onClick={onClose}>{label}</a>
          : <button type="button" className="tb-main" onClick={() => setTried(true)}>{label}</button>}
        {tried && <p role="status">גרסת ניסיון: באתר ייפתח כאן עמוד האשראי המאובטח.</p>}
        <small>האשראי מוקלד רק בעמוד המאובטח של iCredit. המקום נשמר אחרי התשלום.</small>
        <button type="button" className="tb-later" onClick={onClose}>אחר כך</button>
      </div>
    </div>
  )
}

function Bubble({ item, activities, kid, onGo, onClass, onActivity, onCard, onPick }: {
  item: Item; activities: Activity[]; kid: boolean; onGo: (g: Go) => void; onClass: () => void; onActivity: (a: Activity) => void; onCard: (c: Card) => void; onPick: (c: string) => void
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
        <li key={a.id}><div><strong>{a.title}</strong><span>{a.when}{a.note && ` · ${a.note}`}</span><em>{a.needs}</em></div>{formFor(a.link) && !kid ? <button type="button" onClick={() => onActivity(a)}>להרשמה</button> : <a href={a.link} target="_blank" rel="noopener">{a.cta}</a>}</li>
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
      {item.choices && <span className="tb-picks">{item.choices.map((c) => <button key={c} type="button" onClick={() => onPick(c)}>{c}</button>)}</span>}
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
