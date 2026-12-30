import type { Metadata } from 'next'
import BotApp from './BotApp'
import { readActivities } from '@/lib/bot/activities'

// The customers' app: saved to the home screen, it opens on the bot.
export const revalidate = 600

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  // Only a preview reads the address: on the live site the page stays static.
  const t = process.env.VERCEL_ENV === 'preview' ? (await searchParams).app : undefined
  const pass = typeof t === 'string' && /^[A-Za-z0-9]{10,64}$/.test(t) ? `?app=${t}` : ''
  return {
    title: 'הבוט של טבע בייק',
    description: 'הרשמה לפעילויות של טבע בייק, תרגילים וקפיצות, ותוצאות מהעולם.',
    alternates: { canonical: '/bot' },
    manifest: `/bot/app.webmanifest${pass}`,
    appleWebApp: { capable: true, title: 'טבע בייק', statusBarStyle: 'black-translucent' },
    icons: { apple: '/icon-bot-180-v2.png', icon: '/icon-bot-192-v2.png' },
  }
}

export default async function BotPage() {
  return <BotApp activities={await readActivities()} preview={process.env.VERCEL_ENV === 'preview'} />
}
