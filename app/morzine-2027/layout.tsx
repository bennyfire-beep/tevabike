import type { Metadata } from 'next'
import { MORZINE_LD, jsonLd } from '@/lib/site-public'

const title = 'מורזין 2027: חופשת רכיבה לנוער באלפים הצרפתיים | טבע בייק'
const description =
  'חופשת אופני הרים לנוער במורזין, צרפת, קיץ 2027. שבועיים או 19 יום, עם הדרכה, לינה, ארוחות, בייק-פס והסעות מז\'נבה. מחירים, תאריכים והרשמה.'

export const metadata: Metadata = {
  title, description,
  alternates: { canonical: '/morzine-2027' },
  openGraph: { title, description, url: '/morzine-2027', images: ['/morzine-youth-cover.jpg'] },
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return <><script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(MORZINE_LD)} />{children}</>
}
