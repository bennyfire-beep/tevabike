import { NextRequest, NextResponse } from 'next/server'
import { EVENT_SLUG, TABLE } from '@/lib/sleep-ride-2027'
import { getPaidEvent, registrationStateByToken } from '@/lib/paid-events'

// Polled by /sleep-and-ride-2027/paid while iCredit's IPN is on its way.
// The WhatsApp group link is returned only for a verified payment with an invoice.

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const s = await registrationStateByToken(TABLE, req.nextUrl.searchParams.get('token'))
  if (s.state !== 'paid') return NextResponse.json({ state: s.state }, { headers: { 'Cache-Control': 'no-store' } })
  const event = await getPaidEvent(EVENT_SLUG)
  return NextResponse.json(
    { state: 'paid', groupUrl: event?.whatsapp_group_url ?? null, documentUrl: s.documentUrl, documentNumber: s.documentNumber },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}
