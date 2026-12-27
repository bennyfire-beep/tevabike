// What the site tells search engines and AI assistants: its address, its public
// pages, its classes and trips. Feeds app/sitemap.ts, app/llms.txt, app/api/mcp
// and the structured data. Facts come from the same files the pages use, so a
// price changed there changes here too.
import { adminDb } from '@/lib/admin-api'
import {
  ADULT_PRICE, BIRIYA_BRANCH, BRANCHES, GILON_BRANCH, GILON_PRICE, MATNAS_URL, MISGAV_ADULT_SESSIONS, PAROD_BRANCH, PAROD_PRICE, TRACKS,
} from '@/lib/club-catalog'
import { HAIFA_BRANCH, HAIFA_OPENING, HAIFA_PRICE } from '@/lib/haifa'
import { YOUTH_OPTION_LIST } from '@/lib/morzine-youth'

export const SITE_URL = 'https://www.tevabike.com'
export const SITE_NAME = 'טבע בייק'
export const MCP_URL = `${SITE_URL}/api/mcp`

export type PublicPage = { path: string; title: string; changed: string | null }

/** Used when the crawl table cannot be read (for example during a build). */
const FALLBACK: PublicPage[] = [
  ['/', 'טבע בייק'], ['/register', 'הרשמה לחוגים'], ['/morzine-2027', 'מורזין נוער 2027'],
  ['/rides', 'טיולי רכיבה בארץ'], ['/calendar', 'לוח שנה'], ['/haifa', 'קבוצת אנדורו לילדים בחיפה'],
  ['/schools', 'טבע בייק בבית הספר'], ['/instructors-course', 'קורס מדריכים'], ['/club', 'המועדון'], ['/shop', 'חנות'],
].map(([path, title]) => ({ path, title, changed: null }))

/**
 * Every page linked from the site right now, from the crawl that also feeds the
 * bot (lib/site-knowledge.ts). A promotion that comes down leaves by itself.
 */
export async function publicPages(): Promise<PublicPage[]> {
  const db = adminDb()
  if (!db) return FALLBACK
  const { data, error } = await db
    .from('site_knowledge_pages').select('path, title, last_changed_at').eq('is_active', true).order('path')
  if (error) console.error('[site-public] pages read failed:', error.message)
  if (error || !data?.length) return FALLBACK
  return data.map((p) => ({ path: p.path as string, title: p.title as string, changed: p.last_changed_at as string }))
}

export const pageUrl = (path: string) => `${SITE_URL}${path === '/' ? '' : encodeURI(path)}`

/** Classes with schedule and price. A price that is not certain is left out. */
export function classesText(): string {
  const day = (b: string) => BRANCHES.find((x) => x.value === b)?.day ?? ''
  return [
    `- משגב, ילדים ונוער: ${day('משגב')}. ${TRACKS.map((t) => `${t.title} ₪${t.price} לחודש`).join(', ')}.`,
    `- משגב, מבוגרים, ₪${ADULT_PRICE} לחודש: ${MISGAV_ADULT_SESSIONS.map((s) => `${s.day} ${s.type} ${s.time}`).join('; ')}.`,
    `- ${GILON_BRANCH}, ילדים: ${day(GILON_BRANCH)}, ₪${GILON_PRICE} לחודש.`,
    `- ${HAIFA_BRANCH}, ילדים: ${day(HAIFA_BRANCH)}, ₪${HAIFA_PRICE} לחודש. קבוצה חדשה, נפתחת ${HAIFA_OPENING}.`,
    `- ${BIRIYA_BRANCH}, ילדים ונוער: ${day(BIRIYA_BRANCH)}. ${TRACKS.map((t) => `${t.title} ₪${t.price} לחודש`).join(', ')}.`,
    `- ${PAROD_BRANCH}, ילדים ונוער: ${day(PAROD_BRANCH)}, ₪${PAROD_PRICE} לחודש.`,
    `- מטה אשר, ילדים ונוער: יום שלישי. ההרשמה באתר המתנ"ס: ${MATNAS_URL}`,
  ].join('\n')
}

export function morzineText(): string {
  return [
    'חופשת רכיבה לנוער במורזין (Morzine), צרפת, קיץ 2027, עם צוות ההדרכה של טבע בייק.',
    ...YOUTH_OPTION_LIST.map((o) =>
      `- ${o.title}: ${o.dates}, ${o.ridingDays} ימי רכיבה, ₪${o.price.toLocaleString('en-US')}` +
      (o.regularPrice ? ` במחיר השקה למספר מוגבל של נרשמים, אחר כך ₪${o.regularPrice.toLocaleString('en-US')}` : '') + '.'),
    'כולל לינה, ארוחות, בייק-פס והסעות משדה התעופה בז\'נבה. לא כולל טיסה וביטוח נסיעות.',
    `פרטים והרשמה: ${SITE_URL}/morzine-2027`,
    'מורזין למבוגרים: ההרשמה אצל טל ברקן, 050-5358071.',
  ].join('\n')
}

/** For <script type="application/ld+json">. "<" is escaped so no value can close the tag. */
export const jsonLd = (data: object) => ({ __html: JSON.stringify(data).replace(/</g, '\\u003c') })

export const ORGANIZATION_LD = {
  '@context': 'https://schema.org',
  '@type': 'SportsClub',
  '@id': `${SITE_URL}/#club`,
  name: SITE_NAME,
  alternateName: ['Teva Bike', 'TevaBike'],
  url: SITE_URL,
  logo: `${SITE_URL}/logo.png`,
  image: `${SITE_URL}/misgav.jpg`,
  description: 'מועדון רכיבת אופני שטח בגליל: חוגי גרביטי, אנדורו ורכיבה טכנית לילדים, לנוער ולמבוגרים, טיולי רכיבה בארץ וחופשות רכיבה במורזין.',
  telephone: '+972-52-570-8084',
  address: { '@type': 'PostalAddress', addressLocality: 'רקפת', addressRegion: 'משגב', addressCountry: 'IL' },
  areaServed: ['משגב', 'ביריה', 'מטה אשר', 'פרוד-אמירים', 'צורית-גילון', 'חיפה'],
  knowsLanguage: ['he'],
}

export const MORZINE_LD = {
  '@context': 'https://schema.org',
  '@type': 'TouristTrip',
  name: 'חופשת רכיבה לנוער במורזין 2027',
  description: 'חופשת אופני הרים לנוער במורזין, צרפת, קיץ 2027: הדרכה, לינה, ארוחות, בייק-פס והסעות משדה התעופה בז\'נבה.',
  url: `${SITE_URL}/morzine-2027`,
  image: `${SITE_URL}/morzine-youth-cover.jpg`,
  touristType: 'נוער, רוכבי אופני הרים',
  itinerary: { '@type': 'Place', name: 'Morzine', address: { '@type': 'PostalAddress', addressLocality: 'Morzine', addressCountry: 'FR' } },
  provider: { '@id': `${SITE_URL}/#club` },
  offers: YOUTH_OPTION_LIST.map((o) => ({
    '@type': 'Offer', name: `${o.title}, ${o.dates}`, price: o.regularPrice ?? o.price, priceCurrency: 'ILS',
    url: `${SITE_URL}/morzine-2027`,
  })),
}
