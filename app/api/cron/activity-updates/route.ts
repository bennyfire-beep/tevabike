import { NextRequest, NextResponse } from 'next/server'
import { sendUpdates } from '@/lib/activity-updates-server'
import { adminDb } from '@/lib/admin-api'

// Once a day (vercel.json): sends what nobody sent from /admin/coordinator/calendar,
// and goes on where the daily mail limit stopped the last run.
// Authorization: Bearer <CRON_SECRET>.

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) return NextResponse.json({ ok: false }, { status: 401 })
  const db = adminDb()
  if (!db) return NextResponse.json({ ok: false, error: 'env missing' }, { status: 500 })
  try {
    const result = await sendUpdates(db)
    return NextResponse.json({ ok: !!result, ...result }, { status: result ? 200 : 503 })
  } catch (e) {
    console.error('[cron/activity-updates]', e instanceof Error ? e.message : e)
    return NextResponse.json({ ok: false }, { status: 500 })
  }
}
