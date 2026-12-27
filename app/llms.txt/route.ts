import { HELP_CONTACT } from '@/lib/register-bot'
import { MCP_URL, SITE_NAME, classesText, morzineText, pageUrl, publicPages } from '@/lib/site-public'

// /llms.txt: a short, plain summary of the site for AI assistants.
export const revalidate = 3600

export async function GET() {
  const pages = await publicPages()
  const text = `# ${SITE_NAME} (Teva Bike)

> מועדון רכיבת אופני שטח בגליל. חוגי גרביטי, אנדורו ורכיבה טכנית לילדים, לנוער ולמבוגרים, טיולי רכיבה בארץ וחופשות רכיבה במורזין.
> Teva Bike is a mountain bike club in northern Israel: coaching for kids, teens and adults, guided rides in Israel, and youth riding holidays in Morzine, France.

## חוגים
${classesText()}

## מורזין
${morzineText()}

## דפים באתר
${pages.map((p) => `- [${(p.title || p.path).replace(/[[\]\n]/g, ' ')}](${pageUrl(p.path)})`).join('\n')}

## הרשמה דרך עוזר AI
- MCP server (Streamable HTTP): ${MCP_URL}
- התשלום נעשה תמיד על ידי הלקוח עצמו, בכרטיס אשראי, בעמוד מאובטח.

## יצירת קשר
- בני להט, 052-5708084
- ${HELP_CONTACT}
`
  return new Response(text, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
}
