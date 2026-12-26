'use client'
import { useEffect, useState } from 'react'
import { type Clip, type Rider, pointsFor, riderGroup, trickById } from '@/lib/tricks/model'
import { decide, useTricks, videos } from '@/lib/tricks/store'
import { TrickIcon } from './Art'
import { PilotBar } from './TricksApp'

export default function Coach() {
  const s = useTricks()
  if (!s) return <main className="tg" data-style="clean"><p className="tg-load">טוען...</p></main>
  const wait = s.clips.filter(c => c.status === 'pending')
  const done = s.clips.filter(c => c.status !== 'pending').slice(-8).reverse()
  const name = (id: string) => s.riders.find(r => r.id === id)?.username ?? 'רוכב שנמחק'
  return (
    <main className="tg" data-style={s.style}>
      <PilotBar style={s.style} />
      <div className="tg-page tg-coach">
        <a className="tg-back" href="/tricks">חזרה למשחק</a>
        <h1>סרטונים לאישור</h1>
        <p className="tg-note">הדגמה. במערכת האמיתית המסך הזה יהיה באזור המדריכים, מאחורי הכניסה הקיימת.</p>
        {wait.length === 0 && <p className="tg-empty">אין כרגע סרטונים שמחכים.</p>}
        {wait.map(c => <Card key={c.id} c={c} rider={s.riders.find(r => r.id === c.userId)} />)}
        {done.length > 0 && <section className="tg-list"><h2>החלטות אחרונות</h2>{done.map(c => (
          <div key={c.id}><TrickIcon trick={c.trick} size={44} /><span><b>{name(c.userId)}</b><small>{trickById(c.trick).name}{c.note ? `, ${c.note}` : ''}</small></span><em className={c.status === 'approved' ? 'has' : ''}>{c.status === 'approved' ? `${c.points}+ נקודות` : 'לא אושר'}</em></div>
        ))}</section>}
      </div>
    </main>
  )
}

const REASONS = ['לא רואים את האתגר מההתחלה', 'אין קסדה', 'לא רואים את הטריק טוב']

function Card({ c, rider }: { c: Clip; rider?: Rider }) {
  const t = trickById(c.trick)
  const [url, setUrl] = useState<string | null>(null)
  const [gone, setGone] = useState(false)
  const [amount, setAmount] = useState(c.claimed)
  const [checks, setChecks] = useState([false, false, false])
  const [no, setNo] = useState(false)
  useEffect(() => {
    let u = ''; let off = false
    void videos.get(c.id).then(b => { if (off) return; if (b) { u = URL.createObjectURL(b); setUrl(u) } else setGone(true) })
    return () => { off = true; if (u) URL.revokeObjectURL(u) }
  }, [c.id])
  return (
    <article className="tg-card">
      <header><TrickIcon trick={c.trick} size={60} accent={rider?.color} /><div><h2>{rider?.username}, {t.name}</h2><p>{rider && `גילאי ${riderGroup(rider)}. `}הרוכב כתב: {c.claimed} {t.unit}</p></div></header>
      {url ? <video className="tg-play" src={url} controls playsInline muted /> : <p className="tg-empty">{gone ? 'הסרטון לא נמצא במכשיר הזה.' : 'טוען סרטון...'}</p>}
      {[`בתחילת הסרטון רואים: ${c.challenge}`, 'יש קסדה סגורה', `רואים ${t.name} אמיתי`].map((x, i) => (
        <label className="tg-check" key={x}><input type="checkbox" checked={checks[i]} onChange={e => setChecks(checks.map((v, j) => j === i ? e.target.checked : v))} /><span>{x}</span></label>
      ))}
      <label className="tg-range"><span>התוצאה שאני מאשר</span><strong>{amount} <small>{t.unit}</small></strong>
        <input type="range" aria-label="תוצאה מאושרת" min={t.min} max={t.max} step={t.step} value={amount} onChange={e => setAmount(+e.target.value)} /></label>
      {no ? <div className="tg-stack">{REASONS.map(r => <button key={r} className="tg-btn ghost" onClick={() => decide(c.id, false, 0, t.name, r)}>{r}</button>)}<button className="tg-back" onClick={() => setNo(false)}>ביטול</button></div>
        : <div className="tg-two"><button className="tg-btn" disabled={!checks.every(Boolean) || !url} onClick={() => decide(c.id, true, amount, t.name)}>לאשר, {pointsFor(c.trick, amount)} נקודות</button><button className="tg-btn ghost" onClick={() => setNo(true)}>לא לאשר</button></div>}
    </article>
  )
}
