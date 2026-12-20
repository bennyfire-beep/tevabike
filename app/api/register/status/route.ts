import { NextRequest, NextResponse } from 'next/server'
import { clubStateByToken } from '@/lib/club-payment-server'

// ============================================================
// נתיב: app/api/register/status/route.ts
// Polled by /register/paid while iCredit's IPN is still on its way.
// ============================================================

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const s = await clubStateByToken(req.nextUrl.searchParams.get('token'))
  return NextResponse.json(s, { headers: { 'Cache-Control': 'no-store' } })
}
