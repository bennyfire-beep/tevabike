// What the bot keeps about a talk, only on the visitor's own phone.
//
// Two things, both for adults and parents only:
// 1. The talk that is open now, so a page that reloads goes on from the same
//    place. It goes away when the tab closes, or after half an hour.
// 2. With the person's consent, a few words for the next visit: a first name
//    and up to three subjects. Never a phone number, an age, a child's name,
//    an answer about health, or the talk itself. Nothing is sent to the server
//    but the subjects, when a question is asked.
import type { Turn } from '@/lib/bot/ai'
import { blockedAnswer } from '@/lib/bot/guard'

export type Subject = { kind: 'activity' | 'trick'; id: string; title: string; done?: boolean }
export type Memory = { name: string; subjects: Subject[]; at: number }

const TALK = 'tb_bot_talk', MEMORY = 'tb_bot_memory'
const HALF_HOUR = 30 * 60_000
/** Someone who was not here for three months starts fresh. */
const KEEP = 90 * 24 * 60 * 60_000

/** The turns that may be kept: nothing the health and privacy fences answered. */
export function keepable(turns: Turn[]): Turn[] {
  let skip = false
  return turns.filter((t) => { if (t.who === 'user') skip = blockedAnswer(t.text) !== null; return !skip })
}

export function saveTalk(turns: Turn[], now = Date.now()) {
  try { sessionStorage.setItem(TALK, JSON.stringify({ at: now, turns: keepable(turns).slice(-60) })) } catch { /* only in memory then */ }
}
export function readTalk(now = Date.now()): Turn[] {
  try {
    const d = JSON.parse(sessionStorage.getItem(TALK) ?? 'null')
    if (!d || now - d.at > HALF_HOUR || !Array.isArray(d.turns)) return []
    return d.turns.filter((t: Turn) => (t?.who === 'user' || t?.who === 'bot') && typeof t.text === 'string')
  } catch { return [] }
}
export function dropTalk() { try { sessionStorage.removeItem(TALK) } catch { /* nothing there */ } }

/** 'no': asked and declined. null: never asked, or too long ago. */
export function readMemory(now = Date.now()): Memory | 'no' | null {
  try {
    const d = JSON.parse(localStorage.getItem(MEMORY) ?? 'null')
    if (d === 'no') return 'no'
    if (!d || typeof d.at !== 'number' || !Array.isArray(d.subjects)) return null
    if (now - d.at > KEEP) { localStorage.removeItem(MEMORY); return null }
    return { name: typeof d.name === 'string' ? d.name : '', at: d.at, subjects: d.subjects.filter((s: Subject) => typeof s?.title === 'string' && typeof s.id === 'string').slice(0, 3) }
  } catch { return null }
}
export function saveMemory(m: Omit<Memory, 'at'> | 'no', now = Date.now()) {
  try { localStorage.setItem(MEMORY, JSON.stringify(m === 'no' ? 'no' : { name: m.name, subjects: m.subjects.slice(0, 3), at: now })) } catch { /* not kept */ }
}
export function forget() { try { localStorage.removeItem(MEMORY) } catch { /* nothing there */ } dropTalk() }

/** The newest subject first, each once. */
export const withSubject = (l: Subject[], s: Subject): Subject[] => [s, ...l.filter((x) => x.id !== s.id || x.kind !== s.kind)].slice(0, 3)

/** A first name only. */
export const firstName = (full: string) => { const w = full.trim().split(/\s+/)[0] ?? ''; return /^[\p{L}'׳-]{2,20}$/u.test(w) ? w : '' }

/** The opening for someone who is back, and what "yes" goes on with. `open`: the activities that still take registrations. */
export function welcomeBack(m: Memory, open: string[]): { text: string; go: Subject | null } {
  const hi = `היי${m.name ? ` ${m.name}` : ''}, טוב שחזרתם. `
  const s = m.subjects.find((x) => x.kind === 'trick' || x.done || open.includes(x.id))
  if (!s) return { text: `${hi}במה אפשר לעזור היום?`, go: null }
  const to = /^[א-ת]/.test(s.title) ? '' : '-'
  if (s.done) return { text: `${hi}בפעם הקודמת נרשמתם ל${to}${s.title}. במה אפשר לעזור היום?`, go: null }
  return { text: `${hi}בפעם הקודמת דיברנו על ${s.title}. להמשיך משם?`, go: s }
}

export const ASK_TO_REMEMBER = 'רוצים שאזכור אתכם בפעם הבאה? אשמור רק בטלפון הזה שם פרטי ועל מה דיברנו. בלי טלפון, בלי פרטים של ילדים ובלי מידע רפואי. אפשר למחוק מתי שרוצים.'
export const wantsForget = (v: string) => /^(תשכח|תשכחי|תמחק|שכח|לשכוח|למחוק) (אותי|אותנו|את מה שאתה זוכר|מה שאתה זוכר|את הזיכרון)[.!]?$/.test(v.trim())
