import type { Metadata } from 'next'

const title = 'הרשמה לחוגי אופני שטח בגליל, לילדים ולמבוגרים | טבע בייק'
const description =
  'הרשמה לחוגי רכיבת שטח, גרביטי ואנדורו של טבע בייק: משגב, ביריה, פרוד-אמירים, צורית-גילון, מטה אשר וחיפה. ימים, שעות ומחירים.'

export const metadata: Metadata = {
  title, description,
  alternates: { canonical: '/register' },
  openGraph: { title, description, url: '/register' },
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
