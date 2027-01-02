// Speaking with the bot. One way for every phone: raw sound from the
// microphone, turned here into a small WAV. (The browsers' own recorder and
// speech recognition behave differently in an app saved on an iPhone.)
// The recording stays in memory until it is sent, and is then dropped.

const RATE = 16_000
const MAX_SECONDS = 15
const QUIET_SECONDS = 1.3

export type Recording = {
  stop: () => void; cancel: () => void
  /** The bot finished its sentence: from now on every voice counts. */
  ready?: () => void
  /** Has anyone begun to speak? */
  heard?: () => boolean
}
/** Why there is no recording: nobody spoke, or the phone gave no sound (a phone call holds the microphone). */
export type Nothing = 'quiet' | 'blocked' | 'cancelled'

export const canRecord = () =>
  typeof window !== 'undefined' && !!navigator.mediaDevices?.getUserMedia &&
  !!(window.AudioContext ?? (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext)

function wav(chunks: Float32Array[], rate: number): ArrayBuffer {
  // A short answer ("חמש עשרה") is understood better with a little silence around it.
  const pad = Math.round(rate * 0.4)
  const total = chunks.reduce((n, x) => n + x.length, 0) + pad * 2
  const all = new Float32Array(total)
  let o = pad, peak = 0
  for (const x of chunks) { all.set(x, o); o += x.length }
  // An iPhone that also plays sound records quietly: brought up to a normal level.
  for (let i = 0; i < total; i++) peak = Math.max(peak, Math.abs(all[i]))
  const gain = peak > 0.004 ? Math.min(12, 0.85 / peak) : 1
  const k = rate / RATE
  const n = Math.floor(total / k)
  const buf = new ArrayBuffer(44 + n * 2)
  const d = new DataView(buf)
  const text = (at: number, s: string) => { for (let i = 0; i < s.length; i++) d.setUint8(at + i, s.charCodeAt(i)) }
  text(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); text(8, 'WAVEfmt '); d.setUint32(16, 16, true)
  d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, RATE, true); d.setUint32(28, RATE * 2, true)
  d.setUint16(32, 2, true); d.setUint16(34, 16, true); text(36, 'data'); d.setUint32(40, n * 2, true)
  for (let i = 0; i < n; i++) {
    // the average of the samples that fall together, a simple low-pass
    const a = Math.floor(i * k), b = Math.max(a + 1, Math.floor((i + 1) * k))
    let s = 0
    for (let j = a; j < b; j++) s += all[j] ?? 0
    d.setInt16(44 + i * 2, Math.max(-1, Math.min(1, (s / (b - a)) * gain)) * 32767, true)
  }
  return buf
}

// ── one microphone for the whole conversation ───────────────────────────────
// The phone asks for permission when the microphone is opened, so it is opened
// once and stays open while people talk. Between recordings the sound is
// thrown away here, on the phone. It is closed when the talk ends and after ten
// idle minutes. An iPhone asks again for every opening, and an app on its home
// screen can't be allowed for good (WebKit bug 327237), so there it is only
// switched off while the app is in the background: iOS gives a hidden page no sound.
type Sink = (x: Float32Array, seconds: number, rate: number) => void
type Mic = { stream: MediaStream; ctx: AudioContext; node: ScriptProcessorNode; src: MediaStreamAudioSourceNode; sink: Sink | null; idle: ReturnType<typeof setTimeout> | null }
const IDLE_MS = 10 * 60_000
let mic: Mic | null = null
let opens = 0
/** How many times the microphone was opened in this visit: each one may make the phone ask. */
export const micOpens = () => opens
/** How quiet the place was and how loud the voice, in the last recording. */
let last = { floor: 0, top: 0 }
export const lastLevels = () => last
let opening: Promise<Mic> | null = null

export const micIsOpen = () => !!mic && mic.stream.getAudioTracks().some((t) => t.readyState === 'live')

/** The talk paused by itself: nothing is heard, but going on needs no new permission. It closes after a few idle minutes. */
export function restMic() {
  if (!mic) return
  mic.stream.getAudioTracks().forEach((t) => { t.enabled = false })
  mic.idle ??= setTimeout(closeMic, IDLE_MS)
}

let hiddenAt = 0
/** The app went to the background. `keep`: switched off there, to go on without a new permission. */
export function micAway(keep: boolean) { hiddenAt = Date.now(); if (keep) restMic(); else closeMic() }
/** The app is in front again. Timers sleep in the background, so the idle time is checked here. true: the microphone is still held. */
export function micBack(): boolean {
  if (mic && Date.now() - hiddenAt > IDLE_MS) closeMic()
  return micIsOpen()
}

export function closeMic() {
  const m = mic
  mic = null
  if (!m) return
  if (m.idle) clearTimeout(m.idle)
  m.sink = null
  m.node.onaudioprocess = null
  m.src.disconnect(); m.node.disconnect()
  m.stream.getTracks().forEach((t) => t.stop())
  void m.ctx.close()
}

async function openMic(): Promise<Mic> {
  if (mic && micIsOpen()) { mic.stream.getAudioTracks().forEach((t) => { t.enabled = true }); void mic.ctx.resume(); return mic }
  if (opening) return opening
  closeMic()
  opening = (async () => {
    // Lets an iPhone play the bot's voice from the speaker while the microphone is open.
    try { const n = navigator as Navigator & { audioSession?: { type: string } }; if (n.audioSession) n.audioSession.type = 'play-and-record' } catch { /* older phones */ }
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new Ctx()
    void ctx.resume()
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
    } catch (e) {
      void ctx.close()
      throw e
    }
    // An iPhone lets sound run without a new tap once the microphone is open.
    void ctx.resume()
    opens++
    const src = ctx.createMediaStreamSource(stream)
    const node = ctx.createScriptProcessor(2048, 1, 1)
    const m: Mic = { stream, ctx, node, src, sink: null, idle: null }
    node.onaudioprocess = (e) => {
      if (!m.sink) return
      const x = e.inputBuffer.getChannelData(0)
      m.sink(x, x.length / ctx.sampleRate, ctx.sampleRate)
    }
    src.connect(node)
    node.connect(ctx.destination) // iPhone runs the node only when it is connected
    mic = m
    return m
  })()
  try { return await opening } finally { opening = null }
}

type Options = {
  /** How long to wait for someone to begin to speak. */
  wait?: number
  /** The bot is speaking now: only a voice clearly louder than its own counts, and then this is called. */
  over?: () => void
  /** How many seconds of silence mean that the answer is over. */
  pause?: number
  /** Free talk: in the middle of a long sentence people stop to think, so the silence may be longer. */
  free?: boolean
}

/**
 * The bot has just finished its sentence. Where in the last seconds did a
 * person begin to answer? null: nobody did. An answer comes after a silence and
 * is louder than the bot's own echo, or comes after a silence longer than any
 * inside the bot's sentence.
 */
export function answerInside(levels: number[], len: number): number | null {
  const VOICE = 0.012
  let from = -1, gap = 0, best: { at: number; gap: number } | null = null
  for (let i = 0; i < levels.length; i++) {
    if (levels[i] <= VOICE) { gap += len; from = -1; continue }
    if (from < 0) { from = i; if (gap >= 0.2) best = { at: i, gap } }
    gap = 0
  }
  if (!best) return null
  const mean = (x: number[]) => { const v = x.filter((y) => y > VOICE); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0 }
  const own = mean(levels.slice(0, best.at)), said = levels.slice(best.at)
  if (said.filter((y) => y > VOICE).length * len < 0.12) return null
  if (best.gap < 0.6 && own > 0 && mean(said) < own * 1.5) return null
  return Math.max(0, best.at - Math.ceil(0.2 / len))
}

/** Starts recording. The first time from a tap. */
export async function record(onLevel: (l: number) => void, done: (sound: ArrayBuffer | Nothing, silence?: number) => void, o: Options = {}): Promise<Recording> {
  const m = await openMic()
  if (m.idle) { clearTimeout(m.idle); m.idle = null }
  const wait = o.wait ?? 6
  const pause = o.pause ?? QUIET_SECONDS
  let chunks: Float32Array[] = []
  /** The quiet of the place, followed down fast and up slowly, and the loudest voice. A phone that also plays sound records quietly, so nothing here is a fixed loudness. */
  let floor = 0, top = 0
  /** While the bot speaks: how loud each kept piece was. */
  const levels: number[] = []
  let seconds = 0, waited = 0, quiet = 0, loud = 0, heard = false, finished = false, rate = m.ctx.sampleRate
  /** How long someone really spoke. */
  let spoken = 0
  let over = !!o.over, overFor = 0, echo = 0, louder = 0

  const end = (keep: boolean, tapped = false) => {
    if (finished) return
    finished = true
    clearTimeout(watch)
    if (m.sink === sink) m.sink = null
    if (mic === m) m.idle = setTimeout(closeMic, IDLE_MS)
    onLevel(0)
    last = { floor, top }
    const nothing = !waited || loud < 0.0005
    if (nothing && keep) closeMic()
    // The silence at the end only makes the recording slower to send.
    if (keep && heard && quiet > 0.3 && chunks.length) { const len = chunks[0].length / rate; chunks = chunks.slice(0, chunks.length - Math.max(0, Math.floor((quiet - 0.3) / len))) }
    // Someone who tapped "done" did speak, however softly.
    done(!keep ? 'cancelled' : nothing ? 'blocked' : heard || (tapped && seconds > 0.6 && loud > 0.01) ? wav(chunks, rate) : 'quiet', quiet)
    chunks = []
  }
  /** Keeps only the last moment before the voice, so waiting is never sent anywhere. */
  const trim = (len: number) => { while (chunks.length > 1 && (chunks.length - 1) * len > 0.45) chunks.shift() }

  const sink: Sink = (x, len, r) => {
    rate = r
    let s = 0
    for (let i = 0; i < x.length; i++) s += x[i] * x[i]
    const rms = Math.sqrt(s / x.length)
    loud = Math.max(loud, rms)
    waited += len
    chunks.push(new Float32Array(x))
    if (over) {
      overFor += len
      levels.push(rms)
      while (chunks.length * len > 3) { chunks.shift(); levels.shift() }
      // What the microphone hears of the bot itself, learned from the start of its sentence and followed slowly.
      const own = Math.max(0.02, echo * 2.4)
      if (overFor > 0.7 && rms > own) louder += len
      else { louder = Math.max(0, louder - len); echo = Math.max(rms, echo * 0.995) }
      if (louder > 0.32) { over = false; heard = true; const keep = Math.ceil(1 / len); chunks = chunks.slice(-keep); seconds = chunks.length * len; quiet = 0; spoken = seconds; floor = Math.min(floor || 0.004, 0.004); top = rms; o.over?.() }
      return
    }
    floor = !floor ? rms : rms < floor ? floor * 0.4 + rms * 0.6 : Math.min(0.03, rms, floor * (1 + 0.6 * len))
    // Beginning to speak has to be clear. After that, soft words and the ends of words count too.
    const talking = heard ? rms > Math.max(0.0035, floor * 1.7, top * 0.05) : rms > Math.max(0.009, floor * 2.2)
    if (talking) top = Math.max(top, rms)
    if (talking) { heard = true; quiet = 0; spoken += len } else quiet += len
    if (heard) seconds += len
    else trim(len)
    onLevel(Math.min(1, Math.sqrt(rms) * 2.3 * (talking ? 1 : 0.4)))
    if (seconds >= MAX_SECONDS || (heard && quiet > (spoken < 0.25 ? Math.max(pause, 1.1) : o.free && spoken > 2 ? pause + 0.35 : pause)) || (!heard && waited > wait)) end(true)
  }
  // During a phone call the microphone opens and gives nothing at all.
  const watch = setTimeout(() => { if (!waited) end(true) }, 2500)
  m.sink = sink
  return {
    stop: () => end(true, true), cancel: () => end(false),
    ready: () => {
      if (!over) return
      over = false; waited = 0; loud = Math.max(loud, 0.001)
      // People answer before the phone reports that the bot has finished, so a
      // short answer may already be here: look for it after the last silence.
      const len = chunks.length ? chunks[0].length / rate : 0.05
      const early = answerInside(levels, len)
      if (early === null) { chunks = []; return }
      chunks = chunks.slice(early)
      heard = true; seconds = chunks.length * len
      let still = 0
      for (let i = levels.length - 1; i >= early && levels[i] <= 0.012; i--) still += len
      quiet = still
      spoken = Math.max(0, seconds - still)
    },
    heard: () => heard,
  }
}

// ── reading aloud ───────────────────────────────────────────────────────────
const hebrew = () => window.speechSynthesis?.getVoices().find((v) => /^(he|iw)\b/i.test(v.lang))

/** iPhone allows speech only after a first call from a tap. */
export function unlockSpeech() {
  try {
    const u = new SpeechSynthesisUtterance(' ')
    u.volume = 0
    window.speechSynthesis.speak(u)
  } catch { /* no speech on this device */ }
  if (!studio) return
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    player ??= new Ctx()
    void player.resume()
  } catch { /* the phone's own voice speaks */ }
}

// Nimrod's voice, where the site has a key for it. It is played as sound of the
// page, so the first call has to come from a tap, like the phone's own voice.
let studio = false
let player: AudioContext | null = null
let playing: { cancel: () => void } | null = null
export const setStudio = (on: boolean) => { studio = on }

export function hush() {
  playing?.cancel(); playing = null
  try { window.speechSynthesis.cancel() } catch { /* none */ }
}

function studioSpeak(text: string, onEnd: () => void, onStart?: () => void) {
  hush()
  let off = false
  const stop = new AbortController()
  let src: AudioBufferSourceNode | null = null
  let late: ReturnType<typeof setTimeout> | null = null
  const me = { cancel: () => { off = true; stop.abort(); if (late) clearTimeout(late); try { src?.stop() } catch { /* not started */ } } }
  playing = me
  const end = () => { if (off) return; off = true; if (late) clearTimeout(late); if (playing === me) playing = null; onEnd() }
  void (async () => {
    try {
      const r = await fetch('/api/bot/say', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }), signal: AbortSignal.any ? AbortSignal.any([stop.signal, AbortSignal.timeout(14_000)]) : stop.signal })
      if (!r.ok) { if (r.status === 404) studio = false; throw new Error('no voice') }
      const data = await r.arrayBuffer()
      const ctx = mic?.ctx ?? player
      if (!ctx) throw new Error('no player')
      const sound = await ctx.decodeAudioData(data)
      if (off) return
      void ctx.resume()
      src = ctx.createBufferSource()
      src.buffer = sound
      src.connect(ctx.destination)
      src.onended = end
      late = setTimeout(end, sound.duration * 1000 + 1500)
      onStart?.()
      src.start()
    } catch {
      if (off) return
      off = true
      if (playing === me) playing = null
      if (!phoneSpeak(text, onEnd, onStart)) setTimeout(onEnd, 1500)
    }
  })()
}

const DIGITS = ['אפס', 'אחת', 'שתיים', 'שלוש', 'ארבע', 'חמש', 'שש', 'שבע', 'שמונה', 'תשע']
/** A phone number is read digit by digit, never as millions. */
export const digitByDigit = (s: string) => s.replace(/0\d{1,2}(?:[- ]?\d{3,7})?(?![\d:]|[.,/]\d)/g, (n, at: number) => {
  if (/\d[.,:/]?$/.test(s.slice(0, at))) return n
  const d = n.replace(/\D/g, '')
  return [d.slice(0, 3), d.slice(3, 6), d.slice(6)].filter(Boolean).map((x) => [...x].map((c) => DIGITS[Number(c)]).join(' ')).join(', ')
})

/** Reads the bot's words aloud. false: there is no Hebrew voice here. */
export function speak(text: string, onEnd: () => void, onStart?: () => void): boolean {
  if (typeof window === 'undefined') return false
  if (studio && (mic || player)) { studioSpeak(text, onEnd, onStart); return true }
  return phoneSpeak(text, onEnd, onStart)
}

/** With the phone's own free voice. */
function phoneSpeak(text: string, onEnd: () => void, onStart?: () => void): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false
  const voice = hebrew()
  if (!voice) return false
  const clean = digitByDigit(text).replace(/https?:\/\/\S+/g, '').replace(/₪\s?([\d,]+)|([\d,]+)\s?₪/g, (_, x, y) => `${x ?? y} שקל`).replace(/(\d{1,2}:\d{2})\s?[–-]\s?(\d{1,2}:\d{2})/g, '$1 עד $2').replace(/[\p{Extended_Pictographic}\u200d\ufe0f]/gu, '').slice(0, 420)
  const u = new SpeechSynthesisUtterance(clean)
  u.voice = voice; u.lang = voice.lang; u.rate = 1
  let over = false
  const end = () => { if (!over) { over = true; clearTimeout(t); clearInterval(poll); onEnd() } }
  // Some phones report the end late, or never.
  const t = setTimeout(end, 3000 + clean.length * 100)
  let began = false
  const poll = setInterval(() => {
    if (window.speechSynthesis.speaking) { if (!began) onStart?.(); began = true }
    else if (began) end()
  }, 80)
  u.onend = end; u.onerror = end
  hush()
  window.speechSynthesis.speak(u)
  return true
}
