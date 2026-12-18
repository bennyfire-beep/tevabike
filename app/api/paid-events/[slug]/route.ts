import { NextResponse } from 'next/server'
import { getPaidEvent } from '@/lib/paid-events'

// Public prices of a paid event (for promo cards such as the home page).
// Title and prices only: the WhatsApp group link is never returned here.

export const dynamic = 'force-dynamic'

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const ev = await getPaidEvent(slug)
  if (!ev) return NextResponse.json({ error: 'not found' }, { status: 404 })
  return NextResponse.json(
    { title: ev.title, prices: ev.prices },
    { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' } }
  )
}
