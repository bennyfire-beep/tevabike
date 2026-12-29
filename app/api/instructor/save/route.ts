import { NextRequest, NextResponse } from 'next/server'
import { resolveCaller } from '@/lib/instructor-identity'
import { saveAttendanceAndPay, type SaveSession, type SaveRider } from '@/lib/attendance'

// Attendance save for the instructor mobile page. The caller must be a signed-in
// staff member: attendance is what lessons are priced from. Any role will do,
// since instructors cover for one another.

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const auth = await resolveCaller(req.headers.get('authorization'))
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status })
  const { db } = auth.identity

  let body: { session?: SaveSession; riders?: SaveRider[]; attendance?: Record<string, boolean> }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const { session, riders, attendance } = body
  if (!session?.id || !Array.isArray(riders)) {
    return NextResponse.json({ error: 'Missing session or riders' }, { status: 400 })
  }

  const res = await saveAttendanceAndPay(session, riders, attendance ?? {}, db)
  if (res.error) return NextResponse.json({ error: res.error }, { status: 500 })

  // Only the present count is returned — pay stays server-side.
  return NextResponse.json({ presentCount: res.presentCount })
}
