import type { Metadata } from 'next'

// דף פרטי לימי ההקפצות — לא צריך להופיע בגוגל ולא בניווט של האתר, רק למי
// שמקבל את הקישור הישיר בוואטסאפ.
export const metadata: Metadata = {
  title: 'יום הקפצות טבע בייק · יער שווייץ 25.12',
  robots: { index: false, follow: false },
}

export default function HakpatzotLayout({ children }: { children: React.ReactNode }) {
  return children
}
