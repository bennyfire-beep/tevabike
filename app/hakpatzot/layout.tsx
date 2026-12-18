import type { Metadata } from 'next'

// דף פרטי לימי ההקפצות — לא צריך להופיע בגוגל ולא בניווט של האתר, רק למי
// שמקבל את הקישור הישיר בוואטסאפ.
export const metadata: Metadata = {
  title: 'הרשמה להקפצות לתחרות — טבע בייק',
  robots: { index: false, follow: false },
  // תמונת התצוגה כששולחים את הקישור בוואטסאפ
  openGraph: {
    title: 'הרשמה להקפצות ביער שווייץ — טבע בייק',
    description: 'שישי 25.12 · 8:00–12:00 · 150 ₪ · 15 מקומות בלבד',
    images: [{ url: '/hakpatzot-flyer-25-12.jpg', width: 1122, height: 1402 }],
  },
}

export default function HakpatzotLayout({ children }: { children: React.ReactNode }) {
  return children
}
