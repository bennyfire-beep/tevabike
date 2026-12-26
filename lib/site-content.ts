import type { SupabaseClient } from '@supabase/supabase-js'
import {
  SESSIONS, isPast, SUBSCRIPTION_PRICE, TRIPS_PER_MONTH, MEMBER_PRICE, RENTAL_PRICE,
} from '@/lib/ride-sessions'
import { siteKnowledgeForQuery } from '@/lib/site-knowledge'
import { TRIP_TITLE, TRIP_DATES, EVENT_SLUG as DAROM_SLUG, MIN_RIDERS as DAROM_MIN_RIDERS } from '@/lib/darom-2027'
import { YOUTH_OPTION_LIST, YOUTH_SLUG } from '@/lib/morzine-youth'

// ─────────────────────────────────────────────────────────────────────────────
// The dynamic half of the WhatsApp reply-suggestion context: prices/dates that
// change often enough that baking them into lib/whatsapp-knowledge.ts would go
// stale. Three different sources, because that's genuinely where each fact
// lives today:
//   - trips and workshops ARE real tables (`trips`, `workshops` +
//     `workshop_sessions` — see app/api/trip/[slug]/route.ts for the trips
//     pattern this mirrors), so those are normal queries.
//   - groups (kids/adults classes) is also a real table, queried for live
//     schedule/active-status only — pricing stays in
//     lib/whatsapp-knowledge.ts and is intentionally NOT repeated here, so
//     there's one place to update it and no risk of two numbers disagreeing.
//   - the shop catalog has no database table (it's a plain constant inside
//     app/shop/page.tsx), so this fetches the actual public page and strips
//     the HTML down to text — a literal "pull from the site", not a second
//     copy of the same numbers to keep in sync by hand.
// All best-effort: a slow/unreachable page or an empty table just means a
// shorter prompt, never a thrown error — this only ever feeds a suggestion
// the coordinator reviews before sending.
// ─────────────────────────────────────────────────────────────────────────────

const SITE_ORIGIN = 'https://tevabike.com'
const FETCH_TIMEOUT_MS = 5000

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
}

async function fetchPageText(path: string, maxChars = 2500): Promise<string | null> {
  try {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
    const res = await fetch(`${SITE_ORIGIN}${path}`, { cache: 'no-store', signal: controller.signal })
    clearTimeout(timeout)
    if (!res.ok) return null
    return stripHtml(await res.text()).slice(0, maxChars)
  } catch (e) {
    console.error('[site-content] fetch failed for', path, (e as Error).message)
    return null
  }
}

/** The youth trip comes in two lengths; the trips table holds only one end date. */
const YOUTH_DATES = YOUTH_OPTION_LIST.map((o) => `${o.title} (${o.dates})`).join(' או ')

/** Trips abroad that have a public page; any other open trip registers through Tal. */
const TRIP_PAGE: Record<string, string> = {
  'morzine-2027-youth': 'https://www.tevabike.com/morzine-2027',
}

async function fetchOpenTrips(admin: SupabaseClient): Promise<string | null> {
  const { data, error } = await admin
    .from('trips')
    .select('slug, title, destination, trip_start, trip_end, price_small_group, price_large_group, deposit_ils')
    .eq('is_open', true)

  if (error || !data || data.length === 0) {
    if (error) console.error('[site-content] trips query failed:', error.message)
    return null
  }

  return data
    .map(t =>
      // A trip with its own page is quoted from that page (site knowledge);
      // the table's price columns don't match it (e.g. the youth trip's page
      // says 10,900 ₪, the table holds other numbers), so they're left out.
      TRIP_PAGE[t.slug]
        ? `${t.title} (${t.destination}), ${t.slug === YOUTH_SLUG ? YOUTH_DATES : `${t.trip_start}–${t.trip_end}`}. מחיר, מה כלול והרשמה — רק לפי הדף: ${TRIP_PAGE[t.slug]}`
        : `${t.title} (${t.destination}), ${t.trip_start}–${t.trip_end}: החל מ-€${t.price_small_group} לאדם ` +
          `(או €${t.price_large_group} בקבוצה גדולה), מקדמה ₪${t.deposit_ils}. הרשמה אישית מול טל ברקן, 050-5358071 — בלי קישור.`
    )
    .join('\n')
}

/** Last riding day of טיול הדרום — after it the trip drops out of the bot's context. */
const DAROM_LAST_DAY = '2027-01-28'

/**
 * טיול הדרום (adults, Israel) — dates and rules from lib/darom-2027.ts, room
 * prices from paid_events (the same row the /darom-2027 page and the payment
 * use), so the bot quotes exactly what the page charges.
 */
async function fetchDaromTrip(admin: SupabaseClient): Promise<string | null> {
  const today = new Date().toISOString().slice(0, 10)
  if (today > DAROM_LAST_DAY) return null

  const { data, error } = await admin.from('paid_events').select('prices').eq('slug', DAROM_SLUG).maybeSingle()
  if (error) console.error('[site-content] paid_events query failed:', error.message)
  const prices = ((data?.prices ?? []) as { label: string; price: number }[])
    .filter((p) => p && typeof p.price === 'number')
    .map((p) => `${p.label} ${p.price.toLocaleString('he-IL')} ₪`)
    .join(', ')

  return [
    `${TRIP_TITLE} — טיול רכיבה למבוגרים בארץ, ${TRIP_DATES}.`,
    'שלושה ימי רכיבה במדבר: שחרות, יוטבתה, נאות סמדר והללויה (יום אחרון: לופ אבטיח והללויה, יציאה לשדה בוקר). עד 40 ק״מ ביום, אופניים רגילים או חשמליים.',
    'לינה: שני לילות ביהל.',
    prices ? `מחיר לאדם, כולל מע״מ: ${prices}.` : 'מחיר: לפי דף הטיול באתר.',
    'כולל: הסעות ותמיכה במסלולים, שני לילות לינה ביהל, 2 ארוחות בוקר, כריכים לרכיבה. ארוחות צהריים וערב לא כלולות.',
    `הטיול יוצא במינימום ${DAROM_MIN_RIDERS} נרשמים.`,
    'הסעה של טבע בייק יוצאת ממשגב ביום שלישי 26.1 בשעה 06:00, הלוך וחזור (אפשר להצטרף בכביש 6 או בדרך, או להגיע עצמאית). מקומות בהסעה לפי סדר התשלום.',
    'מתאים למבוגרים בכושר טוב, רגילים לרכיבות שטח ארוכות וטיפוסים.',
    'חשמלי ורגיל ביחד (לפי בני): זה טיול ולא תחרות. הקבוצה רוכבת יחד בקצב אמצע שהמוביל קובע, כך שגם מי שעל חשמלי וגם מי שעל רגיל נהנים ורוכבים ביחד.',
    'הרשמה ותשלום מאובטח באתר: https://www.tevabike.com/darom-2027 — המקום נשמר רק אחרי תשלום. לפרטים: בני להט 052-5708084.',
  ].join('\n')
}

function fmtSessionDate(iso: string): string {
  return new Intl.DateTimeFormat('he-IL', { weekday: 'long', day: 'numeric', month: 'numeric' }).format(new Date(iso))
}

function fmtTimeRange(start: string | null, end: string | null): string {
  if (!start || !end) return ''
  return `${start.slice(0, 5)}–${end.slice(0, 5)}`
}

/** Open workshop sessions (upcoming, not full-by-flag) — title, date/time, place, price, spots left. */
async function fetchOpenWorkshops(admin: SupabaseClient): Promise<string | null> {
  const today = new Date().toISOString().slice(0, 10)

  const { data: workshops, error: wErr } = await admin
    .from('workshops')
    .select('id, slug, title, price, currency, discount_percent, discount_eligible_brands, registration_url')
    .eq('is_open', true)

  if (wErr || !workshops || workshops.length === 0) {
    if (wErr) console.error('[site-content] workshops query failed:', wErr.message)
    return null
  }

  const { data: sessions, error: sErr } = await admin
    .from('workshop_sessions')
    .select('workshop_id, session_date, start_time, end_time, location, capacity')
    .in('workshop_id', workshops.map(w => w.id))
    .eq('is_open', true)
    .gte('session_date', today)
    .order('session_date', { ascending: true })

  if (sErr || !sessions || sessions.length === 0) {
    if (sErr) console.error('[site-content] workshop_sessions query failed:', sErr.message)
    return null
  }

  const byWorkshop = new Map(workshops.map(w => [w.id, w]))

  const lines = await Promise.all(sessions.map(async (s) => {
    const w = byWorkshop.get(s.workshop_id)
    if (!w) return null

    const { count, error: cErr } = await admin
      .from('workshop_registrations')
      .select('id', { count: 'exact', head: true })
      .eq('workshop_slug', w.slug)
      .eq('workshop_date', s.session_date)
      .neq('payment_status', 'cancelled')
    if (cErr) console.error('[site-content] workshop_registrations count failed:', cErr.message)

    const spotsLeft = s.capacity != null ? Math.max(s.capacity - (count ?? 0), 0) : null
    const discount = w.discount_percent
      ? ` (${w.discount_percent}% הנחה לרוכבי ${(w.discount_eligible_brands ?? []).join('/')})`
      : ''

    return (
      `${w.title} — ${fmtSessionDate(s.session_date)}` +
      `${fmtTimeRange(s.start_time, s.end_time) ? `, ${fmtTimeRange(s.start_time, s.end_time)}` : ''}` +
      `${s.location ? ` · ${s.location}` : ''}` +
      `: ${w.price} ${w.currency}${discount}` +
      `${spotsLeft != null ? ` · ${spotsLeft > 0 ? `נשארו ${spotsLeft} מקומות` : 'מלא'}` : ''}` +
      `${w.registration_url ? ` · הרשמה: ${SITE_ORIGIN}${w.registration_url}` : ''}`
    )
  }))

  const text = lines.filter((l): l is string => !!l).join('\n')
  return text || null
}

/** Active kids/adults groups — schedule only, never price (that stays in lib/whatsapp-knowledge.ts). */
async function fetchActiveGroups(admin: SupabaseClient): Promise<string | null> {
  const { data, error } = await admin
    .from('groups')
    .select('name, branch, level, type, days')
    .eq('is_active', true)
    .order('branch', { ascending: true })

  if (error || !data || data.length === 0) {
    if (error) console.error('[site-content] groups query failed:', error.message)
    return null
  }

  return data
    .map(g => `${g.branch} · ${g.name} (${g.level}, ${g.type === 'kids' ? 'ילדים/נוער' : 'מבוגרים'}) — ${g.days}`)
    .join('\n')
}

/** Riding trips in Israel (טיולי רכיבה) — configured in code (lib/ride-sessions.ts), not a table. */
function rideTripsText(): string | null {
  const upcoming = SESSIONS.filter((s) => !isPast(s)).sort((a, b) => a.date.localeCompare(b.date))
  const pricing =
    `מחיר: מנוי חודשי ${SUBSCRIPTION_PRICE} ₪ (כולל ${TRIPS_PER_MONTH} טיולים בחודש, פתוח לכולם), ` +
    `או טיול בודד לרוכבי טבע בייק ${MEMBER_PRICE} ₪ (אין טיול בודד למי שאינו רוכב טבע בייק). ` +
    `השכרת אופניים חשמליים ${RENTAL_PRICE} ₪ לטיול. הרשמה: https://tevabike.com/rides`
  if (upcoming.length === 0) return `${pricing}\nאין כרגע טיול פתוח להרשמה — הטיולים הבאים יעלו לאתר בקרוב.`
  const list = upcoming
    .map((s) => `${s.title} — ${s.dateLabel} ${s.hours}, ${s.location}, מפגש: ${s.meetingPoint}, מדריך: ${s.guide}, ${s.distanceKm} ק״מ, רמה ${s.technicalLevel} — https://tevabike.com/rides/${s.slug}`)
    .join('\n')
  return `${pricing}\n${list}`
}

/** The customer's last few messages as one string — what the site-knowledge lookup matches pages against. */
export function recentCustomerText(history: { direction: 'inbound' | 'outbound'; body: string }[]): string {
  return history
    .filter((m) => m.direction === 'inbound')
    .slice(-3)
    .map((m) => m.body)
    .join(' ')
}

/**
 * Everything pulled live for the current suggestion — joined into one text
 * block, or '' if everything came up empty. `query` is the customer's recent
 * text (recentCustomerText), used to pick which website pages to quote.
 */
export async function fetchDynamicSiteContent(admin: SupabaseClient, query = ''): Promise<string> {
  const [shop, workshops, trips, darom, groups, site] = await Promise.all([
    fetchPageText('/shop'),
    fetchOpenWorkshops(admin),
    fetchOpenTrips(admin),
    fetchDaromTrip(admin),
    fetchActiveGroups(admin),
    siteKnowledgeForQuery(admin, query),
  ])

  const parts: string[] = []
  if (groups) parts.push(`חוגים פעילים כרגע (ללוח זמנים בלבד — למחיר תמיד לפי המידע הסטטי למעלה, לא להמציא כאן):\n${groups}`)
  if (workshops) parts.push(`סדנאות פתוחות כרגע:\n${workshops}`)
  if (darom) parts.push(`טיול בארץ פתוח להרשמה כרגע:\n${darom}`)
  if (trips) parts.push(`טיולי חו״ל (מורזין) פתוחים כרגע:\n${trips}`)
  const rides = rideTripsText()
  if (rides) parts.push(`טיולי רכיבה בארץ (פעמיים בחודש, טיולי בוקר מודרכים של כ־4 שעות):\n${rides}`)
  if (shop) parts.push(`חנות (tevabike.com/shop) — כרגע באתר:\n${shop}`)
  if (site) parts.push(site)
  return parts.join('\n\n')
}
