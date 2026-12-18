import { NextRequest, NextResponse } from 'next/server'
import { EVENT_SLUG } from '@/lib/darom-2027'
import { getPaidEvent, registrationStateByToken } from '@/lib/paid-events'

// ============================================================
// נתיב: app/api/darom-2027/status/route.ts
// Polled by the thank-you page while iCredit's IPN is still on its way.
// The WhatsApp group link is returned only for a registration that is paid
// (verified with iCredit) and has an invoice — never otherwise.
// ============================================================

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const s = await registrationStateByToken('darom_2027_registrations', req.nextUrl.searchParams.get('token'))
  if (s.state !== 'paid') return NextResponse.json({ state: s.state }, { headers: { 'Cache-Control': 'no-store' } })
  const event = await getPaidEvent(EVENT_SLUG)
  return NextResponse.json(
    { state: 'paid', groupUrl: event?.whatsapp_group_url ?? null, documentUrl: s.documentUrl, documentNumber: s.documentNumber },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}
