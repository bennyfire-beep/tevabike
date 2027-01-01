'use client'
import { useRef, useState } from 'react'

type Session = { type: string }
const session = () => (navigator as Navigator & { audioSession?: Session }).audioSession
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

const WAYS = ['בלי מיקרופון', 'מיקרופון פתוח, כמו שהבוט עובד היום', 'מיקרופון פתוח, דרך א', 'מיקרופון פתוח, דרך ב']

/** What the bot says most, by the kind of word that may sound wrong. Read live, as before and as now. */
const SAY: [string, string][] = [
  ['שמות באנגלית', 'יש עכשיו Open Session & Burger, וגם Sleep & Ride. רוצים להירשם?'],
  ['תאריך, שעה ומחיר', '12.2.2027, בשעות 10:00–13:30. המחיר ₪148.'],
  ['מקומות', 'יש חוגים במשגב ובביריה. ההרשמה למטה אשר היא באתר אחר.'],
  ['מילות רכיבה', 'אפשר ללמוד באני הופ, מנואל, דרופ, טייבל וטיילוויפ. ומה זה דרט?'],
  ['שאלות הרשמה', 'מי רוכב/ת? כתבו שם מלא. עברו רגע על הפרטים וסמנו מה שמתאים.'],
]

/** The same sentence four times. An iPhone may lower the sound of the page while the microphone is open; which way avoids it can only be heard on the phone. */
export default function SoundTest() {
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(0)
  const [note, setNote] = useState('')
  const ctx = useRef<AudioContext | null>(null)
  const clip = useRef<AudioBuffer | null>(null)
  const mic = useRef<{ stream: MediaStream; level: () => number } | null>(null)

  async function play() {
    const c = ctx.current!
    void c.resume()
    const s = c.createBufferSource()
    s.buffer = clip.current
    s.connect(c.destination)
    s.start()
    await wait(clip.current!.duration * 1000 + 250)
  }

  async function openMic() {
    if (mic.current) return
    const a = session()
    if (a) a.type = 'play-and-record'
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
    const an = ctx.current!.createAnalyser()
    ctx.current!.createMediaStreamSource(stream).connect(an)
    const x = new Float32Array(an.fftSize)
    mic.current = { stream, level: () => { an.getFloatTimeDomainData(x); return Math.max(...x.map(Math.abs)) } }
  }

  /** After the sound: does the microphone still give anything? */
  async function micWorks() {
    let top = 0
    for (let i = 0; i < 15; i++) { await wait(80); top = Math.max(top, mic.current!.level()) }
    return mic.current!.stream.getAudioTracks().every((t) => t.readyState === 'live' && !t.muted) && top > 0
  }

  async function run(way: number) {
    setBusy(true); setNote('')
    try {
      if (!ctx.current) {
        ctx.current = new (window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
        void ctx.current.resume()
      }
      clip.current ??= await ctx.current.decodeAudioData(await (await fetch('/api/bot/check?clip=1')).arrayBuffer())
      let ok = true
      if (way > 0) await openMic()
      const a = session(), tracks = mic.current?.stream.getAudioTracks() ?? []
      if (way === 2 && a) { a.type = 'playback'; await wait(250) }
      if (way === 3) { tracks.forEach((t) => { t.enabled = false }); await wait(250) }
      await play()
      if (way === 2 && a) { a.type = 'play-and-record'; await wait(250) }
      if (way === 3) tracks.forEach((t) => { t.enabled = true })
      if (way > 0) ok = await micWorks()
      void fetch(`/api/bot/check?sound=${way}${ok ? 1 : 0}${a ? 1 : 0}`).catch(() => null)
      setDone((d) => Math.max(d, way + 1))
      if (way === 3) setNote('זהו. כתבו לי בשיחה איזה מספר, 2 עד 4, נשמע הכי קרוב ל-1.')
    } catch (e) {
      setNote((e as Error).name === 'NotAllowedError' ? 'אין אישור למיקרופון. אשרו אותו ולחצו שוב.' : 'זה לא עבד. סיימו שיחות פתוחות ולחצו שוב.')
    }
    setBusy(false)
  }

  /** Nimrod live, through the site's own key: a new sentence, not the saved clip. */
  async function nimrodNow(text: string, before: boolean) {
    setBusy(true); setNote('')
    try {
      ctx.current ??= new (window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
      void ctx.current.resume()
      const r = await fetch('/api/bot/say', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, before }) })
      if (!r.ok) setNote(r.status === 404 ? 'נמרוד עוד לא מחובר: אין מפתח.' : `נמרוד לא ענה (${r.status}).`)
      else {
        const sound = await ctx.current.decodeAudioData(await r.arrayBuffer())
        const src = ctx.current.createBufferSource()
        src.buffer = sound; src.connect(ctx.current.destination); src.start()
        await wait(sound.duration * 1000 + 250)
      }
    } catch { setNote('זה לא עבד. סיימו שיחות פתוחות ולחצו שוב.') }
    setBusy(false)
  }

  return (
    <main className="tb-sound" dir="rtl">
      <h1>איך נמרוד אומר את זה</h1>
      <p>לחצו על ״לפני״ ואז על ״אחרי״, וכתבו לי איפה ״אחרי״ עוד לא נשמע טוב.</p>
      {SAY.map(([name, text], i) => (
        <div key={name} className="tb-say">
          <p>{i + 1}. {name}</p>
          <button type="button" disabled={busy} onClick={() => nimrodNow(text, true)}>לפני</button>
          <button type="button" disabled={busy} onClick={() => nimrodNow(text, false)}>אחרי</button>
        </div>
      ))}
      <p role="status">{busy ? 'מקשיבים…' : note}</p>
      <h2>אם הקול צורם</h2>
      <p>אותו משפט של נמרוד, ארבע פעמים. לחצו לפי הסדר והקשיבו איזה מספר, 2 עד 4, נשמע הכי קרוב ל-1.</p>
      {WAYS.map((w, i) => <button key={w} type="button" disabled={busy || i > done} onClick={() => run(i)}>{i + 1}. {w}</button>)}
      <a href="/bot">חזרה לבוט</a>
    </main>
  )
}
