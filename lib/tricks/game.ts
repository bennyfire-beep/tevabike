// המשחק עצמו: סימולציה טהורה בצעדים קבועים. הציור נמצא ב-components/tricks/Game.tsx.
// מכשול "log" עוברים בקפיצה, ומכשול "roots" עוברים כשהגלגל הקדמי באוויר (מנואל).

export type ObstacleKind = 'log' | 'roots'
export interface Obstacle { x: number; w: number; h: number; kind: ObstacleKind }
export interface Level { name: string; length: number; speed: number; gap: [number, number]; seed: number; sky: 'day' | 'dusk' | 'night' }

export const LEVELS: Level[] = [
  { name: 'יער משגב', length: 5200, speed: 250, gap: [430, 620], seed: 7, sky: 'day' },
  { name: 'סינגל הסלעים', length: 7200, speed: 300, gap: [420, 600], seed: 21, sky: 'dusk' },
  { name: 'רכיבת לילה', length: 9400, speed: 345, gap: [430, 580], seed: 40, sky: 'night' },
]

export const RIDER_W = 62
const G = 1500
const JUMP = 560
export const STEP = 1 / 120

function rng(seed: number) {
  let s = seed >>> 0
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 }
}

export function buildLevel(l: Level): Obstacle[] {
  const r = rng(l.seed); const out: Obstacle[] = []
  let x = 700
  while (x < l.length - 420) {
    const kind: ObstacleKind = out.length < 2 ? (out.length === 0 ? 'log' : 'roots') : r() < 0.58 ? 'log' : 'roots'
    out.push(kind === 'log' ? { x, w: 26 + r() * 20, h: 26 + r() * 16, kind } : { x, w: 90 + r() * 60, h: 9, kind })
    x += l.gap[0] + r() * (l.gap[1] - l.gap[0])
  }
  return out
}

export interface Sim { x: number; y: number; vy: number; lift: number; t: number; state: 'run' | 'crash' | 'win'; cleared: number }
export const newSim = (): Sim => ({ x: 0, y: 0, vy: 0, lift: 0, t: 0, state: 'run', cleared: 0 })

/** מקדם את המשחק צעד אחד. hop — לחיצה חדשה על קפיצה. manual — הכפתור מוחזק. */
export function step(s: Sim, level: Level, obs: Obstacle[], input: { hop: boolean; manual: boolean }): void {
  if (s.state !== 'run') return
  s.t += STEP
  s.x += level.speed * STEP
  if (input.hop && s.y === 0) s.vy = JUMP
  if (s.vy !== 0 || s.y > 0) {
    s.y += s.vy * STEP; s.vy -= G * STEP
    if (s.y <= 0) { s.y = 0; s.vy = 0 }
  }
  s.lift += ((input.manual ? 1 : 0) - s.lift) * Math.min(1, STEP * 14)
  let done = 0
  for (const o of obs) {
    if (s.x > o.x + o.w) { done++; continue }
    if (s.x + RIDER_W < o.x + 6) break
    const safe = o.kind === 'log' ? s.y > o.h - 6 : s.lift > 0.55 || s.y > o.h
    if (!safe) { s.state = 'crash'; return }
  }
  s.cleared = done
  if (s.x >= level.length) s.state = 'win'
}
