import { NextRequest, NextResponse } from 'next/server'
import { adminDb } from '@/lib/admin-api'
import { suggestWhatsAppReply } from '@/lib/gemini'
import { isPrivateTopic, publicOnly } from '@/lib/not-public'
import { HELP_CONTACT } from '@/lib/register-bot'
import { fetchDynamicSiteContent } from '@/lib/site-content'
import { clientIp, throttle } from '@/lib/throttle'
import { WHATSAPP_KNOWLEDGE_BASE } from '@/lib/whatsapp-knowledge'

// ============================================================
// נתיב: app/api/register-bot/ask/route.ts
// שאלה חופשית באמצע ההרשמה. אותו מוח של בוט הוואטסאפ, אותו כלל: מה שלא ידוע
// בוודאות לא עונים, מפנים לבן אדם. רק השאלה עצמה נשלחת למודל, בלי פרטי הנרשם.
// ============================================================

export const dynamic = 'force-dynamic'
export const maxDuration = 30

const MAX_QUESTION = 300
// The AI quota is shared with the WhatsApp bot, so one visitor must not drain it.
const tooMany = throttle(8, 10 * 60_000)

const UNSURE = `על זה אני לא יודע לענות בוודאות. אפשר לשאול את ${HELP_CONTACT}.`

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null)
  const question = String(body?.question ?? '').trim().slice(0, MAX_QUESTION)
  if (!question) return NextResponse.json({ error: 'חסרה שאלה' }, { status: 400 })

  if (isPrivateTopic(question)) return NextResponse.json({ answer: UNSURE })

  if (tooMany(clientIp(req))) return NextResponse.json({ answer: `שאלתם הרבה 🙂 להמשך שאלות: ${HELP_CONTACT}.` })

  try {
    const db = adminDb()
    const live = db ? await fetchDynamicSiteContent(db, question, { publicOnly: true }) : ''
    const s = await suggestWhatsAppReply([{ direction: 'inbound', body: question }], publicOnly(WHATSAPP_KNOWLEDGE_BASE), live)
    // WhatsApp's *bold* marks mean nothing in the chat window.
    return NextResponse.json({ answer: s.unsure ? UNSURE : s.text.replace(/\*([^*\n]+)\*/g, '$1') })
  } catch (e) {
    console.error('[register-bot/ask] failed:', (e as Error).message)
    return NextResponse.json({ answer: UNSURE })
  }
}
