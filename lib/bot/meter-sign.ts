// How the bot proves to the meter that a call is its own. The seal is made
// from the bot's AI key, which only the server has; the key itself is never
// sent. This way there is one secret to look after and not two.
import { createHmac, timingSafeEqual } from 'node:crypto'

const FRESH_MS = 2 * 60_000

const seal = (key: string, at: string, body: string) =>
  createHmac('sha256', createHmac('sha256', key).update('teva-bike-bot-meter').digest()).update(`${at}.${body}`).digest('hex')

export const signed = (key: string, body: string) => {
  const at = String(Date.now())
  return { 'x-meter-at': at, 'x-meter-seal': seal(key, at, body) }
}

export function isSigned(key: string, body: string, headers: Headers): boolean {
  const at = headers.get('x-meter-at') ?? '', got = headers.get('x-meter-seal') ?? ''
  if (!/^\d{13}$/.test(at) || !/^[0-9a-f]{64}$/.test(got) || Math.abs(Date.now() - Number(at)) > FRESH_MS) return false
  return timingSafeEqual(Buffer.from(got, 'hex'), Buffer.from(seal(key, at, body), 'hex'))
}
