import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { isOurPage, verifySale, type ICreditMode } from '@/lib/icredit'
import { ROOMS, TRIP_TITLE, isRoom } from '@/lib/yanuar-badarom'

// ============================================================
// נתיב: app/api/yanuar-badarom/ipn/route.ts
// IPN מ-iCredit אחרי תשלום מוצלח. ה-IPN הוא רק טענה: בודקים שהוא לעמוד
// התשלום שלנו, שהסכום תואם להרשמה, ומאמתים מול Verify של iCredit. רק אחרי
// "VERIFIED" ההרשמה מסומנת כשולמה, יחד עם מספר וקישור חשבונית המס קבלה
// שריווחית הפיקה. IPN חוזר על הרשמה ששולמה כבר לא משנה כלום.
// ============================================================

export const dynamic = 'force-dynamic'

const TABLE = 'south_trip_registrations'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const admin = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  })

async function readFields(req: NextRequest): Promise<Record<string, string>> {
  const type = req.headers.get('content-type') ?? ''
  const raw = await req.text()
  if (type.includes('application/json')) {
    try {
      const j = JSON.parse(raw) as Record<string, unknown>
      return Object.fromEntries(Object.entries(j).map(([k, v]) => [k, String(v ?? '')]))
    } catch { return {} }
  }
  return Object.fromEntries(new URLSearchParams(raw))
}

async function notifyBenny(r: { first_name: string; last_name: string; phone: string; room: string; amount: number; document_num: string | null; test: boolean }) {
  const key = process.env.RESEND_API_KEY
  if (!key) return
  const room = isRoom(r.room) ? ROOMS[r.room].label : r.room === 'test' ? 'תשלום בדיקה' : r.room
  try {
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: 'Teva Bike <leads@mail.tevabike.com>',
        to: ['bennyfire@gmail.com'],
        subject: `${r.test ? '[בדיקה] ' : ''}${TRIP_TITLE} — שולם: ${r.first_name} ${r.last_name} · ${room} · ${r.amount} ₪`,
        html: `<div dir="rtl" style="font-family:Arial,sans-serif">
          <h2 style="margin:0 0 12px">💳 תשלום התקבל: ${TRIP_TITLE}${r.test ? ' (סביבת בדיקות)' : ''}</h2>
          <p>${r.first_name} ${r.last_name} · ${r.phone}<br/>${room} · ${r.amount} ₪<br/>חשבונית מס קבלה: ${r.document_num ?? '—'}</p>
        </div>`,
      }),
    })
  } catch (e) {
    console.error('[yanuar-badarom/ipn] notification failed:', e)
  }
}

export async function POST(req: NextRequest) {
  try {
    const f = await readFields(req)
    const regId = (f.Custom1 ?? '').trim()
    const saleId = (f.SaleId ?? '').trim()
    const amount = Number(f.TransactionAmount)

    if (!UUID.test(regId) || !saleId || !Number.isFinite(amount)) {
      return NextResponse.json({ error: 'bad ipn' }, { status: 400 })
    }

    const db = admin()
    const { data: reg } = await db
      .from(TABLE)
      .select('id, status, amount, icredit_mode, first_name, last_name, phone, room')
      .eq('id', regId)
      .maybeSingle()
    if (!reg) return NextResponse.json({ error: 'unknown registration' }, { status: 404 })
    if (reg.status === 'paid') return new NextResponse('OK') // repeated IPN

    const mode = (reg.icredit_mode === 'live' ? 'live' : 'test') as ICreditMode
    if (!isOurPage(f.GroupPrivateToken ?? '', mode)) {
      console.error('[yanuar-badarom/ipn] IPN for another payment page, reg', regId)
      return NextResponse.json({ error: 'wrong page' }, { status: 403 })
    }
    if (Math.abs(amount - Number(reg.amount)) > 0.01) {
      console.error('[yanuar-badarom/ipn] amount mismatch', regId, amount, reg.amount)
      return NextResponse.json({ error: 'amount mismatch' }, { status: 409 })
    }
    if (!(await verifySale(saleId, amount, mode))) {
      console.error('[yanuar-badarom/ipn] Verify did not answer VERIFIED, reg', regId)
      return NextResponse.json({ error: 'not verified' }, { status: 402 })
    }

    const document_num = (f.DocumentNum ?? '').trim() || null
    const { error: upErr } = await db
      .from(TABLE)
      .update({
        status: 'paid',
        paid_at: new Date().toISOString(),
        paid_amount: amount,
        icredit_sale_id: saleId,
        document_num,
        document_url: (f.DocumentURL ?? '').trim() || null,
      })
      .eq('id', regId)
      .eq('status', 'pending')
    if (upErr) {
      console.error('[yanuar-badarom/ipn] update failed:', upErr)
      return NextResponse.json({ error: 'update failed' }, { status: 500 })
    }

    await notifyBenny({ ...reg, amount, document_num, test: mode === 'test' })
    return new NextResponse('OK')
  } catch (e) {
    console.error('[yanuar-badarom/ipn] error:', e)
    return NextResponse.json({ error: 'server error' }, { status: 500 })
  }
}
