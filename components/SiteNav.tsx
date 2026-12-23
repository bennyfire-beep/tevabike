'use client'
import { useState, useEffect } from 'react'
import { usePathname } from 'next/navigation'

// Pages with their own dedicated chrome — the public site nav shouldn't
// overlay these (staff dashboards, login, auth callback, API routes).
const HIDE_PREFIXES = ['/pay/', '/admin', '/student', '/auth', '/login', '/api', '/interval']

export default function SiteNav() {
  const [scrolled, setScrolled] = useState(false)
  const pathname = usePathname()

  useEffect(() => {
    const h = () => setScrolled(window.scrollY > 60)
    window.addEventListener('scroll', h, { passive: true })
    return () => window.removeEventListener('scroll', h)
  }, [])

  if (HIDE_PREFIXES.some(p => pathname?.startsWith(p))) return null

  const isHome = pathname === '/'

  return (
    <>
      {/* ════════════════════════════ NAVBAR ════════════════════════════ */}
      <nav aria-label="תפריט ראשי" style={{
        position: 'fixed', inset: '0 0 auto 0', zIndex: 100,
        // Opaque enough for the links to stay readable over white pages too.
        background: scrolled ? 'rgba(12,24,20,0.97)' : 'rgba(12,24,20,0.92)',
        backdropFilter: 'blur(18px)',
        WebkitBackdropFilter: 'blur(18px)',
        borderBottom: `1px solid rgba(212,40,138,${scrolled ? '.3' : '.12'})`,
        transition: 'background .35s, border-color .35s',
      }}>
        <div style={{ maxWidth: 1160, margin: '0 auto', padding: '0 28px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 20, height: 66 }}>
          {/* Logo (right in RTL) */}
          <a href="/" style={{ flexShrink: 0 }}>
            <img src="/logo.png" alt="טבע בייק, לדף הבית" style={{ height: 42, borderRadius: 6, display: 'block' }} />
          </a>

          {/* On a phone the links scroll sideways inside the bar; before, the ones
              that did not fit were cut off and could not be reached. */}
          {/* Nav links (left in RTL) — "/#classes" and "/#why" so they work
              from any page (they navigate home, then jump to the section) */}
          <div className="site-nav-links">
            <a href="/#classes" className="nav-link">חוגים</a>
            <a href="/calendar" className="nav-link">לוח שנה</a>
            <a href="/schools" className="nav-link">בתי ספר</a>
            <a href="/terms" className="nav-link">תקנון</a>
            <a href="/darom-2027" className="nav-link" style={{ color: '#f5bf1a', fontWeight: 700 }}>טיול הדרום</a>
            <a href="/haifa" className="nav-link" style={{ color: '#F472B6', fontWeight: 700 }}>חדש: אנדורו בחיפה</a>
            <a href="/morzine-2027" className="nav-link" style={{ color: '#F472B6', fontWeight: 700 }}>מורזין נוער 2027</a>
            <a href="/rides" className="nav-link" style={{ color: '#F472B6', fontWeight: 700 }}>טיולי רכיבה</a>
            <a href="/instructors-course" className="nav-link" style={{ color: '#f0b90b', fontWeight: 700 }}>טבע בייק אקדמי</a>
            <a href="/#why" className="nav-link">למה אנחנו</a>
            <a href="/shop" className="nav-link">חנות</a>
            <a href="/register" className="btn-primary" style={{ padding: '8px 22px', fontSize: 14, borderRadius: 8 }}>
              הרשמה
            </a>
          </div>
        </div>
      </nav>

      {/* On the homepage the hero is designed to sit under the fixed nav
          (nav floats on top). On every other page we need a spacer so the
          fixed nav doesn't cover the top of the page content. */}
      {!isHome && <div style={{ height: 66 }} />}
    </>
  )
}
