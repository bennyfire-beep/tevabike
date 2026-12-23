// Saved to the phone's home screen from this page, the icon opens straight here:
// its own manifest, name and icon instead of the site's (app/manifest.ts).
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'קישור לתשלום — טבע בייק',
  manifest: '/payment-links-manifest.webmanifest',
  // 'black' keeps the header below the iPhone status bar.
  appleWebApp: { capable: true, statusBarStyle: 'black', title: 'קישור לתשלום' },
  icons: { apple: '/icon-pay-192.png' },
}

export default function PaymentLinksLayout({ children }: { children: React.ReactNode }) {
  return children
}
