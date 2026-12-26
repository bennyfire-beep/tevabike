'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Rider } from '@/lib/tricks/model'
import { LEVELS, type Level, type Obstacle, STEP, type Sim, buildLevel, newSim, step } from '@/lib/tricks/game'
import { saveRun, spendLife } from '@/lib/tricks/store'
import { Lives } from './Art'
import type { Go } from './TricksApp'

type View = 'menu' | 'play' | 'crash' | 'win'
const PX = 10 // יחידות במשחק למטר

export default function Game({ me, go }: { me: Rider; go: Go }) {
  const [view, setView] = useState<View>('menu')
  const [lv, setLv] = useState(Math.min(me.level, LEVELS.length - 1))
  const [run, setRun] = useState(0)
  const [meters, setMeters] = useState(0)
  const canvas = useRef<HTMLCanvasElement>(null)
  const input = useRef({ hop: false, manual: false })
  const box = useRef<HTMLDivElement>(null)

  const play = (level: number, free: boolean) => {
    if (!free && !spendLife(me.id)) return
    input.current = { hop: false, manual: false }
    setLv(level); setRun(r => r + 1); setView('play')
    requestAnimationFrame(() => box.current?.scrollIntoView({ block: 'center' }))
  }
  const finish = useCallback((s: Sim, level: number) => {
    const m = Math.floor(s.x / PX)
    setMeters(m); saveRun(me.id, m, s.state === 'win' ? level : null); setView(s.state === 'win' ? 'win' : 'crash')
  }, [me.id])

  useEffect(() => {
    if (view !== 'play') return
    const c = canvas.current!; const g = c.getContext('2d')!
    const level = LEVELS[lv]; const obs = buildLevel(level); const s = newSim()
    let raf = 0; let prev = 0; let acc = 0; let over = 0
    const frame = (now: number) => {
      // יוצאים ללשונית אחרת? המשחק לא "קופץ" קדימה כשחוזרים
      const dt = prev ? Math.min(0.05, (now - prev) / 1000) : 0; prev = now; acc += dt
      while (acc >= STEP) { step(s, level, obs, input.current); input.current.hop = false; acc -= STEP }
      draw(g, c, s, level, obs, me.color)
      if (s.state !== 'run') { over += dt; if (over > 0.7) return finish(s, lv) }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    const key = (e: KeyboardEvent) => {
      const down = e.type === 'keydown'
      if (e.code === 'Space' || e.code === 'ArrowUp') { e.preventDefault(); if (down && !e.repeat) input.current.hop = true }
      if (e.code === 'KeyM' || e.code === 'ArrowDown') { e.preventDefault(); input.current.manual = down }
    }
    addEventListener('keydown', key); addEventListener('keyup', key)
    return () => { cancelAnimationFrame(raf); removeEventListener('keydown', key); removeEventListener('keyup', key) }
  }, [view, lv, run, me.color, finish])

  const hold = (e: React.PointerEvent, v: boolean) => { e.preventDefault(); input.current.manual = v }
  return (
    <section className="tg-game">
      <header><h1>{view === 'menu' ? 'הרכיבה' : LEVELS[lv].name}</h1><Lives n={me.lives} /></header>
      <div className="tg-stage" ref={box}>
        {view === 'menu' ? (
          <div className="tg-levels">{LEVELS.map((l, i) => {
            const open = i <= me.level
            return <button key={l.name} data-sky={l.sky} disabled={!open || me.lives < 1} onClick={() => play(i, false)}><b>{l.name}</b><small>{i < me.level ? 'עברת' : open ? `${l.length / PX} מטר` : 'נעול'}</small></button>
          })}</div>
        ) : <canvas ref={canvas} aria-label="משחק רכיבה" onPointerDown={e => { e.preventDefault(); input.current.hop = true }} />}
        {view === 'crash' && <div className="tg-over"><h2>נפילה אחרי {meters} מטר</h2>{me.lives > 0 ? <button className="tg-btn" onClick={() => play(lv, false)}>לנסות שוב, חיים אחד</button> : <button className="tg-btn" onClick={() => go('capture')}>לצלם טריק ולקבל חיים</button>}<button className="tg-btn ghost" onClick={() => setView('menu')}>למסלולים</button></div>}
        {view === 'win' && <div className="tg-over"><h2>עברת את {LEVELS[lv].name}!</h2>{lv + 1 < LEVELS.length ? <button className="tg-btn" onClick={() => play(lv + 1, true)}>למסלול הבא, בחינם</button> : <p>סיימת את כל המסלולים.</p>}<button className="tg-btn ghost" onClick={() => setView('menu')}>למסלולים</button></div>}
      </div>
      {view === 'play' ? (
        <div className="tg-pads">
          <button onPointerDown={e => { e.preventDefault(); input.current.hop = true }} onContextMenu={e => e.preventDefault()}><b>באני הופ</b><small>מעל בולי עץ</small></button>
          <button onPointerDown={e => hold(e, true)} onPointerUp={e => hold(e, false)} onPointerLeave={e => hold(e, false)} onPointerCancel={e => hold(e, false)} onContextMenu={e => e.preventDefault()}><b>מנואל</b><small>להחזיק מעל שורשים</small></button>
        </div>
      ) : (
        <div className="tg-how"><p>מעל בול עץ קופצים. מעל שורשים מחזיקים מנואל. כל נפילה עולה חיים אחד.</p>
          {me.best > 0 && <p>השיא שלך: <b>{me.best} מטר</b></p>}
          {me.lives < 1 && view === 'menu' && <button className="tg-btn wide" onClick={() => go('capture')}>לצלם טריק ולקבל חיים</button>}</div>
      )}
    </section>
  )
}

const SKY = {
  day: ['#bfe0e6', '#f5f2ee', '#8fb79c', '#5f9273', '#2f6047', '#c79a63', '#0C1814'],
  dusk: ['#5a2b62', '#f08a7a', '#7a4a6b', '#4a3355', '#26223b', '#b9804f', '#120d1c'],
  night: ['#07130e', '#1a3a2a', '#17382a', '#102a1e', '#0a1c14', '#7d6243', '#f5f2ee'],
} as const

function draw(g: CanvasRenderingContext2D, c: HTMLCanvasElement, s: Sim, level: Level, obs: Obstacle[], color: string) {
  const dpr = Math.min(2, devicePixelRatio || 1); const W = c.clientWidth; const H = c.clientHeight
  if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr) }
  const k = H / 300; const w = W / k
  g.setTransform(dpr * k, 0, 0, dpr * k, 0, 0)
  const [a, b, h1, h2, h3, soil, ink] = SKY[level.sky]
  const sky = g.createLinearGradient(0, 0, 0, 230); sky.addColorStop(0, a); sky.addColorStop(1, b)
  g.fillStyle = sky; g.fillRect(0, 0, w, 300)
  g.fillStyle = level.sky === 'night' ? '#f5f2ee' : '#fff4d6'; g.beginPath(); g.arc(w - 60, 52, 20, 0, 7); g.fill()
  const hill = (base: number, amp: number, len: number, par: number, col: string) => {
    g.fillStyle = col; g.beginPath(); g.moveTo(0, 300)
    for (let x = 0; x <= w + 8; x += 8) { const q = (x + s.x * par) / len; g.lineTo(x, base - Math.sin(q) * amp - Math.sin(q * 2.3 + 1) * amp * 0.45) }
    g.lineTo(w, 300); g.fill()
  }
  hill(150, 26, 120, 0.06, h1); hill(182, 20, 84, 0.14, h2)
  g.fillStyle = h3
  for (let i = Math.floor((s.x * 0.32) / 58) - 1, x; (x = i * 58 - s.x * 0.32) < w + 40; i++) {
    const t = 62 + ((((i * 37) % 30) + 30) % 30); const y = 236
    g.beginPath(); g.moveTo(x, y - t); g.lineTo(x + t * .22, y - t * .52); g.lineTo(x + t * .13, y - t * .52); g.lineTo(x + t * .3, y); g.lineTo(x - t * .3, y); g.lineTo(x - t * .13, y - t * .52); g.lineTo(x - t * .22, y - t * .52); g.fill()
  }
  const G = 234; g.fillStyle = soil; g.fillRect(0, G, w, 66); g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(0, G + 12, w, 54)
  g.fillStyle = 'rgba(255,255,255,.22)'; for (let x = -(s.x % 46); x < w; x += 46) g.fillRect(x, G + 5, 14, 2.5)
  const cam = s.x - 52
  for (const o of obs) {
    const x = o.x - cam; if (x > w || x + o.w < 0) continue
    if (o.kind === 'log') {
      g.fillStyle = '#7a4a26'; g.beginPath(); g.roundRect(x, G - o.h, o.w, o.h + 2, 9); g.fill()
      g.fillStyle = '#e2b57f'; g.beginPath(); g.ellipse(x + o.w / 2, G - o.h / 2, o.w * .34, o.h * .36, 0, 0, 7); g.fill()
      g.strokeStyle = '#7a4a26'; g.lineWidth = 1.6; g.beginPath(); g.ellipse(x + o.w / 2, G - o.h / 2, o.w * .17, o.h * .18, 0, 0, 7); g.stroke()
    } else {
      g.strokeStyle = level.sky === 'night' ? '#c79a63' : '#5a3417'; g.lineWidth = 6; g.lineCap = 'round'
      for (let i = 0; i < o.w - 10; i += 20) { g.beginPath(); g.arc(x + 10 + i, G + 1, 8, Math.PI, 0); g.stroke() }
    }
  }
  const fx = level.length - cam
  if (fx < w + 20) { g.fillStyle = '#D4288A'; g.fillRect(fx, G - 92, 5, 92); g.beginPath(); g.moveTo(fx + 5, G - 92); g.lineTo(fx + 48, G - 78); g.lineTo(fx + 5, G - 62); g.fill() }
  // רוכב
  const sc = 0.44
  g.save(); g.translate(52 - 8, G - s.y); g.scale(sc, sc); g.translate(0, -136)
  const rot = s.state === 'crash' ? 0.9 : s.y > 0 ? Math.max(-0.3, Math.min(0.2, -s.vy / 2200)) : -0.36 * s.lift
  const px = s.state === 'crash' ? 132 : 40; g.translate(px, 136); g.rotate(rot); g.translate(-px, -136)
  g.lineCap = 'round'; g.lineJoin = 'round'
  const line = (col: string, lw: number, ...p: number[]) => { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke() }
  for (const x of [40, 132]) {
    g.strokeStyle = ink; g.lineWidth = 6; g.beginPath(); g.arc(x, 110, 25, 0, 7); g.stroke()
    const r = s.x / 11; g.lineWidth = 2; for (let i = 0; i < 3; i++) { const q = r + i * 1.047; g.beginPath(); g.moveTo(x - Math.cos(q) * 22, 110 - Math.sin(q) * 22); g.lineTo(x + Math.cos(q) * 22, 110 + Math.sin(q) * 22); g.stroke() }
  }
  line(color, 7, 40, 110, 78, 110, 113, 70, 68, 80, 78, 110); line(color, 7, 68, 80, 40, 110); line(color, 7, 132, 110, 112, 62, 104, 58)
  const l = s.lift * 14
  line(ink, 11, 90, 112, 94 - l, 84, 60 - l, 56); line(ink, 16, 62 - l, 53, 90 - l, 30); line(ink, 9, 91 - l, 31, 110 - l / 2, 44, 106, 57)
  g.fillStyle = ink; g.beginPath(); g.arc(105 - l, 13, 12, 0, 7); g.fill()
  g.fillStyle = color; g.beginPath(); g.arc(105 - l, 11, 13, Math.PI, 0); g.lineTo(127 - l, 13); g.lineTo(92 - l, 13); g.fill(); g.restore()
  // התקדמות
  g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.roundRect(14, 14, w - 28, 7, 4); g.fill()
  g.fillStyle = '#D4288A'; g.beginPath(); g.roundRect(14, 14, Math.max(7, (w - 28) * Math.min(1, s.x / level.length)), 7, 4); g.fill()
}
