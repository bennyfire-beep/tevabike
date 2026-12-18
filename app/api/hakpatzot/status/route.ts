import { NextRequest, NextResponse } from 'next/server'
import { EVENT_SLUG, hakpatzotStateByToken } from '@/lib/hakpatzot-server'
import { getPaidEvent } from '@/lib/paid-events'

// ============================================================
// נתיב: app/api/hakpatzot/status/route.ts
// Polled by the thank-you page while iCredit's IPN is still on its way.
// The WhatsApp group link is returned only once paid — never otherwise.
// ============================================================

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const s = await hakpatzotStateByToken(req.nextUrl.searchParams.get('token'))
  if (s.state !== 'paid') return NextResponse.json({ state: s.state }, { headers: { 'Cache-Control': 'no-store' } })
  const event = await getPaidEvent(EVENT_SLUG)
  return NextResponse.json(
    { state: 'paid', groupUrl: event?.whatsapp_group_url ?? null, documentUrl: s.documentUrl, documentNumber: s.documentNumber },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}
