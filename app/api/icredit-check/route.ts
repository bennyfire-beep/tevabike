// PREVIEW ONLY, never merged: can this region reach iCredit at all? No token, no payment.
import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

const TARGETS = ['https://icredit.rivhit.co.il/', 'https://testicredit.rivhit.co.il/', 'https://www.rivhit.co.il/']

export async function GET() {
  const results = await Promise.all(TARGETS.map(async (url) => {
    const t = Date.now()
    try {
      const r = await fetch(url, { cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(12000) })
      return { url, ok: true, status: r.status, ms: Date.now() - t }
    } catch (e) {
      const cause = (e as { cause?: { code?: string } }).cause
      return { url, ok: false, error: cause?.code ?? (e as Error).name, ms: Date.now() - t }
    }
  }))
  return NextResponse.json({ region: process.env.VERCEL_REGION ?? null, results })
}
