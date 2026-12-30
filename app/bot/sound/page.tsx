import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import '../bot.css'
import SoundTest from './SoundTest'

// Previews only: how does Nimrod's voice sound on a real iPhone while the microphone is open?
export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'בדיקת קול', robots: { index: false } }

export default function SoundPage() {
  if (process.env.VERCEL_ENV === 'production') notFound()
  return <SoundTest />
}
