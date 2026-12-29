// Reading, saving and sending for lib/activity-updates.ts. Server only.
//
// Everything works from the difference between what the site shows and what each
// person already received (activity_deliveries), so a run that stops in the middle,
// or a day that reached the mail limit, is simply finished by the next one.
import type { AdminDb } from '@/lib/admin-api'
import { changesFor, syncVersions, updateMail, welcomeMail, type Change, type Delivery, type Mail, type Version } from '@/lib/activity-updates'
import { INVITE_FROM, type FeedName } from '@/lib/calendar-feed'
import { readCalendarState } from '@/lib/calendar-read'
import { todayInIsrael } from '@/lib/ride-sessions'

const SITE = 'https://www.tevabike.com'
/** Resend's free plan allows 100 mails a day for the whole site. The rest wait for the next run. */
const MAX_MAILS_PER_RUN = 70

/** Only the live site writes to people. A preview shows everything and sends nothing. */
export const isLive = () => process.env.VERCEL_ENV === 'production'

export type Subscriber = { id: string; email: string; audience: FeedName; token: string; confirmed_at: string | null; unsubscribed_at: string | null; asked_at: string }
const COLUMNS = 'id, email, audience, token, confirmed_at, unsubscribed_at, asked_at'

export const manageUrl = (s: Pick<Subscriber, 'token'>) => `${SITE}/calendar/updates?key=${s.token}`

function must<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message)
  return r.data
}

async function readVersions(db: AdminDb): Promise<Version[]> {
  return (must(await db.from('activity_versions').select('uid, sequence, data, cancelled, closed')) ?? []) as Version[]
}

/** Brings the announced activities up to the site. Null when the calendar could not be read in full. */
export async function refresh(db: AdminDb) {
  const today = todayInIsrael()
  const { events, complete } = await readCalendarState(today)
  if (!complete) return null
  const known = await readVersions(db)
  const { changed, missing } = syncVersions(events, known, today)
  if (changed.length) must(await db.from('activity_versions').upsert(changed.map((v) => ({ ...v, changed_at: new Date().toISOString() }))))
  const versions = new Map([...known, ...changed].map((v) => [v.uid, v]))
  return { today, versions: [...versions.values()], missing }
}

async function send(to: Subscriber, mail: Mail, key: string): Promise<'sent' | 'failed' | 'limit'> {
  const apiKey = process.env.RESEND_API_KEY
  if (!isLive() || !apiKey) return 'failed'
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    // The same mail asked for twice within a day goes out once.
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': key },
    body: JSON.stringify({
      from: `טבע בייק <${INVITE_FROM}>`, to: [to.email], reply_to: 'bennyfire@gmail.com', ...mail,
      headers: {
        'List-Unsubscribe': `<${SITE}/api/activity-updates?key=${to.token}&stop=1>`,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
    }),
  }).catch(() => null)
  if (res?.ok) return 'sent'
  console.error('[activity-updates] mail failed:', res?.status, await res?.text().catch(() => ''))
  return res?.status === 429 ? 'limit' : 'failed'
}

const sendKey = (s: Subscriber, changes: Change[]) => `activity-${s.id}-${changes.map((c) => `${c.version.uid}.${c.version.sequence}`).join('-')}`.slice(0, 250)

async function saveDeliveries(db: AdminDb, s: Subscriber, changes: Change[]) {
  must(await db.from('activity_deliveries').upsert(changes.map((c) => ({
    subscriber_id: s.id, uid: c.version.uid, sequence: c.version.sequence, data: c.version.data, sent_at: new Date().toISOString(),
  }))))
}

type Loaded = { subscriber: Subscriber; changes: Change[] }

async function waiting(db: AdminDb, versions: Version[], today: string): Promise<Loaded[]> {
  const out: Loaded[] = []
  // By pages: Supabase returns at most 1,000 rows at a time.
  for (let from = 0; ; from += 200) {
    const people = (must(await db.from('activity_subscribers').select(COLUMNS)
      .not('confirmed_at', 'is', null).is('unsubscribed_at', null).order('created_at').range(from, from + 199)) ?? []) as Subscriber[]
    if (people.length === 0) return out
    const coming = versions.filter((v) => (v.data.end_date ?? v.data.start_date) >= today).map((v) => v.uid)
    const sent = new Map<string, Delivery[]>()
    for (let at = 0; coming.length; at += 1000) {
      const rows = (must(await db.from('activity_deliveries').select('subscriber_id, uid, sequence, data')
        .in('subscriber_id', people.map((p) => p.id)).in('uid', coming).order('subscriber_id').order('uid').range(at, at + 999)) ?? []) as (Delivery & { subscriber_id: string })[]
      for (const d of rows) sent.set(d.subscriber_id, [...(sent.get(d.subscriber_id) ?? []), d])
      if (rows.length < 1000) break
    }
    for (const subscriber of people) {
      const changes = changesFor(subscriber.audience, versions, sent.get(subscriber.id) ?? [], today)
      if (changes.length) out.push({ subscriber, changes })
    }
  }
}

/** Sends to everyone whose calendar is behind. */
export async function sendUpdates(db: AdminDb) {
  const state = await refresh(db)
  if (!state) return null
  const queue = await waiting(db, state.versions, state.today)
  let sent = 0
  for (const { subscriber, changes } of queue.slice(0, MAX_MAILS_PER_RUN)) {
    const result = await send(subscriber, updateMail(changes, subscriber.email, manageUrl(subscriber)), sendKey(subscriber, changes))
    if (result === 'limit') break
    if (result === 'sent') { await saveDeliveries(db, subscriber, changes); sent++ }
    await new Promise((r) => setTimeout(r, 120)) // Resend: ten a second
  }
  return { sent, left: queue.length - sent }
}

/** For the calendar's admin page: how many get updates, what waits, and what left the site. */
export async function overview(db: AdminDb) {
  const state = await refresh(db)
  if (!state) return null
  const { count, error } = await db.from('activity_subscribers').select('id', { count: 'exact', head: true }).not('confirmed_at', 'is', null).is('unsubscribed_at', null)
  if (error) throw new Error(error.message)
  const queue = await waiting(db, state.versions, state.today)
  const lines = new Map<string, { title: string; kind: Change['kind']; people: number }>()
  for (const { changes } of queue) for (const c of changes) {
    const k = `${c.kind}-${c.version.uid}`
    const line = lines.get(k) ?? { title: c.version.data.title, kind: c.kind, people: 0 }
    lines.set(k, { ...line, people: line.people + 1 })
  }
  return {
    subscribers: count ?? 0, waiting: queue.length, changes: [...lines.values()],
    missing: state.missing.map((v) => ({ uid: v.uid, title: v.data.title, start_date: v.data.start_date, end_date: v.data.end_date })),
  }
}

/** An announced activity that left the site: cancelled for everyone, or only closed for registration. */
export async function settleMissing(db: AdminDb, uid: string, cancelled: boolean) {
  const state = await refresh(db)
  const v = state?.missing.find((m) => m.uid === uid)
  if (!v) return false
  must(await db.from('activity_versions').update(cancelled ? { cancelled: true, sequence: v.sequence + 1 } : { closed: true }).eq('uid', uid))
  return true
}

// ── The person's own side ───────────────────────────────────────────────────

/** Saves the request and sends the first mail. Asking again within an hour sends nothing new. */
export async function subscribe(db: AdminDb, email: string, audience: FeedName): Promise<boolean> {
  const old = must(await db.from('activity_subscribers').select(COLUMNS).eq('email', email).maybeSingle()) as Subscriber | null
  if (old && !old.unsubscribed_at && Date.now() - Date.parse(old.asked_at) < 36e5 && old.audience === audience) return true
  if (old?.confirmed_at && !old.unsubscribed_at) {
    // Already on the list. A stranger who types the address can't change it: that is done from the mail.
    return (await send(old, welcomeMail(null, old.email, manageUrl(old)), `activity-again-${old.id}-${new Date().toISOString().slice(0, 13)}`)) === 'sent'
  }
  const asked_at = new Date().toISOString()
  const s = must(await db.from('activity_subscribers')
    .upsert({ email, audience, asked_at, confirmed_at: null, unsubscribed_at: null }, { onConflict: 'email' }).select(COLUMNS).single()) as Subscriber
  const state = await refresh(db)
  const first = state ? changesFor(audience, state.versions, [], state.today)[0] ?? null : null
  const ok = (await send(s, welcomeMail(first, s.email, manageUrl(s)), `activity-welcome-${s.id}-${asked_at}`)) === 'sent'
  if (ok && first) await saveDeliveries(db, s, [first])
  return ok
}

export async function bySecret(db: AdminDb, key: string): Promise<Subscriber | null> {
  if (!/^[0-9a-f-]{36}$/.test(key)) return null
  return must(await db.from('activity_subscribers').select(COLUMNS).eq('token', key).maybeSingle()) as Subscriber | null
}

export async function stop(db: AdminDb, s: Subscriber) {
  must(await db.from('activity_subscribers').update({ unsubscribed_at: new Date().toISOString() }).eq('id', s.id))
}

/** Confirms the address (or a new choice) and sends what is missing in the calendar right away. */
export async function confirm(db: AdminDb, s: Subscriber, audience: FeedName) {
  const confirmed_at = s.confirmed_at ?? new Date().toISOString()
  must(await db.from('activity_subscribers').update({ confirmed_at, audience, unsubscribed_at: null }).eq('id', s.id))
  const state = await refresh(db)
  if (!state) return
  const sent = (must(await db.from('activity_deliveries').select('uid, sequence, data').eq('subscriber_id', s.id)) ?? []) as Delivery[]
  const changes = changesFor(audience, state.versions, sent, state.today)
  if (changes.length === 0) return
  if (await send(s, updateMail(changes, s.email, manageUrl(s)), sendKey(s, changes)) === 'sent') await saveDeliveries(db, s, changes)
}

