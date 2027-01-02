// The task board and the personal AI keys, server side (service role).
// Every caller here was already identified: by login or by a personal key.
import { createHash, randomBytes } from 'crypto'
import type { AdminDb } from '@/lib/admin-api'
import { primaryRow } from '@/lib/roles'
import type { Caller } from '@/lib/whatsapp-server'
import { STATUSES, type Member, type Task, type TaskNote, type TaskStatus } from '@/lib/team-sync/tasks'

export type Actor = { id: string; viaAi: boolean }
type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const COLUMNS = 'id, created_at, updated_at, title, details, status, due_date, assignee_id, created_by, approval, team_task_notes(created_at, author_id, via_ai, body)'
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const bad = (error: string) => ({ ok: false as const, error })

// Only Tal has a personal connection. Everyone else uses the open one, app/api/mcp.
const CONNECTED = ['9f942d4e-898a-457f-96bb-44bae5488015']
export const mayConnect = (userId: string) => CONNECTED.includes(userId)

export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v)

function validDate(v: string) {
  const d = new Date(`${v}T00:00:00Z`)
  return /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v
}

function check(error: { message: string } | null) {
  if (error) throw new Error(error.message)
}

/** The people who can hold a task: everyone with a coordinator or admin job. */
export async function members(db: AdminDb): Promise<Member[]> {
  const { data, error } = await db.from('admin_roles').select('user_id, name').in('role', ['coordinator', 'admin']).not('user_id', 'is', null)
  check(error)
  return [...new Map((data ?? []).map((r) => [r.user_id as string, { id: r.user_id as string, name: (r.name as string) || 'ללא שם' }])).values()]
}

/** Open tasks, plus those finished in the last two weeks. */
export async function listTasks(db: AdminDb, team: Member[]): Promise<Task[]> {
  const since = new Date(Date.now() - 14 * 86_400_000).toISOString()
  const { data, error } = await db.from('team_tasks').select(COLUMNS)
    .or(`status.neq.done,updated_at.gte.${since}`)
    .order('due_date', { ascending: true, nullsFirst: false }).order('created_at').limit(300)
  check(error)
  const name = (id: string | null) => team.find((m) => m.id === id)?.name ?? ''
  return (data ?? []).map(({ team_task_notes, created_by, ...t }) => ({
    ...t,
    assignee: name(t.assignee_id),
    created_by_name: name(created_by),
    notes: (team_task_notes as Array<{ created_at: string; author_id: string; via_ai: boolean; body: string }>)
      .map((n): TaskNote => ({ created_at: n.created_at, author: name(n.author_id), via_ai: n.via_ai, body: n.body }))
      .sort((a, b) => a.created_at.localeCompare(b.created_at)),
  })) as Task[]
}

export async function createTask(db: AdminDb, actor: Actor, team: Member[], input: Record<string, unknown>, approval: 'none' | 'pending' = 'none'): Promise<Result<{ id: string }>> {
  const title = str(input.title, 200)
  if (!title) return bad('חסרה כותרת למשימה')
  const due = str(input.due_date, 20)
  if (due && !validDate(due)) return bad('תאריך לא תקין. הפורמט: YYYY-MM-DD')
  const assignee = str(input.assignee_id, 40)
  if (assignee && !team.some((m) => m.id === assignee)) return bad('האחראי לא נמצא בצוות')
  const { data, error } = await db.from('team_tasks')
    .insert({ title, details: str(input.details, 4000), due_date: due || null, assignee_id: assignee || null, created_by: actor.id, approval })
    .select('id').single()
  check(error)
  return { ok: true, id: data!.id }
}

export async function updateTask(db: AdminDb, actor: Actor, id: unknown, input: { status?: unknown; note?: unknown }): Promise<Result> {
  if (!isUuid(id)) return bad('מזהה משימה לא תקין')
  const note = str(input.note, 1000)
  const status = input.status
  if (status !== undefined && !(typeof status === 'string' && Object.hasOwn(STATUSES, status))) return bad('סטטוס לא תקין')
  if (status === undefined && !note) return bad('אין מה לעדכן')

  let q = db.from('team_tasks')
    .update({ updated_at: new Date().toISOString(), ...(status !== undefined && { status: status as TaskStatus }) }).eq('id', id)
  // A request cannot move on before Benny decided. Notes on it are fine.
  if (status !== undefined) q = q.neq('approval', 'pending')
  const { data, error } = await q.select('id')
  check(error)
  if (!data?.length) return bad('המשימה לא נמצאה, או שהיא עדיין ממתינה לאישור של בני')
  if (note) check((await db.from('team_task_notes').insert({ task_id: id, author_id: actor.id, via_ai: actor.viaAi, body: note })).error)
  return { ok: true }
}

/** Only for Benny: the caller checks that. */
export async function decide(db: AdminDb, id: unknown, approve: boolean): Promise<Result> {
  if (!isUuid(id)) return bad('מזהה משימה לא תקין')
  const now = new Date().toISOString()
  const { data, error } = await db.from('team_tasks')
    .update({ approval: approve ? 'approved' : 'rejected', decided_at: now, updated_at: now, ...(!approve && { status: 'done' }) })
    .eq('id', id).eq('approval', 'pending').select('id')
  check(error)
  return data?.length ? { ok: true } : bad('הבקשה כבר טופלה')
}

const hash = (key: string) => createHash('sha256').update(key).digest('hex')

/** A new key replaces the person's earlier ones. It is shown once. */
export async function createKey(db: AdminDb, userId: string) {
  const key = randomBytes(32).toString('base64url')
  check((await db.from('staff_ai_keys').update({ revoked_at: new Date().toISOString() }).eq('user_id', userId).is('revoked_at', null)).error)
  check((await db.from('staff_ai_keys').insert({ user_id: userId, key_hash: hash(key) })).error)
  return key
}

/** The person behind a key, or null when it is unknown, revoked, or they left. */
export async function personForKey(db: AdminDb, key: string): Promise<{ me: Member; team: Member[]; caller: Caller } | null> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(key)) return null
  const { data, error } = await db.from('staff_ai_keys').select('id, user_id').eq('key_hash', hash(key)).is('revoked_at', null).maybeSingle()
  check(error)
  if (!data || !mayConnect(data.user_id)) return null
  const team = await members(db)
  const me = team.find((m) => m.id === data.user_id)
  if (!me) return null
  // The same identity the WhatsApp screen works with: login email and strongest role.
  const [{ data: login, error: loginError }, { data: rows, error: rolesError }] = await Promise.all([
    db.auth.admin.getUserById(me.id),
    db.from('admin_roles').select('role, name').eq('user_id', me.id).in('role', ['coordinator', 'admin']),
  ])
  check(loginError)
  check(rolesError)
  const row = primaryRow((rows ?? []) as Array<{ role: 'admin' | 'coordinator'; name: string }>)
  if (!login?.user?.email || !row) return null
  const caller: Caller = { userId: me.id, email: login.user.email.toLowerCase(), name: me.name, role: row.role }
  await db.from('staff_ai_keys').update({ last_used_at: new Date().toISOString() }).eq('id', data.id)
  return { me, team, caller }
}
