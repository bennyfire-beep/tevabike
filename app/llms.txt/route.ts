import { adminDb } from '@/lib/admin-api'
import { publicOnly } from '@/lib/not-public'
import { HELP_CONTACT } from '@/lib/register-bot'
import { fetchActivities } from '@/lib/site-content'
import { MCP_URL, SITE_NAME, classesText, morzineText, pageUrl, publicPages } from '@/lib/site-public'

// /llms.txt: a short, plain summary of the site for AI assistants.
export const revalidate = 600

export async function GET() {
  const db = adminDb()
  const [pages, activities] = await Promise.all([publicPages(), db ? fetchActivities(db) : []])
  const text = `# ${SITE_NAME} (Teva Bike)

> מועדון רכיבת אופני שטח בגליל. חוגי גרביטי, אנדורו ורכיבה טכנית לילדים, לנוער ולמבוגרים, טיולי רכיבה בארץ וחופשות רכיבה במורזין.
> Teva Bike is a mountain bike club in northern Israel: coaching for kids, teens and adults, guided rides in Israel, and riding holidays in Morzine for teens and adults, France.

## חוגים
${classesText()}

## מורזין
${morzineText()}

## טיולים ופעילויות פתוחים
${activities.join('\n\n')}

## דפים באתר
${pages.map((p) => `- [${(p.title || p.path).replace(/[[\]\n]/g, ' ')}](${pageUrl(p.path)})`).join('\n')}

## הרשמה וקנייה דרך עוזר AI
- MCP server (Streamable HTTP, no sign-in): ${MCP_URL}
- אפשר לחפש מידע, להירשם לחוג ולקנות בחנות ביגוד ואביזרים.
- הסבר ללקוחות: ${pageUrl('/ai')}
- התשלום נעשה תמיד על ידי הלקוח עצמו, בכרטיס אשראי, בעמוד מאובטח.

## יצירת קשר
- בני להט, 052-5708084
- ${HELP_CONTACT}
`
  return new Response(publicOnly(text), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
}
