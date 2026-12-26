import type { Metadata } from 'next'
import './tricks.css'

// פיילוט: לא מקושר מהתפריט ולא מופיע בגוגל עד שמחליטים להשיק.
export const metadata: Metadata = {
  title: 'משחק הטריקים — טבע בייק',
  description: 'מצלמים טריק אמיתי, מקבלים חיים, ומשחקים.',
  robots: { index: false, follow: false },
}

export default function TricksLayout({ children }: { children: React.ReactNode }) {
  return children
}
