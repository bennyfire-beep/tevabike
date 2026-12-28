import { NextRequest, NextResponse } from 'next/server'
import { adminDb, requireCoordinator } from '@/lib/admin-api'
import { isBenny } from '@/lib/salary-access'
import { SITE_URL } from '@/lib/site-public'
import { createKey, createTask, decide, isUuid, listTasks, mayConnect, members, updateTask } from '@/lib/team-sync/server'

// ============================================================
// נתיב: app/api/admin/team-tasks/route.ts
// לוח המשימות של הצוות והחיבורים האישיים ל-AI. רק רכז/אדמין מחובר.
// GET  → משימות, צוות וחיבורים פעילים
// POST → { action: 'create' | 'update' | 'decide' | 'new_key' | 'revoke_key', ... }
// ============================================================

export const dynamic = 'force-dynamic'

const fail = (error: string, status: number) => NextResponse.json({ ok: false, error }, { status })

async function handle(req: NextRequest, run: (db: NonNullable<ReturnType<typeof adminDb>>, me: { id: string; benny: boolean }) => Promise<Response>) {
  const db = adminDb()
  if (!db) return fail('server_misconfigured', 500)
  const denied = await requireCoordinator(req, db)
  if (denied) return denied
  const { data } = await db.auth.getUser((req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim())
  if (!data?.user) return fail('ההזדהות נכשלה, התחבר מחדש', 401)
  try {
    return await run(db, { id: data.user.id, benny: isBenny(data.user.email) })
  } catch (e) {
    console.error('[team-tasks] failed:', (e as Error).message)
    return fail('הפעולה נכשלה. נסו שוב.', 500)
  }
}

export const GET = (req: NextRequest) => handle(req, async (db, me) => {
  const team = await members(db)
  // Benny sees every connection, others only their own.
  let q = db.from('staff_ai_keys').select('id, user_id, created_at, last_used_at').is('revoked_at', null).order('created_at')
  if (!me.benny) q = q.eq('user_id', me.id)
  const [tasks, { data: keys, error }] = await Promise.all([listTasks(db, team), q])
  if (error) throw new Error(error.message)
  return NextResponse.json({
    ok: true, tasks, team, benny: me.benny, may_connect: mayConnect(me.id),
    keys: keys.map(({ user_id, ...k }) => ({ ...k, owner: team.find((m) => m.id === user_id)?.name ?? '' })),
  }, { headers: { 'Cache-Control': 'no-store' } })
})

export const POST = (req: NextRequest) => handle(req, async (db, me) => {
  const body = await req.json().catch(() => null)
  if (!body || typeof body !== 'object') return fail('בקשה לא תקינה', 400)
  const actor = { id: me.id, viaAi: false }
  const send = (r: { ok: boolean }) => NextResponse.json(r, { status: r.ok ? 200 : 400 })

  switch (body.action) {
    case 'create': return send(await createTask(db, actor, await members(db), body))
    case 'update': return send(await updateTask(db, actor, body.id, body))
    case 'decide':
      if (!me.benny) return fail('רק בני יכול לאשר', 403)
      if (typeof body.approve !== 'boolean') return fail('בקשה לא תקינה', 400)
      return send(await decide(db, body.id, body.approve))
    case 'new_key':
      if (!mayConnect(me.id)) return fail('החיבור האישי פתוח רק לטל. לשאר יש את החיבור הפתוח של האתר', 403)
      return NextResponse.json({ ok: true, url: `${SITE_URL}/api/team-sync/${await createKey(db, me.id)}` }, { headers: { 'Cache-Control': 'no-store' } })
    case 'revoke_key': {
      if (!isUuid(body.id)) return fail('מזהה לא תקין', 400)
      let q = db.from('staff_ai_keys').update({ revoked_at: new Date().toISOString() }).eq('id', body.id).is('revoked_at', null)
      if (!me.benny) q = q.eq('user_id', me.id)
      const { data, error } = await q.select('id')
      if (error) throw new Error(error.message)
      return data.length ? NextResponse.json({ ok: true }) : fail('החיבור כבר נותק', 409)
    }
    default: return fail('בקשה לא תקינה', 400)
  }
})
