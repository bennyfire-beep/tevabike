'use client'
// שמירה מקומית לפיילוט: הכול נשאר במכשיר הזה. אין כאן שרת ואין מסד נתונים.
// הקוד בן 4 הספרות מפריד בין ילדים על אותו מכשיר. הוא לא הגנה אמיתית.
import { useSyncExternalStore } from 'react'
import { type Clip, type Rider, type TrickId, pointsFor } from './model'

export type Style = 'clean' | 'trail'
export interface Msg { id: string; userId: string; from: 'bot' | 'me'; text: string; at: number; read: boolean }
export interface State { riders: Rider[]; clips: Clip[]; msgs: Msg[]; meId: string | null; style: Style }

const KEY = 'tb_tricks_pilot_v1'
const EMPTY: State = { riders: [], clips: [], msgs: [], meId: null, style: 'clean' }
let state: State = EMPTY
let loaded = false
const subs = new Set<() => void>()

function load() {
  if (loaded || typeof window === 'undefined') return
  loaded = true
  try { state = { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY) || '{}') } } catch { /* מתחילים נקי */ }
}
function set(next: Partial<State>) {
  state = { ...state, ...next }
  try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* גלישה פרטית: נשאר בזיכרון */ }
  subs.forEach(f => f())
}
export function useTricks(): State | null {
  return useSyncExternalStore<State | null>(
    cb => { subs.add(cb); return () => { subs.delete(cb) } },
    () => { load(); return state },
    () => null,
  )
}

export const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), b => b.toString(16).padStart(2, '0')).join('')

async function hash(salt: string, code: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + code))
  return Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('')
}

export interface SignupData {
  username: string; firstName: string; lastName: string; birthDate: string; color: string; code: string
  parentName: string; parentEmail: string; voiceOk: boolean
}
export async function signup(p: SignupData) {
  const salt = uid()
  const rider: Rider = {
    id: uid(), username: p.username.trim(), firstName: p.firstName.trim(), lastName: p.lastName.trim(), birthDate: p.birthDate, color: p.color, salt, codeHash: await hash(salt, p.code),
    parentName: p.parentName.trim(), parentEmail: p.parentEmail.trim(), voiceOk: p.voiceOk, consentAt: Date.now(), lives: 1, level: 0, best: 0,
  }
  set({ riders: [...state.riders, rider], meId: rider.id })
  botSend(rider.id, `היי ${rider.username}, אני חישוק, הבוט של טבע בייק. קיבלת חיים אחד מתנה, כדי שתכיר את המשחק. חיים נוספים מרוויחים בטריקים אמיתיים.`)
}
export async function login(id: string, code: string): Promise<boolean> {
  const r = state.riders.find(x => x.id === id)
  if (!r || (await hash(r.salt, code)) !== r.codeHash) return false
  set({ meId: id }); return true
}
export const logout = () => set({ meId: null })
export const setStyle = (style: Style) => set({ style })

export function say(userId: string, from: Msg['from'], text: string, read = true) {
  set({ msgs: [...state.msgs, { id: uid(), userId, from, text, at: Date.now(), read }].slice(-200) })
}
export const botSend = (userId: string, text: string) => say(userId, 'bot', text, false)
export function markRead(userId: string) {
  if (state.msgs.some(m => m.userId === userId && !m.read)) set({ msgs: state.msgs.map(m => m.userId === userId ? { ...m, read: true } : m) })
}

const patch = (id: string, f: (r: Rider) => Partial<Rider>) => state.riders.map(r => r.id === id ? { ...r, ...f(r) } : r)
/** מוריד חיים אחד. מחזיר false אם אין. */
export function spendLife(id: string): boolean {
  const r = state.riders.find(x => x.id === id)
  if (!r || r.lives < 1) return false
  set({ riders: patch(id, x => ({ lives: x.lives - 1 })) }); return true
}
export const saveRun = (id: string, meters: number, won: number | null) =>
  set({ riders: patch(id, r => ({ best: Math.max(r.best, meters), level: won === null ? r.level : Math.max(r.level, won + 1) })) })

export async function submitClip(p: { userId: string; trick: TrickId; claimed: number; challenge: string; seconds: number }, video: Blob) {
  const clip: Clip = { ...p, id: uid(), points: pointsFor(p.trick, p.claimed), status: 'pending', at: Date.now() }
  await videos.put(clip.id, video)
  set({ clips: [...state.clips, clip] })
}
/** החלטת מדריך. הסרטון נמחק בכל מקרה; נשארת רק התוצאה. */
export async function decide(id: string, ok: boolean, amount: number, trickName: string, note = '') {
  const c = state.clips.find(x => x.id === id)
  if (!c || c.status !== 'pending') return
  const points = ok ? pointsFor(c.trick, amount) : 0
  set({
    clips: state.clips.map(x => x.id === id ? { ...x, status: ok ? 'approved' : 'rejected', approved: ok ? amount : undefined, points, note } : x),
    riders: ok ? patch(c.userId, r => ({ lives: r.lives + 1 })) : state.riders,
  })
  await videos.del(id)
  botSend(c.userId, ok
    ? `המדריך אישר לך ${trickName}! קיבלת ${points} נקודות ועוד חיים אחד למשחק.`
    : `המדריך ראה את ה${trickName} שלך, והפעם זה לא אושר.${note ? ` הסיבה: ${note}.` : ''} נסה לצלם שוב.`)
}
/** מוחק את הרוכב, את הסרטונים ואת ההודעות שלו מהמכשיר. */
export async function removeRider(id: string) {
  await Promise.all(state.clips.filter(c => c.userId === id).map(c => videos.del(c.id)))
  set({ riders: state.riders.filter(r => r.id !== id), clips: state.clips.filter(c => c.userId !== id), msgs: state.msgs.filter(m => m.userId !== id), meId: null })
}

// ── סרטונים: IndexedDB במכשיר, ואם אין — בזיכרון עד סגירת הדף ──
const mem = new Map<string, Blob>()
function idb<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((ok, no) => {
    const o = indexedDB.open('tb_tricks_pilot', 1)
    o.onupgradeneeded = () => o.result.createObjectStore('v')
    o.onerror = () => no(o.error)
    o.onsuccess = () => {
      const tx = o.result.transaction('v', mode); const q = f(tx.objectStore('v'))
      tx.oncomplete = () => { ok(q.result); o.result.close() }
      tx.onerror = tx.onabort = () => { no(tx.error); o.result.close() }
    }
  })
}
export const videos = {
  async put(id: string, b: Blob) { try { await idb('readwrite', s => s.put(b, id)) } catch { mem.set(id, b) } },
  async get(id: string): Promise<Blob | null> { try { return mem.get(id) ?? (await idb('readonly', s => s.get(id) as IDBRequest<Blob | undefined>)) ?? null } catch { return null } },
  async del(id: string) { mem.delete(id); try { await idb('readwrite', s => s.delete(id)) } catch { /* לא נשמר */ } },
}
