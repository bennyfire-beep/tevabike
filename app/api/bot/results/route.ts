import { NextResponse } from 'next/server'
import { readResults } from '@/lib/bot/results'

// ============================================================
// נתיב: app/api/bot/results/route.ts
// תוצאות ודירוגים בעולם, ממקור פתוח בלבד. ראו lib/bot/results.ts.
// ============================================================

export const revalidate = 21600
export const maxDuration = 30

export async function GET() {
  return NextResponse.json({ results: await readResults() })
}
