// The public tools for AI assistants: what Teva Bike offers, signing up for a
// class, and buying from the shop. Used by the open connection (app/api/mcp)
// and by Tal's personal one (app/api/team-sync/[key]).
import { createHash } from 'crypto'
import { adminDb } from '@/lib/admin-api'
import { BIRIYA_BRANCH, MISGAV_ADULT_SESSIONS, TRACKS, TRACK_DAYS, trackDays } from '@/lib/club-catalog'
import { payPath } from '@/lib/payment-links'
import { HELP_CONTACT, replay, type StepId } from '@/lib/register-bot'
import { publicOnly } from '@/lib/not-public'
import { registerFromAnswers } from '@/lib/register-bot-server'
import { SHOP_TOOLS, orderAccessories, orderClothing, shopCatalog } from '@/lib/mcp-shop'
import { fetchActivities } from '@/lib/site-content'
import { siteKnowledgeForQuery } from '@/lib/site-knowledge'
import { SITE_URL, classesText, morzineText } from '@/lib/site-public'
import { throttle } from '@/lib/throttle'

// Assistants call from shared addresses, so this is looser than the chat's.
const tooManySignups = throttle(20, 10 * 60_000)

const list = (items: readonly { value: string; text: string }[]) => items.map((i) => `${i.value}=${i.text}`).join(', ')

export const PUBLIC_TOOLS = [
  {
    name: 'search_teva_bike',
    title: 'חיפוש בטבע בייק',
    description:
      'Find mountain bike classes, guided rides, shuttle days, trips in Israel and abroad (Morzine, for teens and for adults), camps and events of Teva Bike, a club in northern Israel. ' +
      'Returns current schedules, prices and links in Hebrew. Quote only prices and dates that appear in the result.',
    inputSchema: {
      type: 'object',
      properties: { query: { type: 'string', maxLength: 300, description: 'What the person is looking for, in Hebrew if possible, e.g. "חוג ילדים במשגב" or "מורזין".' } },
      required: ['query'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'register_for_class',
    title: 'הרשמה לחוג',
    description:
      'Register a person for a weekly Teva Bike class (not for trips or events). Creates a real registration and returns a payment link when the class is paid online. ' +
      'Before calling: show the person all the details and the price, have them read the terms at ' + `${SITE_URL}/terms` + ', and get their explicit approval. ' +
      'Never invent a detail. Never ask for card details: only the person pays, on the linked page. For a child, a parent must register.',
    inputSchema: {
      type: 'object',
      properties: {
        type: { type: 'string', enum: ['kids', 'adults'] },
        child_name: { type: 'string', description: 'kids only: full name of the child' },
        child_age: { type: 'integer', minimum: 4, maximum: 18, description: 'kids only' },
        branch: { type: 'string', enum: ['משגב', 'ביריה', 'פרוד-אמירים', 'צורית-גילון', 'אחר'], description: 'adults: משגב or אחר.' },
        track: { type: 'string', enum: TRACKS.map((t) => t.value), description: `kids in משגב or ביריה only: ${list(TRACKS.map((t) => ({ value: t.value, text: `₪${t.price} a month` })))}` },
        day: { type: 'string', enum: [...TRACK_DAYS, ...trackDays(BIRIYA_BRANCH)].map((d) => d.value), description: `once_weekly only. משגב: ${list(TRACK_DAYS.map((d) => ({ value: d.value, text: d.label })))}. ביריה: ${list(trackDays(BIRIYA_BRANCH).map((d) => ({ value: d.value, text: d.label })))}` },
        session: { type: 'string', enum: MISGAV_ADULT_SESSIONS.map((s) => String(s.dayIndex)), description: `adults in משגב only: ${list(MISGAV_ADULT_SESSIONS.map((s) => ({ value: String(s.dayIndex), text: `${s.day} ${s.type} ${s.time}` })))}` },
        city: { type: 'string', description: 'Town of residence' },
        full_name: { type: 'string', description: 'First and last name of the parent, or of the adult rider' },
        phone: { type: 'string', description: 'Israeli mobile, e.g. 052-1234567' },
        email: { type: 'string', description: 'For the invoice' },
        notes: { type: 'string', description: 'Optional: health, allergies, riding experience' },
        whatsapp_updates: { type: 'boolean', description: 'Only true if the person asked for marketing updates on WhatsApp' },
        terms_accepted: { type: 'boolean', description: 'True only after the person said they read and accept the terms' },
      },
      required: ['type', 'branch', 'city', 'full_name', 'phone', 'email', 'terms_accepted'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  ...SHOP_TOOLS,
]

const text = (t: string, isError = false) => ({ content: [{ type: 'text', text: t }], isError })

async function search(args: Record<string, unknown>) {
  const query = String(args.query ?? '').trim().slice(0, 300)
  if (!query) return text('query is required', true)
  const db = adminDb()
  const [activities, pages] = db
    ? await Promise.all([fetchActivities(db), siteKnowledgeForQuery(db, query, { waitForRefresh: true, publicOnly: true })])
    : [[], '']
  const today = new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', dateStyle: 'long' }).format(new Date())
  return text(publicOnly([`היום ${today}. פעילות שתאריכה עבר כבר לא פתוחה.`, `חוגים שבועיים:\n${classesText()}`, `מורזין:\n${morzineText()}`, ...activities, pages, `לשאלות: ${HELP_CONTACT}`].filter(Boolean).join('\n\n')))
}

async function register(args: Record<string, unknown>, ip: string) {
  if (args.terms_accepted !== true) return text(`The person must read and accept the terms first: ${SITE_URL}/terms`, true)
  const str = (k: string) => (typeof args[k] === 'string' || typeof args[k] === 'number' ? String(args[k]) : undefined)
  const raw: Partial<Record<StepId, string>> = {
    type: str('type'), child_name: str('child_name'), child_age: str('child_age'), branch: str('branch'),
    track: str('track'), day: str('day'), session: str('session'), city: str('city'),
    full_name: str('full_name'), phone: str('phone'), email: str('email'), notes: str('notes') ?? '',
    optin: args.whatsapp_updates === true ? 'yes' : 'no', terms: 'yes', confirm: 'yes',
  }
  const r = replay(raw)
  if (!r.ok) return text(`Not registered. Field "${r.field}": ${r.error}`, true)
  if (tooManySignups(ip)) return text(`Too many registrations right now. Contact: ${HELP_CONTACT}`, true)
  const db = adminDb()
  if (!db) return text(`Registration is unavailable. Contact: ${HELP_CONTACT}`, true)

  // The same details on the same day are the same registration, so a retry by
  // the assistant does not register twice.
  const h = createHash('sha256').update(JSON.stringify([r.answers, new Date().toISOString().slice(0, 10)])).digest('hex')
  const id = `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`
  const saved = await registerFromAnswers(db, id, r.answers, { source: 'ai_assistant' })
  if (!saved.ok) return text(saved.error, true)
  if (saved.payCode)
    return text(`ההרשמה נקלטה: ${saved.label}.\nלתשלום החודש הראשון, ₪${saved.amount}, באשראי: ${SITE_URL}${payPath(saved.payCode)}\nהאדם עצמו צריך לפתוח את הקישור ולשלם. הצוות ישבץ לקבוצה ויעדכן.`)
  return text(`ההרשמה נקלטה: ${saved.label}. לא בוצע חיוב. הצוות ייצור קשר לתיאום ולתשלום.`)
}

/** Resolves to null for a tool that is not public. */
export async function callPublicTool(name: unknown, args: Record<string, unknown>, ip: string) {
  switch (name) {
    case 'search_teva_bike': return search(args)
    case 'register_for_class': return register(args, ip)
    case 'shop_catalog': return text(await shopCatalog())
    case 'order_clothing': return order(await orderClothing(args, ip))
    case 'order_accessories': return order(await orderAccessories(args, ip))
    default: return null
  }
}
const order = (r: { ok: boolean; text: string }) => text(r.text, !r.ok)
