'use client'
import { useEffect, useRef } from 'react'

// The live line of the bot: a dirt track.
//   listen - the voice builds the hills: the louder, the higher
//   speak  - kickers come up and the rider jumps them, with a trick when there is air
//   think  - a wheel spins
//   idle   - small rollers, and after a while everything rests to save battery
// Drawn in code on one canvas. Jumps are real little physics: the rider leaves
// the ground when it drops away faster than gravity, so every line is different.
// With "reduce motion" on, one still picture is drawn for each state.

export type Mode = 'idle' | 'listen' | 'think' | 'speak'

const STEP = 3 // px between ground samples
const G = 620
const SPEED: Record<Mode, number> = { idle: 70, listen: 165, think: 40, speak: 190 }
const REST_AFTER = 7000
const TRICKS = ['בקפליפ!', 'וויפ!', 'סופרמן!', 'נו־הנדס!'] as const

type Trick = (typeof TRICKS)[number]
type Dust = { x: number; y: number; vx: number; vy: number; life: number }

export default function Track({ mode, level }: { mode: Mode; level: React.RefObject<number> }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const modeRef = useRef<Mode>(mode)
  const wake = useRef<() => void>(() => {})

  useEffect(() => { modeRef.current = mode; wake.current() }, [mode])

  useEffect(() => {
    const canvas = ref.current
    const c = canvas?.getContext('2d')
    if (!canvas || !c) return
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)')
    let W = 0, H = 0, raf = 0, last = 0, stillSince = 0
    let ground: number[] = []
    let shift = 0 // how far into one STEP the track has moved
    let queue: number[] = [] // heights waiting to come in from the right
    let smooth = 0
    // rider
    let y = 0, vy = 0, air = false, airT = 0, airLen = 1, tilt = 0, spin = 0, shake = 0
    let trick: Trick | null = null, turn = 0, pop = 0, popText = '', nextTrick = 0
    let dust: Dust[] = []
    const RX = () => W * 0.32
    const at = (x: number) => {
      const i = (x + shift) / STEP
      const a = Math.max(0, Math.min(ground.length - 2, Math.floor(i)))
      return ground[a] + (ground[a + 1] - ground[a]) * Math.max(0, Math.min(1, i - a))
    }

    const roller = (len: number, h: number) => {
      const n = Math.round(len / STEP)
      for (let i = 0; i < n; i++) queue.push(h * (0.5 - 0.5 * Math.cos((i / n) * Math.PI * 2)))
    }
    const kicker = (h: number) => {
      const up = Math.round((h * 1.9) / STEP), top = Math.round((60 + h) / STEP), down = Math.round((h * 2.6) / STEP)
      for (let i = 0; i < up; i++) queue.push(h * (i / up) ** 2)
      for (let i = 0; i < top; i++) queue.push(h * 0.72)
      for (let i = 0; i < down; i++) queue.push(h * 0.72 * (0.5 + 0.5 * Math.cos((i / down) * Math.PI)))
    }
    function sample(): number {
      const m = modeRef.current
      if (m === 'listen') {
        queue = []
        const l = Math.max(0, Math.min(1, level.current ?? 0))
        smooth += (l - smooth) * (l > smooth ? 0.42 : 0.12)
        return smooth * H * 0.44 + 2
      }
      smooth *= 0.86
      if (!queue.length) {
        if (m === 'speak') { roller(34, 5); kicker(H * (0.15 + Math.random() * 0.13)); roller(70, 4) }
        else if (m === 'idle') roller(90 + Math.random() * 60, H * (0.03 + Math.random() * 0.05))
        else for (let i = 0; i < 10; i++) queue.push(1)
      }
      return Math.max(queue.shift() ?? 0, smooth * H * 0.44)
    }

    function size() {
      const r = canvas!.getBoundingClientRect()
      const d = Math.min(2, window.devicePixelRatio || 1)
      W = r.width; H = r.height
      canvas!.width = Math.round(W * d); canvas!.height = Math.round(H * d)
      c!.setTransform(d, 0, 0, d, 0, 0)
      const need = Math.ceil(W / STEP) + 3
      while (ground.length < need) ground.push(sample())
      ground.length = need
      y = at(RX())
    }

    function bike(x: number, yy: number, a: number, compress: number) {
      c!.save()
      c!.translate(x, yy)
      c!.scale(1.15, 1.15)
      c!.rotate(-a)
      // turn around the middle of rider and bike
      if (trick === 'בקפליפ!') { c!.translate(0, -16); c!.rotate(turn); c!.translate(0, 16) }
      const whip = trick === 'וויפ!' ? Math.sin(Math.min(1, airT / airLen) * Math.PI) : 0
      const sup = trick === 'סופרמן!' ? Math.sin(Math.min(1, airT / airLen) * Math.PI) : 0
      const free = trick === 'נו־הנדס!' ? Math.sin(Math.min(1, airT / airLen) * Math.PI) : 0
      const line = (p: number[], w: number, s: string) => {
        c!.beginPath(); c!.moveTo(p[0], p[1])
        for (let i = 2; i < p.length; i += 2) c!.lineTo(p[i], p[i + 1])
        c!.lineWidth = w; c!.strokeStyle = s; c!.stroke()
      }
      c!.lineCap = c!.lineJoin = 'round'
      c!.save()
      c!.rotate(-whip * 0.5); c!.scale(1 - whip * 0.35, 1)
      for (const wx of [-13, 13]) {
        c!.beginPath(); c!.arc(wx, -8, 7.4, 0, 7); c!.lineWidth = 2.4; c!.strokeStyle = '#fff'; c!.stroke()
        for (let k = 0; k < 3; k++) {
          const t = spin + (k * Math.PI) / 3
          line([wx - Math.cos(t) * 6, -8 - Math.sin(t) * 6, wx + Math.cos(t) * 6, -8 + Math.sin(t) * 6], 0.8, 'rgba(255,255,255,.6)')
        }
      }
      line([-13, -8, -1, -9, 8, -19, -5, -18, -13, -8], 2.4, '#f472b6')
      line([-1, -9, -5, -20], 2.4, '#f472b6')
      line([13, -8, 8, -21, 6, -23], 2.2, '#fff')
      c!.restore()
      // rider
      const hx = -5 - sup * 13, hy = -25 + compress * 5 - sup * 3
      const sx = 3 - sup * 5, sy = -36 + compress * 6 + sup * 3
      if (sup > 0.15) line([hx, hy, hx - 9 * sup - 3, hy + 3, hx - 17 * sup - 3, hy + 2], 3.4, '#4c1d95')
      else line([hx, hy, 3, -18 + compress * 3, 0, -9], 3.4, '#4c1d95')
      line([hx, hy, sx, sy], 5.4, '#a78bfa')
      if (free > 0.2) line([sx, sy + 1, sx + 3, sy - 9 * free], 2.6, '#ddd6fe')
      else line([sx, sy + 1, sx + 6, sy + 7, 7, -23], 2.6, '#ddd6fe')
      c!.beginPath(); c!.arc(sx + 3, sy - 6, 5.2, 0, 7); c!.fillStyle = '#fff'; c!.fill()
      line([sx + 5, sy - 9, sx + 11, sy - 9], 2, '#db2777')
      line([sx + 4, sy - 5, sx + 8, sy - 5], 2.4, '#2e1065')
      c!.restore()
    }

    function bigWheel() {
      const x = W / 2, yy = H * 0.5, r = H * 0.29
      c!.lineWidth = 6; c!.strokeStyle = '#fff'
      c!.beginPath(); c!.arc(x, yy, r, 0, 7); c!.stroke()
      c!.lineWidth = 2.5; c!.setLineDash([5, 6]); c!.lineDashOffset = -spin * r
      c!.beginPath(); c!.arc(x, yy, r + 6, 0, 7); c!.stroke(); c!.setLineDash([])
      c!.lineWidth = 1.6; c!.strokeStyle = 'rgba(255,255,255,.75)'
      for (let i = 0; i < 12; i++) {
        const t = spin + (i * Math.PI) / 6
        c!.beginPath(); c!.moveTo(x + Math.cos(t + 0.5) * 7, yy + Math.sin(t + 0.5) * 7); c!.lineTo(x + Math.cos(t) * r, yy + Math.sin(t) * r); c!.stroke()
      }
      c!.fillStyle = '#db2777'; c!.beginPath(); c!.arc(x, yy, 8, 0, 7); c!.fill()
      c!.strokeStyle = 'rgba(255,255,255,.35)'; c!.lineWidth = 2
      for (let i = 0; i < 3; i++) { c!.beginPath(); c!.arc(x, yy, r + 14 + i * 6, spin * 0.6 + i, spin * 0.6 + i + 0.7); c!.stroke() }
    }

    function draw() {
      const base = H - 16
      c!.clearRect(0, 0, W, H)
      const s = shake > 0 ? shake * 3.2 : 0
      c!.save()
      c!.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s)
      // ground
      const g = c!.createLinearGradient(0, H * 0.35, 0, H)
      g.addColorStop(0, '#a855f7'); g.addColorStop(1, '#4c1d95')
      c!.beginPath(); c!.moveTo(-6, H + 8)
      for (let i = 0; i < ground.length; i++) c!.lineTo(i * STEP - shift, base - ground[i])
      c!.lineTo(W + 8, H + 8); c!.closePath(); c!.fillStyle = g; c!.fill()
      c!.beginPath()
      for (let i = 0; i < ground.length; i++) c!.lineTo(i * STEP - shift, base - ground[i])
      c!.lineWidth = 3; c!.lineJoin = 'round'; c!.strokeStyle = '#f5d0fe'; c!.stroke()
      if (modeRef.current === 'think') bigWheel()
      else {
        for (const p of dust) { c!.globalAlpha = Math.max(0, p.life); c!.fillStyle = '#e9d5ff'; c!.beginPath(); c!.arc(p.x, p.y, 2.6, 0, 7); c!.fill() }
        c!.globalAlpha = 1
        bike(RX(), base - y, tilt, shake)
        if (pop > 0) {
          c!.globalAlpha = Math.min(1, pop * 1.6)
          c!.font = '900 19px Heebo, Arial, sans-serif'; c!.textAlign = 'center'; c!.direction = 'rtl'; c!.fillStyle = '#fff'
          c!.fillText(popText, W * 0.66, 26 + pop * 6)
          c!.globalAlpha = 1
        }
      }
      c!.restore()
    }

    function step(dt: number) {
      const m = modeRef.current
      const v = SPEED[m]
      shift += v * dt
      while (shift >= STEP) { shift -= STEP; ground.shift(); ground.push(sample()) }
      spin += (m === 'think' ? 13 : v / 9) * dt
      shake = Math.max(0, shake - dt * 3.4)
      pop = Math.max(0, pop - dt * 0.9)
      const x = RX(), floor = at(x), slope = Math.atan2(at(x + 13) - at(x - 13), 26)
      if (!air) {
        const rise = (floor - y) / Math.max(dt, 0.001)
        // the ground falls away faster than the rider does
        if (vy > 45 && floor < y + vy * dt - 1.2) {
          air = true; airT = 0
          let t = 0, yy = y, vv = vy
          while (t < 1.6 && (t < 0.05 || yy > at(x + t * v))) { t += 0.02; vv -= G * 0.02; yy += vv * 0.02 }
          airLen = t; turn = 0
          trick = m === 'speak' && t > 0.42 ? TRICKS[nextTrick++ % TRICKS.length] : null
          if (trick) { pop = 1; popText = trick }
        } else { y = floor; vy = vy * 0.55 + Math.max(-260, Math.min(260, rise)) * 0.45; tilt += (slope - tilt) * Math.min(1, dt * 18) }
      }
      if (air) {
        airT += dt; vy -= G * dt; y += vy * dt
        const p = Math.min(1, airT / airLen)
        turn = -Math.PI * 2 * (p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) ** 2)
        tilt += (slope * 0.6 - tilt) * Math.min(1, dt * 4)
        if (y <= floor) {
          const hard = Math.min(1, -vy / 230)
          y = floor; air = false; trick = null; vy = 0
          if (hard > 0.25) {
            shake = hard
            for (let i = 0; i < 9; i++) dust.push({ x: x - 12 + Math.random() * 26, y: H - 16 - floor - 2, vx: -v * 0.5 + (Math.random() - 0.5) * 90, vy: -30 - Math.random() * 60, life: 1 })
          }
        }
      }
      dust = dust.filter((p) => { p.life -= dt * 1.9; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 220 * dt; return p.life > 0 })
    }

    function frame(t: number) {
      const dt = Math.min(0.04, (t - last) / 1000 || 0.016)
      last = t
      step(dt); draw()
      if (modeRef.current !== 'idle') stillSince = t
      raf = document.hidden || t - stillSince > REST_AFTER ? 0 : requestAnimationFrame(frame)
    }
    function still() {
      // one picture for each state
      ground = []; queue = []; shift = 0; trick = null; air = false; shake = 0; tilt = 0
      if (modeRef.current === 'speak' || modeRef.current === 'listen') { roller(W * 0.24, 2); kicker(H * 0.22); roller(W, 6) }
      const need = Math.ceil(W / STEP) + 3
      while (ground.length < need) ground.push(queue.shift() ?? 2)
      y = at(RX()) + (modeRef.current === 'speak' ? H * 0.22 : 0)
      draw()
    }
    function start() {
      if (calm.matches) { cancelAnimationFrame(raf); raf = 0; still(); return }
      stillSince = performance.now()
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame) }
    }
    wake.current = start
    const onShow = () => { if (!document.hidden) start() }
    const ro = new ResizeObserver(() => { size(); if (raf) return; if (calm.matches) still(); else start() })
    size(); ro.observe(canvas); start()
    document.addEventListener('visibilitychange', onShow)
    calm.addEventListener('change', start)
    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); wake.current = () => {}
      document.removeEventListener('visibilitychange', onShow); calm.removeEventListener('change', start)
    }
  }, [level])

  return <canvas ref={ref} aria-hidden="true" style={{ width: '100%', height: '100%', display: 'block' }} />
}
