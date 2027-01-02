// The meter in front of the paid AI: asks for room before an answer and writes
// down what the answer really cost.
//
// The bot has no way into the database, so on the live site it calls the meter
// over the web (app/api/bot-meter), which holds numbers only: a time, a cost
// and a daily code for the visitor. No room, or no answer from the meter, means
// no paid answer. Outside the live site there is no shared count, so a preview
// counts in its own memory with a low ceiling.
import { createHmac } from 'node:crypto'
import { signed } from '@/lib/bot/meter-sign'
import { SITE_URL } from '@/lib/site-public-url'

/** Paid answers one visitor can get in a day. */
export const VISITOR_A_DAY = 15
/** The part of the loaded money that one day can use, so a bad day never empties it. */
export const DAY_SHARE = 0.05
const PREVIEW_USD = 2

/** Dollars loaded so far, all loads together: 19.97 on 30.12.2026. BOT_AI_BUDGET_USD replaces it after another load. */
export function budgetUsd(): number {
  const n = Number(process.env.BOT_AI_BUDGET_USD)
  return Number.isFinite(n) && n > 0 && n <= 500 ? n : 19.97
}

export type Room = { ok: true; id: string } | { ok: false; why: 'budget' | 'day' | 'visitor' | 'meter' }

/** A code for one visitor on one day. It can't be turned back into an address and is different tomorrow. */
export function visitorCode(key: string, ip: string): string {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date())
  return createHmac('sha256', key).update(`${day}|${ip}`).digest('hex').slice(0, 16)
}

type Row = { id: string; visitor: string; usd: number }
const memory: Row[] = []

function reserveHere(visitor: string, hold: number): Room {
  const spent = memory.reduce((s, r) => s + r.usd, 0)
  if (spent + hold > Math.min(PREVIEW_USD, budgetUsd())) return { ok: false, why: 'budget' }
  if (memory.filter((r) => r.visitor === visitor).length >= VISITOR_A_DAY * 4) return { ok: false, why: 'visitor' }
  const id = `here-${memory.length}`
  memory.push({ id, visitor, usd: hold })
  return { ok: true, id }
}

async function call(key: string, payload: object): Promise<Record<string, unknown> | null> {
  const body = JSON.stringify(payload)
  try {
    const res = await fetch(`${SITE_URL}/api/bot-meter`, {
      method: 'POST', body, cache: 'no-store', signal: AbortSignal.timeout(5000),
      headers: { 'Content-Type': 'application/json', ...signed(key, body) },
    })
    if (res.ok) return await res.json()
    console.error('[bot/meter] answered', res.status)
  } catch (e) {
    console.error('[bot/meter] call failed:', (e as Error).name)
  }
  return null
}

const live = () => process.env.VERCEL_ENV === 'production'

/** Sets the dearest possible price of one answer aside. */
export async function reserve(key: string, visitor: string, hold: number): Promise<Room> {
  if (!live()) return reserveHere(visitor, hold)
  const r = await call(key, { do: 'reserve', visitor, hold })
  if (r?.ok === true && typeof r.id === 'string') return { ok: true, id: r.id }
  const why = r?.why
  return { ok: false, why: why === 'budget' || why === 'day' || why === 'visitor' ? why : 'meter' }
}

/** Replaces the amount set aside with what the answer cost. If this call is lost, the higher amount stays counted. */
export async function settle(key: string, id: string, usd: number): Promise<void> {
  const row = memory.find((r) => r.id === id)
  if (row) row.usd = usd
  else await call(key, { do: 'settle', id, usd })
}
