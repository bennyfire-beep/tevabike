// Speaking with the bot. One way for every phone: raw sound from the
// microphone, turned here into a small WAV. (The browsers' own recorder and
// speech recognition behave differently in an app saved on an iPhone.)
// The recording stays in memory until it is sent, and is then dropped.

const RATE = 16_000
const MAX_SECONDS = 15
const QUIET_SECONDS = 1.5

export type Recording = { stop: () => void; cancel: () => void }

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

/** Starts recording. Call from a tap. `done` gets null when nothing was heard or it was cancelled. */
export async function record(onLevel: (l: number) => void, done: (sound: ArrayBuffer | null) => void): Promise<Recording> {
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
  const src = ctx.createMediaStreamSource(stream)
  const node = ctx.createScriptProcessor(2048, 1, 1)
  const chunks: Float32Array[] = []
  let seconds = 0, quiet = 0, heard = false, over = false, noise = 0.01

  const end = (keep: boolean) => {
    if (over) return
    over = true
    node.onaudioprocess = null
    src.disconnect(); node.disconnect()
    stream.getTracks().forEach((t) => t.stop())
    const rate = ctx.sampleRate
    void ctx.close()
    onLevel(0)
    done(keep && heard ? wav(chunks, rate) : null)
    chunks.length = 0
  }
  node.onaudioprocess = (e) => {
    const x = e.inputBuffer.getChannelData(0)
    let s = 0
    for (let i = 0; i < x.length; i++) s += x[i] * x[i]
    const rms = Math.sqrt(s / x.length)
    const len = x.length / ctx.sampleRate
    chunks.push(new Float32Array(x))
    seconds += len
    if (seconds < 0.3) noise = Math.min(0.02, Math.max(noise, rms))
    const talking = rms > Math.max(0.012, noise * 1.8)
    if (talking) { heard = true; quiet = 0 } else quiet += len
    onLevel(Math.min(1, Math.sqrt(rms) * 2.3 * (talking ? 1 : 0.4)))
    if (seconds >= MAX_SECONDS || (heard && quiet > QUIET_SECONDS) || (!heard && seconds > 6)) end(true)
  }
  src.connect(node)
  node.connect(ctx.destination) // iPhone runs the node only when it is connected
  return { stop: () => end(true), cancel: () => end(false) }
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
  const clean = text.replace(/https?:\/\/\S+/g, '').replace(/[\p{Extended_Pictographic}\u200d\ufe0f]/gu, '').slice(0, 420)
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
