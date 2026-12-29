import { NextRequest, NextResponse } from 'next/server'
import { isLive, overview, sendUpdates, settleMissing } from '@/lib/activity-updates-server'
import { adminDb, requireCoordinator } from '@/lib/admin-api'

// For /admin/coordinator/calendar: who waits for an update, and sending it now.

export const dynamic = 'force-dynamic'
export const maxDuration = 60

async function open(req: NextRequest) {
  const db = adminDb()
  if (!db) return { denied: NextResponse.json({ ok: false, error: 'השרת לא מוגדר נכון' }, { status: 500 }) }
  const denied = await requireCoordinator(req, db)
  return denied ? { denied } : { db }
}

const run = async (work: () => Promise<object | null>) => {
  try {
    const result = await work()
    return result ? NextResponse.json({ ok: true, ...result }) : NextResponse.json({ ok: false, error: 'הלוח לא נקרא במלואו. נסו שוב.' }, { status: 503 })
  } catch (e) {
    console.error('[admin/activity-updates]', e instanceof Error ? e.message : e)
    return NextResponse.json({ ok: false, error: 'משהו השתבש. נסו שוב.' }, { status: 500 })
  }
}

export async function GET(req: NextRequest) {
  const { db, denied } = await open(req)
  return db ? run(() => overview(db)) : denied
}

export async function POST(req: NextRequest) {
  const { db, denied } = await open(req)
  if (!db) return denied
  if (!isLive()) return NextResponse.json({ ok: false, error: 'זו תצוגה, לא נשלח כלום.' }, { status: 503 })
  const body = (await req.json().catch(() => ({}))) as { action?: string; uid?: string }
  if (body.action === 'send') return run(() => sendUpdates(db))
  if ((body.action === 'cancelled' || body.action === 'closed') && body.uid) {
    const { action, uid } = body
    return run(async () => ({ settled: await settleMissing(db, uid, action === 'cancelled') }))
  }
  return NextResponse.json({ ok: false, error: 'בקשה לא תקינה' }, { status: 400 })
}
