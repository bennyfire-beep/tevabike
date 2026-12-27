// app/api/cron/site-knowledge-sync/route.ts — refreshes the WhatsApp bot's
// knowledge of the website (lib/site-knowledge.ts): crawls every public page
// of tevabike.com and stores its text in site_knowledge_pages. Runs daily via
// Vercel Cron (vercel.json); can also be run by hand with
// Authorization: Bearer <CRON_SECRET>. Read-only towards the site, writes
// only to site_knowledge_pages.
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { syncSiteKnowledge } from '@/lib/site-knowledge'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(req: NextRequest) {
  // Fail closed, same as the other cron routes: no CRON_SECRET means nobody gets in.
  const secret = process.env.CRON_SECRET
  if (!secret) {
    console.error('[site-knowledge-sync] CRON_SECRET is not set — refusing to run.')
    return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 })
  }
  if (req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 })
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return NextResponse.json({ ok: false, error: 'env missing' }, { status: 500 })
  const admin = createClient(url, key, { auth: { persistSession: false } })

  const result = await syncSiteKnowledge(admin)
  // Vercel shows a cron's log, not its response, so say here why it failed.
  if (!result.ok) console.error('[site-knowledge-sync] failed:', result.error)
  return NextResponse.json(result, { status: result.ok ? 200 : 500 })
}
