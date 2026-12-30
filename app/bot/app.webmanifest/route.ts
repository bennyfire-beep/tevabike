import { NextRequest, NextResponse } from 'next/server'

// ============================================================
// נתיב: app/bot/app.webmanifest/route.ts
// האפליקציה של הלקוחות על מסך הבית. נפרדת מזו של הצוות (app/manifest.ts),
// שממשיכה להיפתח במסך הוואטסאפ של הרכז.
// ============================================================

/** A preview sits behind a login, so its icon has to carry the preview's own pass. Never on the live site. */
const pass = (req: NextRequest) => {
  const t = process.env.VERCEL_ENV === 'preview' ? req.nextUrl.searchParams.get('app') ?? '' : ''
  return /^[A-Za-z0-9]{10,64}$/.test(t) ? `?_vercel_share=${t}&app=${t}` : ''
}

export const dynamic = 'force-dynamic'

export function GET(req: NextRequest) {
  return NextResponse.json({
    id: '/bot',
    name: 'טבע בייק',
    short_name: 'טבע בייק',
    description: 'הבוט של טבע בייק: הרשמה לפעילויות, תרגילים ותוצאות',
    start_url: `/bot${pass(req)}`,
    scope: '/bot',
    display: 'standalone',
    orientation: 'portrait',
    dir: 'rtl',
    lang: 'he',
    background_color: '#0C1814',
    theme_color: '#0C1814',
    icons: [
      { src: '/icon-bot-192-v2.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-bot-512-v2.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-bot-maskable-512-v2.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }, { headers: { 'Content-Type': 'application/manifest+json', 'Cache-Control': 'public, max-age=600' } })
}
