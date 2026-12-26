'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { type Rider, TRICKS, type TrickId, pickChallenge, pointsFor, trickById } from '@/lib/tricks/model'
import { submitClip } from '@/lib/tricks/store'
import { TrickIcon } from './Art'
import type { Go } from './TricksApp'

const MAX_SEC = 30
type Phase = 'pick' | 'ready' | 'camera' | 'rec' | 'review' | 'sent'

export default function Capture({ me, initial, go }: { me: Rider; initial?: TrickId; go: Go }) {
  const [phase, setPhase] = useState<Phase>(initial ? 'ready' : 'pick')
  const [id, setId] = useState<TrickId>(initial ?? 'trackstand')
  const [safe, setSafe] = useState([false, false, false])
  const [challenge, setChallenge] = useState('')
  const [sec, setSec] = useState(0)
  const [clip, setClip] = useState<{ blob: Blob; url: string; sec: number } | null>(null)
  const [amount, setAmount] = useState(0)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const video = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const rec = useRef<MediaRecorder | null>(null)
  const alive = useRef(true)
  const t = trickById(id)

  const closeCam = useCallback(() => { stream.current?.getTracks().forEach(x => x.stop()); stream.current = null }, [])
  useEffect(() => { alive.current = true; return () => { alive.current = false; if (rec.current?.state === 'recording') rec.current.stop(); closeCam() } }, [closeCam])
  useEffect(() => { const u = clip?.url; return () => { if (u) URL.revokeObjectURL(u) } }, [clip])
  useEffect(() => {
    if ((phase === 'camera' || phase === 'rec') && video.current && stream.current && video.current.srcObject !== stream.current) video.current.srcObject = stream.current
  }, [phase])
  useEffect(() => {
    if (phase !== 'rec') return
    const from = Date.now()
    const h = setInterval(() => {
      const n = Math.floor((Date.now() - from) / 1000); setSec(n)
      if (n >= MAX_SEC && rec.current?.state === 'recording') rec.current.stop()
    }, 200)
    return () => clearInterval(h)
  }, [phase])

  async function openCam() {
    setErr(''); setBusy(true)
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') throw new Error('unsupported')
      // בלי קול: למדריך מספיקה התמונה, ולא מקליטים שיחות של מי שמסביב
      const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 720 } }, audio: false })
      if (!alive.current) { st.getTracks().forEach(x => x.stop()); return }
      stream.current = st
      setChallenge(c => pickChallenge(c)); setPhase('camera')
    } catch (e) {
      setErr((e as Error).name === 'NotAllowedError' ? 'אין אישור למצלמה. פתחו את הגדרות הדפדפן, אשרו מצלמה לאתר הזה ונסו שוב.' : 'לא הצלחנו לפתוח מצלמה במכשיר הזה. נסו מהטלפון, בדפדפן Chrome או Safari.')
    }
    setBusy(false)
  }
  function start() {
    const st = stream.current; if (!st) return
    const type = ['video/mp4', 'video/webm;codecs=vp8', 'video/webm'].find(x => MediaRecorder.isTypeSupported(x))
    const r = new MediaRecorder(st, { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: 2_000_000 })
    const parts: Blob[] = []; const from = Date.now()
    r.ondataavailable = e => { if (e.data.size) parts.push(e.data) }
    r.onstop = () => {
      closeCam(); if (!alive.current) return
      const blob = new Blob(parts, { type: r.mimeType || 'video/webm' })
      setClip({ blob, url: URL.createObjectURL(blob), sec: Math.max(1, Math.round((Date.now() - from) / 1000)) })
      setAmount(t.min); setPhase('review')
    }
    rec.current = r; setSec(0); r.start(500); setPhase('rec')
  }
  async function send() {
    if (!clip) return
    setBusy(true)
    await submitClip({ userId: me.id, trick: id, claimed: amount, challenge, seconds: clip.sec }, clip.blob)
    setBusy(false); setPhase('sent')
  }

  if (phase === 'pick') return (
    <section className="tg-cap"><h1>איזה טריק מצלמים?</h1>
      <div className="tg-grid">{TRICKS.map(x => <button key={x.id} onClick={() => { setId(x.id); setPhase('ready') }}><TrickIcon trick={x.id} size={92} /><b>{x.name}</b></button>)}</div>
    </section>
  )
  if (phase === 'ready') return (
    <section className="tg-cap">
      <button className="tg-back" onClick={() => setPhase('pick')}>טריק אחר</button>
      <div className="tg-cap-h"><h1>{t.name}</h1><TrickIcon trick={id} size={120} /></div>
      <ol className="tg-steps">{t.steps.map(x => <li key={x}>{x}</li>)}</ol>
      <h2>לפני שמצלמים</h2>
      {['קסדה על הראש, והרצועה סגורה', 'המקום שטוח ורחוק מכביש', 'יש מבוגר בקרבת מקום'].map((x, i) => (
        <label className="tg-check" key={x}><input type="checkbox" checked={safe[i]} onChange={e => setSafe(safe.map((v, j) => j === i ? e.target.checked : v))} /><span>{x}</span></label>
      ))}
      {err && <p className="tg-err" role="alert">{err}</p>}
      <button className="tg-btn wide" disabled={!safe.every(Boolean) || busy} onClick={openCam}>{busy ? 'פותח מצלמה...' : 'לפתוח מצלמה'}</button>
      <p className="tg-fine">מצלמים רק מכאן. אי אפשר להעלות סרטון מהגלריה.</p>
    </section>
  )
  if (phase === 'camera' || phase === 'rec') return (
    <section className="tg-cam">
      <video ref={video} autoPlay playsInline muted />
      <div className="tg-ask"><small>קודם כול, מול המצלמה</small><b>{challenge}</b><span>ואז {t.name}, בלי להפסיק לצלם</span></div>
      <div className="tg-camrow">
        {phase === 'rec' && <span className="tg-time" role="timer">{sec} / {MAX_SEC}</span>}
        <button className={`tg-rec${phase === 'rec' ? ' on' : ''}`} aria-label={phase === 'rec' ? 'לסיים צילום' : 'להתחיל לצלם'} onClick={phase === 'rec' ? () => rec.current?.stop() : start}><i /></button>
        {phase === 'camera' && <button className="tg-camx" onClick={() => { closeCam(); setPhase('ready') }}>ביטול</button>}
      </div>
    </section>
  )
  if (phase === 'review' && clip) return (
    <section className="tg-cap">
      <h1>איך יצא?</h1>
      <video className="tg-play" src={clip.url} controls playsInline muted />
      <label className="tg-range" htmlFor="tg-amt"><span>{t.unit === 'ס״מ' ? 'כמה גבוה קפצת?' : 'כמה זמן החזקת?'}</span><strong>{amount} <small>{t.unit}</small></strong></label>
      <input id="tg-amt" type="range" min={t.min} max={t.max} step={t.step} value={amount} onChange={e => setAmount(+e.target.value)} />
      <p className="tg-worth">שווה <b>{pointsFor(id, amount)}</b> נקודות ועוד חיים אחד, אם המדריך יאשר.</p>
      <button className="tg-btn wide" disabled={busy} onClick={send}>לשלוח למדריך</button>
      <button className="tg-btn ghost wide" onClick={() => { setClip(null); void openCam() }}>לצלם שוב</button>
      {err && <p className="tg-err" role="alert">{err}</p>}
    </section>
  )
  return (
    <section className="tg-cap tg-sent"><TrickIcon trick={id} size={200} /><h1>נשלח למדריך</h1>
      <p>חישוק יעדכן אותך כשתהיה תשובה. אחרי ההחלטה הסרטון נמחק.</p>
      <button className="tg-btn wide" onClick={() => go('home')}>חזרה הביתה</button>
      <button className="tg-btn ghost wide" onClick={() => { setClip(null); setPhase('pick') }}>עוד טריק</button>
    </section>
  )
}
