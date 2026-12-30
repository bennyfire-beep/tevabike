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
  const total = chunks.reduce((n, x) => n + x.length, 0)
  const all = new Float32Array(total)
  let o = 0
  for (const x of chunks) { all.set(x, o); o += x.length }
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
    d.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s / (b - a))) * 32767, true)
  }
  return buf
}

// ── one microphone for the whole conversation ───────────────────────────────
// The phone asks for permission when the microphone is opened, so it is opened
// once and stays open while people talk. Between recordings the sound is
// thrown away here, on the phone. It is closed when the talk ends, when the app
// goes to the background and after a few idle minutes.
type Sink = (x: Float32Array, seconds: number, rate: number) => void
type Mic = { stream: MediaStream; ctx: AudioContext; node: ScriptProcessorNode; src: MediaStreamAudioSourceNode; sink: Sink | null; idle: ReturnType<typeof setTimeout> | null }
const IDLE_MS = 3 * 60_000
let mic: Mic | null = null
let opening: Promise<Mic> | null = null

export const micIsOpen = () => !!mic && mic.stream.getAudioTracks().some((t) => t.readyState === 'live')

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
  if (mic && micIsOpen()) { void mic.ctx.resume(); return mic }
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
}

/** Starts recording. The first time from a tap. */
export async function record(onLevel: (l: number) => void, done: (sound: ArrayBuffer | Nothing) => void, o: Options = {}): Promise<Recording> {
  const m = await openMic()
  if (m.idle) { clearTimeout(m.idle); m.idle = null }
  const wait = o.wait ?? 6
  let chunks: Float32Array[] = []
  let seconds = 0, waited = 0, quiet = 0, loud = 0, heard = false, finished = false, noise = 0.01, rate = m.ctx.sampleRate
  let over = !!o.over, overFor = 0, echo = 0, louder = 0

  const end = (keep: boolean, tapped = false) => {
    if (finished) return
    finished = true
    clearTimeout(watch)
    if (m.sink === sink) m.sink = null
    if (mic === m) m.idle = setTimeout(closeMic, IDLE_MS)
    onLevel(0)
    const nothing = !waited || loud < 0.0005
    if (nothing && keep) closeMic()
    // Someone who tapped "done" did speak, however softly.
    done(!keep ? 'cancelled' : nothing ? 'blocked' : heard || (tapped && seconds > 0.6 && loud > 0.01) ? wav(chunks, rate) : 'quiet')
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
      trim(len)
      // What the microphone hears of the bot itself, learned from the start of its sentence and followed slowly.
      const own = Math.max(0.02, echo * 2.4)
      if (overFor > 0.7 && rms > own) louder += len
      else { louder = Math.max(0, louder - len); echo = Math.max(rms, echo * 0.995) }
      if (louder > 0.32) { over = false; heard = true; seconds = 0.45; quiet = 0; noise = Math.min(0.02, noise); o.over?.() }
      return
    }
    if (waited < 0.3) noise = Math.min(0.02, Math.max(noise, rms))
    const talking = rms > Math.max(0.012, noise * 1.8)
    if (talking) { heard = true; quiet = 0 } else quiet += len
    if (heard) seconds += len
    else trim(len)
    onLevel(Math.min(1, Math.sqrt(rms) * 2.3 * (talking ? 1 : 0.4)))
    if (seconds >= MAX_SECONDS || (heard && quiet > QUIET_SECONDS) || (!heard && waited > wait)) end(true)
  }
  // During a phone call the microphone opens and gives nothing at all.
  const watch = setTimeout(() => { if (!waited) end(true) }, 2500)
  m.sink = sink
  return {
    stop: () => end(true, true), cancel: () => end(false),
    ready: () => { if (over) { over = false; waited = 0; loud = Math.max(loud, 0.001); chunks = [] } },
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
}

export function hush() { try { window.speechSynthesis.cancel() } catch { /* none */ } }

/** Reads Hebrew aloud with the phone's own free voice. false: this phone has none. */
export function speak(text: string, onEnd: () => void): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false
  const voice = hebrew()
  if (!voice) return false
  const clean = text.replace(/https?:\/\/\S+/g, '').replace(/₪\s?([\d,]+)|([\d,]+)\s?₪/g, (_, x, y) => `${x ?? y} שקל`).replace(/(\d{1,2}:\d{2})\s?[–-]\s?(\d{1,2}:\d{2})/g, '$1 עד $2').replace(/[\p{Extended_Pictographic}\u200d\ufe0f]/gu, '').slice(0, 420)
  const u = new SpeechSynthesisUtterance(clean)
  u.voice = voice; u.lang = voice.lang; u.rate = 1.03
  let over = false
  const end = () => { if (!over) { over = true; clearTimeout(t); onEnd() } }
  // Some phones never report the end.
  const t = setTimeout(end, 4000 + clean.length * 110)
  u.onend = end; u.onerror = end
  hush()
  window.speechSynthesis.speak(u)
  return true
}

// ── the phone's own speech recognition, only when our service is full ───────
type Native = { lang: string; maxAlternatives: number; start: () => void; stop: () => void; abort: () => void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null }
const nativeKind = () => (typeof window === 'undefined' ? undefined : (window as unknown as { webkitSpeechRecognition?: new () => Native }).webkitSpeechRecognition)
export const hasNative = () => !!nativeKind()

/** `done` gets '' when nothing was understood. */
export function listenNative(done: (text: string) => void): Recording {
  const r = new (nativeKind()!)()
  let text = '', over = false
  const end = () => { if (!over) { over = true; clearTimeout(t); done(text.trim()) } }
  const t = setTimeout(() => { r.abort(); end() }, 17_000)
  r.lang = 'he-IL'; r.maxAlternatives = 1
  r.onresult = (e) => { text = Array.from(e.results, (x) => x[0].transcript).join(' ') }
  r.onend = end; r.onerror = end
  r.start()
  return { stop: () => r.stop(), cancel: () => { over = true; clearTimeout(t); r.abort() } }
}
