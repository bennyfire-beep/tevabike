'use client'
import { useState, useEffect, useSyncExternalStore } from 'react'
import SleepRideCard from '@/components/SleepRideCard'
import OpenSessionCard from '@/components/OpenSessionCard'

// ─── Brand ───────────────────────────────────────────────────────────────────
const PINK      = '#D4288A'
const PINK_LIGHT = '#F06BB5' // pink text on the dark sections
const PINK_DARK  = '#A81E6C' // pink text on the light sections
const PINK_H    = '#B51E77'
const DARK      = '#0C1814'
const GREEN     = '#152A1E'
const GREEN_M   = '#1F3D2A'
const OFF_WHITE = '#F5F2EE'

// ─── Data ────────────────────────────────────────────────────────────────────
// Summer 2026: Misgav kids run Sunday + Thursday. Friday classes are cancelled.
const KIDS_CLASSES = [
  { level: 'מיני גרביטי',    branch: 'משגב',        days: "א' + ה' 15:30–17:00", age: '6-10',  icon: '🌱' },
  { level: 'גרביטי מתחילים', branch: 'משגב',        days: "א' + ה' 15:30–17:00", age: '6-10',  icon: '🌱' },
  { level: 'גרביטי פרו',     branch: 'משגב',        days: "א' + ה' 15:30–17:00", age: '12+',   icon: '⚡' },
  { level: 'מיני גרביטי',    branch: 'ביריה',       days: "ב' + ד' 16:00–17:15", age: '6-10',  icon: '🌱' },
  { level: 'גרביטי מתקדמים', branch: 'ביריה',       days: "ב' + ד' 16:00–17:15", age: '10-14', icon: '🔥' },
  { level: 'מיני גרביטי',    branch: 'מטה אשר',     days: "ג'",                  age: '6-10',  icon: '🌱' },
  { level: 'גרביטי מתקדמים', branch: 'מטה אשר',     days: "ג'",                  age: '10-14', icon: '🔥' },
  { level: 'גרביטי מתקדמים', branch: 'פרוד-אמירים', days: "ד' 15:45–17:00",      age: '10-14', icon: '🔥' },
  // New Haifa group — the card points to its own page, /haifa.
  { level: 'אנדורו חיפה 🆕', branch: 'חיפה',        days: "ב' 16:00–17:30",      age: '8-11',  icon: '🆕', href: '/haifa' },
]

// The two Misgav tracks. Once-weekly students pick either Sunday or Thursday.
const MISGAV_TRACKS = [
  { title: 'פעם בשבוע',    price: 300, desc: 'הילד בוחר יום קבוע — ראשון או חמישי', best: false },
  { title: 'פעמיים בשבוע', price: 550, desc: 'ראשון וגם חמישי — אימון כפול בשבוע',  best: true  },
]

const ADULTS_CLASSES = [
  { level: 'טכני מבוגרים', day: "יום א'", icon: '🏔️', desc: 'שיפור טכניקת רכיבה בשטח' },
  { level: 'כושר ואושר',   day: "יום ב'", icon: '💪', desc: 'אימון כושר על הפדלים' },
  { level: 'נשים כושר',    day: "יום ג'", icon: '✨', desc: 'קבוצת נשים בסביבה תומכת' },
  { level: 'טכני חשמלי',   day: "יום ד'", icon: '⚡', desc: 'טכניקה על אופניים חשמליים' },
  { level: 'נשים טכני',    day: "יום ה'", icon: '🌟', desc: 'טכניקה מתקדמת לנשים' },
]

const LEVEL_COLORS: Record<string, [string, string]> = {
  'מיני גרביטי':    [`${PINK}1A`, PINK_DARK],
  'גרביטי מתחילים': [`${PINK}1A`, PINK_DARK],
  'גרביטי מתקדמים': ['#8B22D41A', '#8B22D4'],
  'גרביטי פרו':     ['#1F3D2A',   '#4cdb7a'],
}

const BRANCH_COLOR: Record<string, string> = {
  'משגב':        PINK,
  'ביריה':       '#4cdb7a',
  'מטה אשר':     '#22B5D4',
  'פרוד-אמירים': '#f59e0b',
  'חיפה':        '#7B2CBF',
}

// ─── Sub-components ──────────────────────────────────────────────────────────

function FormInput({ label, type = 'text', placeholder, value, onChange }: {
  label: string; type?: string; placeholder: string; value: string; onChange: (v: string) => void
}) {
  const [focused, setFocused] = useState(false)
  return (
    <div>
      <label style={{ fontSize: 12, color: '#6B7A72', display: 'block', marginBottom: 5, fontWeight: 600 }}>
        {label}
      </label>
      <input
        type={type}
        placeholder={placeholder}
        value={value}
        onChange={e => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={{
          width: '100%', boxSizing: 'border-box',
          border: `1.5px solid ${focused ? PINK : '#E2DDD8'}`,
          borderRadius: 9, padding: '11px 14px', fontSize: 14,
          fontFamily: 'inherit', outline: 'none', background: '#FAFAF8',
          transition: 'border-color .2s',
          color: '#111',
        }}
      />
    </div>
  )
}

function FormSelect({ label, value, onChange, options }: {
  label: string; value: string; onChange: (v: string) => void
  options: { value: string; label: string }[]
}) {
  const [focused, setFocused] = useState(false)
  return (
    <div>
      <label style={{ fontSize: 12, color: '#6B7A72', display: 'block', marginBottom: 5, fontWeight: 600 }}>
        {label}
      </label>
      <select
        value={value}
        onChange={e => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={{
          width: '100%', boxSizing: 'border-box',
          border: `1.5px solid ${focused ? PINK : '#E2DDD8'}`,
          borderRadius: 9, padding: '11px 14px', fontSize: 14,
          fontFamily: 'inherit', outline: 'none', background: '#FAFAF8',
          transition: 'border-color .2s', cursor: 'pointer',
          color: value ? '#111' : '#9ca3af',
        }}
      >
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  )
}

// ─── Main Page ───────────────────────────────────────────────────────────────

export default function Home() {
  const [tab, setTab]           = useState<'kids' | 'adults'>('kids')
  // The background video plays by itself, so it needs a stop button. It starts
  // stopped for anyone who asked their device for less motion.
  const motionOk = useSyncExternalStore(
    () => () => {},
    () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    () => false,
  )
  const [videoChoice, setVideoChoice] = useState<boolean | null>(null)
  const videoOn = videoChoice ?? motionOk

  return (
    <main style={{ fontFamily: 'inherit', background: '#fff', color: DARK, overflowX: 'hidden' }}>

      {/* ════════════════════════════ HERO ════════════════════════════ */}
      <section style={{ position: 'relative', height: '100vh', minHeight: 580, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
        {/* Video background */}
        <div style={{ position: 'absolute', inset: 0, zIndex: 0, background: GREEN }}>
          {videoOn && <iframe
            title="סרטון רקע ללא קול: רוכבי טבע בייק בשטח"
            src="https://www.youtube.com/embed/mm0esszVJv0?autoplay=1&mute=1&loop=1&playlist=mm0esszVJv0&controls=0&showinfo=0&rel=0&modestbranding=1"
            style={{ width: '100%', height: '100%', border: 'none', pointerEvents: 'none', transform: 'scale(1.45)' }}
            allow="autoplay; fullscreen"
          />}
        </div>

        {/* Layered overlay */}
        <div style={{ position: 'absolute', inset: 0, zIndex: 1, background: `linear-gradient(160deg, rgba(12,24,20,0.88) 0%, rgba(12,24,20,0.68) 50%, rgba(12,24,20,0.82) 100%)` }} />

        <button
          type="button"
          onClick={() => setVideoChoice(!videoOn)}
          style={{
            position: 'absolute', top: 82, right: 20, zIndex: 4, background: 'rgba(12,24,20,0.85)', color: '#fff',
            border: '1px solid rgba(255,255,255,0.6)', borderRadius: 8, padding: '10px 14px', minHeight: 44,
            fontFamily: 'inherit', fontSize: 14, fontWeight: 700, cursor: 'pointer',
          }}
        >
          <span aria-hidden="true">{videoOn ? '⏸' : '▶'}</span> {videoOn ? 'עצירת הסרטון' : 'הפעלת הסרטון'}
        </button>

        {/* Pink accent line at bottom of hero */}
        <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, zIndex: 3, height: 3, background: `linear-gradient(90deg, transparent, ${PINK}, transparent)` }} />

        {/* Content */}
        <div style={{ position: 'relative', zIndex: 2, padding: '0 24px', maxWidth: 820 }} className="animate-fadeIn">
          {/* Logo */}
          <img
            src="/logo.png"
            alt="Tev Bike"
            style={{ height: 72, borderRadius: 8, marginBottom: 36, boxShadow: '0 8px 32px rgba(0,0,0,0.35)' }}
          />

          {/* Headline */}
          <h1 style={{
            color: '#fff', margin: '0 0 18px',
            fontSize: 'clamp(2rem, 5vw, 3.8rem)',
            fontWeight: 900, lineHeight: 1.12, letterSpacing: '-0.025em',
          }}>
            רכיבת שטח<br />
            {/* Lighter still: the video behind it can be bright. */}
            <span style={{ color: '#FF9BD2' }}>שמשנה חיים</span>
          </h1>

          <p style={{ color: '#fff', fontSize: 'clamp(.95rem, 2.2vw, 1.2rem)', margin: '0 0 28px', lineHeight: 1.65 }}>
            חוגי גרביטי, טכניקה וכושר לילדים ומבוגרים — ברחבי הגליל
          </p>

          {/* Location chips */}
          <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginBottom: 38, flexWrap: 'wrap' }}>
            {(['משגב', 'ביריה', 'מטה אשר', 'פרוד-אמירים', 'חיפה'] as const).map(b => (
              <span key={b} style={{
                background: 'rgba(255,255,255,0.1)',
                border: `1px solid rgba(255,255,255,0.22)`,
                backdropFilter: 'blur(6px)',
                color: '#fff', borderRadius: 20,
                padding: '5px 16px', fontSize: 13, fontWeight: 600,
              }}>
                <span aria-hidden="true" style={{ color: BRANCH_COLOR[b] }}>●</span> {b}
              </span>
            ))}
          </div>

          {/* CTAs */}
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
            <a href="/register" className="btn-primary">הירשמו עכשיו</a>
            <a href="#classes" className="btn-outline">גלה את החוגים</a>
          </div>
        </div>

        {/* Scroll indicator */}
        <div className="scroll-indicator" style={{ position: 'absolute', bottom: 28, left: '50%', transform: 'translateX(-50%)', zIndex: 2, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
          <div style={{ width: 1, height: 36, background: `linear-gradient(to bottom, transparent, rgba(255,255,255,0.35))` }} />
          <span aria-hidden="true" style={{ color: 'rgba(255,255,255,0.72)', fontSize: 10, letterSpacing: '0.1em' }}>SCROLL</span>
        </div>
      </section>

      {/* ════════════════════════════ OPEN SESSION & BURGER (monthly) ════════════════════════════ */}
      <section style={{ background: DARK, padding: '48px 20px 0' }}>
        <OpenSessionCard />
      </section>

      {/* ════════════════════════════ SLEEP & RIDE CAMP 21–22.1.2027 ════════════════════════════ */}
      <section style={{ background: DARK, padding: '48px 20px 0' }}>
        <SleepRideCard />
      </section>

      {/* ════════════════════════════ SOUTH TRIP 26–28.1.2027 ════════════════════════════ */}
      <DaromPromo />

      {/* ════════════════════════════ MORZINE YOUTH 2027 ════════════════════════════ */}
      <MorzineYouthPromo />

      {/* ════════════════════════════ STATS STRIP ════════════════════════════ */}
      <section style={{ background: DARK }}>
        <div style={{ maxWidth: 960, margin: '0 auto', display: 'grid', gridTemplateColumns: 'repeat(4,1fr)' }}>
          {[
            { num: '150+', label: 'תלמידים פעילים', icon: '🚵' },
            { num: '3',    label: 'סניפים בגליל',   icon: '📍' },
            { num: '8',    label: 'סוגי חוגים',     icon: '🏆' },
            { num: '5+',   label: 'שנות ניסיון',    icon: '⭐' },
          ].map((s, i) => (
            <div
              key={s.label}
              style={{
                padding: '40px 24px', textAlign: 'center',
                borderLeft: i < 3 ? '1px solid rgba(255,255,255,0.05)' : 'none',
              }}
            >
              <div style={{ fontSize: 24, marginBottom: 8 }}>{s.icon}</div>
              <div style={{ fontSize: 'clamp(2rem,4vw,2.8rem)', fontWeight: 900, color: PINK_LIGHT, lineHeight: 1, marginBottom: 6 }}>{s.num}</div>
              <div style={{ color: 'rgba(255,255,255,0.72)', fontSize: 13, fontWeight: 500 }}>{s.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* ════════════════════════════ CLASSES ════════════════════════════ */}
      <section id="classes" style={{ background: OFF_WHITE, padding: '88px 24px' }}>
        <div style={{ maxWidth: 1120, margin: '0 auto' }}>
          {/* Section header */}
          <div style={{ textAlign: 'center', marginBottom: 52 }}>
            <span style={{ background: `${PINK}18`, color: PINK_DARK, borderRadius: 20, padding: '5px 18px', fontSize: 12, fontWeight: 700, letterSpacing: '0.05em' }}>
              לוח חוגים
            </span>
            <h2 style={{ fontSize: 'clamp(1.9rem, 3.5vw, 2.8rem)', fontWeight: 900, color: DARK, margin: '14px 0 8px', letterSpacing: '-0.025em' }}>
              בחרו את החוג שלכם
            </h2>
            <p style={{ color: '#5C6961', fontSize: 16, margin: 0 }}>חוגים מקצועיים לכל הגילאים ורמות הרכיבה</p>
          </div>

          {/* Tabs */}
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginBottom: 40 }}>
            {[
              { id: 'kids',   label: 'ילדים — גרביטי', emoji: '🚵' },
              { id: 'adults', label: 'מבוגרים',         emoji: '🏔️' },
            ].map(t => (
              <button
                key={t.id}
                onClick={() => setTab(t.id as 'kids' | 'adults')}
                aria-pressed={tab === t.id}
                style={{
                  padding: '11px 30px', borderRadius: 10, border: 'none',
                  cursor: 'pointer', fontFamily: 'inherit', fontWeight: 700, fontSize: 15,
                  background: tab === t.id ? PINK : '#fff',
                  color: tab === t.id ? '#fff' : '#666',
                  boxShadow: tab === t.id ? `0 6px 20px rgba(212,40,138,0.32)` : '0 2px 10px rgba(0,0,0,0.07)',
                  transition: 'all .25s',
                }}
              >
                {t.emoji} {t.label}
              </button>
            ))}
          </div>

          {/* Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(280px,1fr))', gap: 20 }}>
            {tab === 'kids' ? KIDS_CLASSES.map((c, i) => {
              const [bg, color] = LEVEL_COLORS[c.level] ?? [`${PINK}18`, PINK_DARK]
              return (
                <div
                  key={i}
                  className="card-class"
                  style={{ background: '#fff', borderRadius: 16, padding: 26, border: '1px solid #EAE6E1', boxShadow: '0 2px 14px rgba(0,0,0,0.05)', cursor: 'pointer' }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 18 }}>
                    <span style={{ background: bg, color, borderRadius: 20, padding: '4px 13px', fontSize: 11, fontWeight: 700 }}>
                      {c.level}
                    </span>
                    <span style={{ fontSize: 22 }}>{c.icon}</span>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 20 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ width: 9, height: 9, borderRadius: '50%', background: BRANCH_COLOR[c.branch] ?? '#ccc', flexShrink: 0 }} />
                      <span style={{ fontWeight: 700, fontSize: 14, color: DARK }}>{c.branch}</span>
                    </div>
                    <div style={{ display: 'flex', gap: 6, color: '#5C6961', fontSize: 13 }}>
                      <span>📅</span> <span>{c.days}</span>
                    </div>
                    <div style={{ display: 'flex', gap: 6, color: '#5C6961', fontSize: 13 }}>
                      <span>👦</span> <span>גיל {c.age}</span>
                    </div>
                  </div>

                  <a
                    href={'href' in c && c.href ? c.href : '/register'}
                    style={{
                      display: 'block', textAlign: 'center', padding: '9px 0', borderRadius: 8,
                      background: `${PINK}12`, color: PINK_DARK, fontSize: 13, fontWeight: 700,
                      textDecoration: 'none', border: `1px solid ${PINK}2A`,
                      transition: 'background .2s',
                    }}
                    onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = `${PINK}22`}
                    onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = `${PINK}12`}
                  >
                    הרשמה לחוג ←
                  </a>
                </div>
              )
            }) : ADULTS_CLASSES.map((c, i) => (
              <div
                key={i}
                className="card-class"
                style={{ background: '#fff', borderRadius: 16, padding: 26, border: '1px solid #EAE6E1', boxShadow: '0 2px 14px rgba(0,0,0,0.05)', cursor: 'pointer' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 }}>
                  <span style={{ background: `${PINK}1A`, color: PINK_DARK, borderRadius: 20, padding: '4px 13px', fontSize: 11, fontWeight: 700 }}>
                    {c.level}
                  </span>
                  <span style={{ fontSize: 22 }}>{c.icon}</span>
                </div>
                <p style={{ color: '#5C6961', fontSize: 13, margin: '0 0 14px', lineHeight: 1.6 }}>{c.desc}</p>
                <div style={{ display: 'flex', gap: 6, color: '#5C6961', fontSize: 13, marginBottom: 18 }}>
                  <span>📅</span> <span>{c.day}</span>
                </div>
                <a
                  href="/register"
                  style={{
                    display: 'block', textAlign: 'center', padding: '9px 0', borderRadius: 8,
                    background: `${PINK}12`, color: PINK_DARK, fontSize: 13, fontWeight: 700,
                    textDecoration: 'none', border: `1px solid ${PINK}2A`,
                    transition: 'background .2s',
                  }}
                  onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = `${PINK}22`}
                  onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = `${PINK}12`}
                >
                  הרשמה לחוג ←
                </a>
              </div>
            ))}
          </div>

          {/* ── Misgav pricing tracks (kids tab only) ── */}
          {tab === 'kids' && (
            <div style={{ marginTop: 48 }}>
              <div style={{ textAlign: 'center', marginBottom: 26 }}>
                <h3 style={{ fontSize: 'clamp(1.3rem, 2.6vw, 1.8rem)', fontWeight: 900, color: DARK, margin: '0 0 6px', letterSpacing: '-0.02em' }}>
                  מסלולי משגב
                </h3>
                <p style={{ color: '#5C6961', fontSize: 15, margin: 0 }}>
                  ראשון וחמישי · 15:30–17:00
                </p>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))', gap: 18, maxWidth: 720, margin: '0 auto' }}>
                {MISGAV_TRACKS.map(t => (
                  <div
                    key={t.title}
                    style={{
                      background: '#fff', borderRadius: 16, padding: '28px 24px',
                      border: t.best ? `2px solid ${PINK}` : '1px solid #EAE6E1',
                      boxShadow: t.best ? `0 8px 28px rgba(212,40,138,0.16)` : '0 2px 14px rgba(0,0,0,0.05)',
                      position: 'relative', textAlign: 'center',
                    }}
                  >
                    {t.best && (
                      <span style={{
                        position: 'absolute', top: -12, left: '50%', transform: 'translateX(-50%)',
                        background: PINK, color: '#fff', borderRadius: 20,
                        padding: '4px 16px', fontSize: 11, fontWeight: 800, whiteSpace: 'nowrap',
                      }}>
                        הכי משתלם
                      </span>
                    )}

                    <div style={{ fontSize: 16, fontWeight: 800, color: DARK, marginBottom: 10 }}>{t.title}</div>

                    <div style={{ marginBottom: 12 }}>
                      <span style={{ fontSize: 40, fontWeight: 900, color: PINK_DARK, letterSpacing: '-0.03em' }}>₪{t.price}</span>
                      <span style={{ fontSize: 14, color: '#5C6961', fontWeight: 600 }}> / חודש</span>
                    </div>

                    <p style={{ color: '#5C6961', fontSize: 13.5, margin: '0 0 20px', lineHeight: 1.6 }}>{t.desc}</p>

                    <a
                      href="/register"
                      style={{
                        display: 'block', textAlign: 'center', padding: '11px 0', borderRadius: 8,
                        background: t.best ? PINK : `${PINK}12`,
                        color:      t.best ? '#fff' : PINK_DARK,
                        fontSize: 14, fontWeight: 700, textDecoration: 'none',
                        border: `1px solid ${t.best ? PINK : `${PINK}2A`}`,
                      }}
                    >
                      הרשמה ←
                    </a>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ════════════════════════════ WHY US ════════════════════════════ */}
      <section id="why" style={{ background: GREEN, padding: '88px 24px' }}>
        <div style={{ maxWidth: 1060, margin: '0 auto', textAlign: 'center' }}>
          <span style={{ background: `${PINK}28`, color: PINK_LIGHT, borderRadius: 20, padding: '5px 18px', fontSize: 12, fontWeight: 700, letterSpacing: '0.05em' }}>
            למה טבע בייק?
          </span>
          <h2 style={{ color: '#fff', fontSize: 'clamp(1.9rem, 3.5vw, 2.8rem)', fontWeight: 900, margin: '14px 0 52px', letterSpacing: '-0.025em' }}>
            חוויה מקצועית. תוצאות אמיתיות.
          </h2>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))', gap: 20, textAlign: 'right' }}>
            {[
              { icon: '🏆', title: 'מדריכים מוסמכים', body: 'כל המדריכים מוסמכים בטכניקת גרביטי ובעלי ניסיון רב עם ילדים ומבוגרים' },
              { icon: '🛡️', title: 'בטיחות קודמת לכל', body: 'ציוד בטיחות מתקדם, מסלולים מותאמים לגיל ורמה, ותמיד בנוכחות מדריך' },
              { icon: '📊', title: 'מעקב התקדמות', body: 'דוחות נוכחות בזמן אמת ותקשורת שקופה עם ההורים על התפתחות הילד' },
              { icon: '🌿', title: '4 סניפים בגליל', body: 'משגב, ביריה, מטה אשר ופרוד-אמירים — חוגים קרוב לבית ברחבי הגליל' },
            ].map(f => (
              <div
                key={f.title}
                className="feature-card"
                style={{ background: GREEN_M, borderRadius: 16, padding: 28, border: '1px solid rgba(255,255,255,0.05)' }}
              >
                <div style={{ width: 54, height: 54, borderRadius: 14, background: `${PINK}28`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26, marginBottom: 18 }}>
                  {f.icon}
                </div>
                <h3 style={{ color: '#fff', fontSize: 17, fontWeight: 800, margin: '0 0 10px' }}>{f.title}</h3>
                <p style={{ color: 'rgba(255,255,255,0.72)', fontSize: 14, lineHeight: 1.75, margin: 0 }}>{f.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ════════════════════════════ PARTNERS ════════════════════════════ */}
      <section style={{ background: '#fff', padding: '60px 24px', borderTop: '1px solid #EAE6E1' }}>
        <p style={{ textAlign: 'center', color: '#5C6961', fontSize: 11, fontWeight: 700, letterSpacing: '0.12em', margin: '0 0 32px' }}>
          שותפים שלנו
        </p>
        <div style={{ maxWidth: 720, margin: '0 auto', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 60, flexWrap: 'wrap' }}>
          {[
            { src: '/logos/bh.png',      alt: 'BH Bikes',  h: 46 },
            { src: '/logos/ktm.png',     alt: 'KTM',       h: 58 },
            { src: '/logos/whistle.png', alt: 'Whistle',   h: 54, dark: true },
          ].map(p => (
            <a
              key={p.alt}
              href="https://www.motosport-bicycle.co.il/"
              target="_blank"
              rel="noopener noreferrer"
              style={{ display: 'block', transition: 'opacity .25s, transform .25s', opacity: 0.42 }}
              onMouseEnter={e => { const el = e.currentTarget as HTMLElement; el.style.opacity='1'; el.style.transform='scale(1.06)' }}
              onMouseLeave={e => { const el = e.currentTarget as HTMLElement; el.style.opacity='0.42'; el.style.transform='scale(1)' }}
            >
              <img
                src={p.src}
                alt={p.alt}
                style={{ height: p.h, objectFit: 'contain', display: 'block', ...(p.dark ? { background: '#1a1a1a', borderRadius: 6, padding: '5px 10px' } : {}) }}
              />
            </a>
          ))}
        </div>
      </section>

      {/* ════════════════════════════ FOOTER ════════════════════════════ */}
      <footer style={{ background: DARK, padding: '64px 24px 32px', color: 'rgba(255,255,255,0.55)' }}>
        <div style={{ maxWidth: 1100, margin: '0 auto' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(210px,1fr))', gap: 44, marginBottom: 52 }}>

            {/* Brand */}
            <div>
              <img src="/logo.png" alt="Tev Bike" style={{ height: 48, borderRadius: 6, marginBottom: 18, display: 'block' }} />
              <p style={{ fontSize: 14, lineHeight: 1.75, margin: '0 0 20px', color: 'rgba(255,255,255,0.72)', maxWidth: 220 }}>
                חוגי רכיבת שטח מקצועיים לילדים ומבוגרים ברחבי הגליל המערבי
              </p>
              <div style={{ display: 'flex', gap: 8 }}>
                {[
                  { href: '#', emoji: '📘', label: 'Facebook' },
                  { href: '#', emoji: '📸', label: 'Instagram' },
                  { href: '#', emoji: '🎬', label: 'YouTube' },
                ].map(s => (
                  <a
                    key={s.label}
                    href={s.href}
                    aria-label={s.label}
                    style={{ width: 38, height: 38, borderRadius: 9, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 17, textDecoration: 'none', transition: 'background .2s' }}
                    onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = `${PINK}28`}
                    onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.06)'}
                  >
                    {s.emoji}
                  </a>
                ))}
              </div>
            </div>

            {/* Quick links */}
            <div>
              <h4 style={{ color: '#fff', fontSize: 14, fontWeight: 700, margin: '0 0 18px', letterSpacing: '0.05em' }}>ניווט מהיר</h4>
              {[
                { label: '🏠 המועדון החדש ומנויים', href: '/club' },
                { label: 'מורזין נוער 2027', href: '/morzine-2027' },
                { label: 'טבע בייק אקדמי', href: '/instructors-course' },
                { label: 'חוגים',    href: '#classes'  },
                { label: 'לוח שנה',  href: '/calendar' },
                { label: 'בתי ספר',  href: '/schools'  },
                { label: 'תקנון',    href: '/terms'    },
                { label: 'ביטול עסקה', href: '/cancel' },
                { label: 'הרשמה',   href: '/register' },
                { label: 'למה אנחנו', href: '#why'    },
                { label: 'חנות',     href: '/shop'    },
                { label: 'ניהול',    href: '/admin'    },
              ].map(l => (
                <div key={l.label} style={{ marginBottom: 10 }}>
                  <a
                    href={l.href}
                    style={{ color: 'rgba(255,255,255,0.72)', fontSize: 14, textDecoration: 'none', transition: 'color .2s' }}
                    onMouseEnter={e => (e.currentTarget as HTMLElement).style.color = PINK_LIGHT}
                    onMouseLeave={e => (e.currentTarget as HTMLElement).style.color = 'rgba(255,255,255,0.72)'}
                  >
                    {l.label} →
                  </a>
                </div>
              ))}
            </div>

            {/* Branches */}
            <div>
              <h4 style={{ color: '#fff', fontSize: 14, fontWeight: 700, margin: '0 0 18px', letterSpacing: '0.05em' }}>סניפים</h4>
              {(['משגב', 'ביריה', 'מטה אשר', 'פרוד-אמירים', 'חיפה'] as const).map(b => (
                <div key={b} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: BRANCH_COLOR[b], flexShrink: 0, boxShadow: `0 0 6px ${BRANCH_COLOR[b]}` }} />
                  <span style={{ fontSize: 14 }}>{b}</span>
                </div>
              ))}
            </div>

            {/* Contact */}
            <div>
              <h4 style={{ color: '#fff', fontSize: 14, fontWeight: 700, margin: '0 0 18px', letterSpacing: '0.05em' }}>צור קשר</h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <a
                  href="https://wa.me/972584708084?text=%D7%94%D7%99%D7%99%2C%20%D7%90%D7%A0%D7%99%20%D7%9E%D7%A2%D7%95%D7%A0%D7%99%D7%99%D7%9F%2F%D7%AA%20%D7%9C%D7%A9%D7%9E%D7%95%D7%A2%20%D7%A4%D7%A8%D7%98%D7%99%D7%9D%20%D7%A2%D7%9C%20%D7%94%D7%97%D7%95%D7%92%D7%99%D7%9D"
                  style={{ color: 'rgba(255,255,255,0.72)', fontSize: 14, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10, transition: 'color .2s' }}
                  onMouseEnter={e => (e.currentTarget as HTMLElement).style.color = '#25D366'}
                  onMouseLeave={e => (e.currentTarget as HTMLElement).style.color = 'rgba(255,255,255,0.72)'}
                >
                  <span style={{ width: 30, height: 30, borderRadius: 8, background: '#25D36622', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16 }}>💬</span>
                  WhatsApp
                </a>
                <a
                  href="mailto:info@tevabike.com"
                  style={{ color: 'rgba(255,255,255,0.72)', fontSize: 14, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10, transition: 'color .2s' }}
                  onMouseEnter={e => (e.currentTarget as HTMLElement).style.color = PINK_LIGHT}
                  onMouseLeave={e => (e.currentTarget as HTMLElement).style.color = 'rgba(255,255,255,0.72)'}
                >
                  <span style={{ width: 30, height: 30, borderRadius: 8, background: `${PINK}22`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16 }}>✉️</span>
                  info@tevabike.com
                </a>
                <a
                  href="https://waze.com/ul/hsvc4fmkzh"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: 'rgba(255,255,255,0.72)', fontSize: 14, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10, transition: 'color .2s' }}
                  onMouseEnter={e => (e.currentTarget as HTMLElement).style.color = '#33ccff'}
                  onMouseLeave={e => (e.currentTarget as HTMLElement).style.color = 'rgba(255,255,255,0.72)'}
                >
                  <span style={{ width: 30, height: 30, borderRadius: 8, background: '#33ccff22', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16 }}>📍</span>
                  הגעה (Waze)
                </a>
              </div>
            </div>
          </div>

          {/* Bottom bar */}
          <div style={{ borderTop: `1px solid rgba(212,40,138,0.18)`, paddingTop: 26, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
              <span style={{ color: 'rgba(255,255,255,0.72)', fontSize: 12 }}>
                © {new Date().getFullYear()} טבע בייק. כל הזכויות שמורות.
              </span>
              <a
                href="/privacy"
                style={{ color: 'rgba(255,255,255,0.72)', fontSize: 12, textDecoration: 'none', transition: 'color .2s' }}
                onMouseEnter={e => (e.currentTarget as HTMLElement).style.color = PINK_LIGHT}
                onMouseLeave={e => (e.currentTarget as HTMLElement).style.color = 'rgba(255,255,255,0.72)'}
              >
                מדיניות פרטיות
              </a>
              <a href="/accessibility" style={{ color: 'rgba(255,255,255,0.72)', fontSize: 12, textDecoration: 'none' }}>
                הצהרת נגישות
              </a>
              <a
                href="/terms"
                style={{ color: 'rgba(255,255,255,0.72)', fontSize: 12, textDecoration: 'none', transition: 'color .2s' }}
                onMouseEnter={e => (e.currentTarget as HTMLElement).style.color = PINK_LIGHT}
                onMouseLeave={e => (e.currentTarget as HTMLElement).style.color = 'rgba(255,255,255,0.72)'}
              >
                תקנון
              </a>
            </div>
            <a
              href="/cancel"
              style={{ color: '#fff', fontSize: 16, fontWeight: 800, textDecoration: 'underline', border: '2px solid #fff', borderRadius: 8, padding: '10px 20px' }}
            >
              ביטול עסקה
            </a>
            <span style={{ color: PINK_LIGHT, fontSize: 12, fontWeight: 600 }}>
              Made with ❤️ in the Galilee
            </span>
          </div>
        </div>
      </footer>

      {/* ════════════════════════════ WHATSAPP BUTTON ════════════════════════════ */}
      <a
       href="https://wa.me/972584708084?text=%D7%94%D7%99%D7%99%2C%20%D7%9E%D7%A2%D7%95%D7%A0%D7%99%D7%99%D7%9F%20%D7%91%D7%A4%D7%A8%D7%98%D7%99%D7%9D"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="שלחו לנו הודעה בוואטסאפ"
        style={{
         position: 'fixed', bottom: 88, left: 24, zIndex: 999,
          width: 58, height: 58, borderRadius: '50%',
          background: '#25D366',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 26, textDecoration: 'none',
          boxShadow: '0 6px 26px rgba(37,211,102,0.48)',
          transition: 'transform .2s, box-shadow .2s',
        }}
        onMouseEnter={e => { const el = e.currentTarget as HTMLElement; el.style.transform='scale(1.12)'; el.style.boxShadow='0 10px 32px rgba(37,211,102,0.6)' }}
        onMouseLeave={e => { const el = e.currentTarget as HTMLElement; el.style.transform='scale(1)'; el.style.boxShadow='0 6px 26px rgba(37,211,102,0.48)' }}
      >
        💬
      </a>

    </main>
  )
}

// ─── South trip 26–28.1.2027 promo (home page) ──────────────────────────────
// Flyer on one side, the essentials on the other; the card links to /darom-2027.
function DaromPromo() {
  const NIGHT = '#0B1628', SAND = '#D9A25F', YELLOW = '#F5BF1A'
  // Lowest price from the coordinator's paid-events screen (not hard-coded).
  const [from, setFrom] = useState<number | null>(null)
  useEffect(() => {
    fetch('/api/paid-events/darom-2027')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const ps = (d?.prices ?? []).map((p: { price: number }) => Number(p.price)).filter((n: number) => n > 0)
        if (ps.length) setFrom(Math.min(...ps))
      })
      .catch(() => {})
  }, [])
  return (
    <section style={{ background: DARK, padding: '48px 20px 0' }}>
      <a
        href="/darom-2027"
        style={{
          display: 'flex', flexWrap: 'wrap', alignItems: 'center', maxWidth: 960, margin: '0 auto',
          textDecoration: 'none', color: '#fff', borderRadius: 18, overflow: 'hidden',
          border: `1px solid ${SAND}88`, background: NIGHT, boxShadow: `0 0 32px ${SAND}33`,
        }}
      >
        <img
          src="/trips/darom-2027-v4.jpg"
          alt="פלייר טיול הדרום של טבע בייק, 26–28.1.2027"
          style={{ flex: '1 1 260px', maxWidth: 380, width: '100%', aspectRatio: '1086 / 1248', objectFit: 'cover', display: 'block', margin: '0 auto' }}
        />
        <div style={{ flex: '1 1 300px', padding: '28px 24px 32px', textAlign: 'center' }}>
          <div style={{ color: SAND, fontSize: 13, fontWeight: 800, letterSpacing: '0.08em', marginBottom: 6 }}>
            🏜️ חדש · טיול למבוגרים
          </div>
          <h2 style={{ margin: '0 0 6px', fontSize: 'clamp(1.8rem,4.5vw,2.6rem)', fontWeight: 900 }}>טיול הדרום</h2>
          <div dir="ltr" style={{ color: YELLOW, fontSize: 'clamp(1.4rem,3.5vw,1.9rem)', fontWeight: 900, marginBottom: 12 }}>
            26–28.1.2027
          </div>
          <p style={{ margin: '0 0 8px', color: 'rgba(255,255,255,0.75)', fontSize: 15 }}>
            שחרות · יוטבתה · נאות סמדר · הללויה
          </p>
          <p style={{ margin: '0 0 20px', color: 'rgba(255,255,255,0.75)', fontSize: 15 }}>
            3 ימי רכיבה · עד 40 ק״מ ביום · אופניים רגילים או חשמליים{from ? ` · מ-${from.toLocaleString('he-IL')} ₪` : ''}
          </p>
          <span className="btn-primary" style={{ display: 'inline-block' }}>לפרטים והרשמה ←</span>
        </div>
      </a>
    </section>
  )
}

// ─── Morzine youth 2027 promo (home page) ────────────────────────────────────
// מספר המקומות במחיר השקה נטען חי מה-API של דף מורזין
function MorzineYouthPromo() {
  const [slotsLeft, setSlotsLeft] = useState<number | null>(null)
  const [earlyBirdPrice, setEarlyBirdPrice] = useState(13200)
  const [regularPrice, setRegularPrice] = useState(13800)

  useEffect(() => {
    fetch('/api/morzine-youth-register')
      .then(r => r.json())
      .then(d => {
        if (d.ok) {
          setSlotsLeft(d.earlyBirdSlotsLeft)
          setEarlyBirdPrice(d.earlyBirdPrice)
          setRegularPrice(d.regularPrice)
        }
      })
      .catch(() => {})
  }, [])

  return (
    <section style={{ background: DARK, padding: '48px 20px' }}>
      <a
        href="/morzine-2027"
        style={{
          display: 'block', maxWidth: 960, margin: '0 auto', textDecoration: 'none', color: '#fff',
          borderRadius: 18, overflow: 'hidden', border: `1px solid ${PINK}`,
          background: GREEN, boxShadow: `0 0 32px ${PINK}33`,
        }}
      >
        <img
          src="/morzine-youth-banner.png"
          alt="חופשת רכיבה לנוער במורזין 2027"
          style={{ width: '100%', aspectRatio: '4 / 1', objectFit: 'cover', display: 'block' }}
        />
        <div style={{ padding: '24px 22px 28px', textAlign: 'center' }}>
          <div style={{ color: PINK_LIGHT, fontSize: 13, fontWeight: 800, letterSpacing: '0.08em', marginBottom: 6 }}>
            🇫🇷 חדש · קיץ 2027
          </div>
          <h2 style={{ margin: '0 0 8px', fontSize: 'clamp(1.6rem,4vw,2.3rem)', fontWeight: 900 }}>
            מורזין נוער 2027
          </h2>
          <p style={{ margin: '0 0 16px', color: 'rgba(255,255,255,0.7)', fontSize: 15 }}>
            חופשת רכיבה לנוער בהרי האלפים · <span dir="ltr" style={{ whiteSpace: 'nowrap' }}>05.07–19.07.2027</span> · לא כולל טיסה
          </p>
          {slotsLeft !== null && slotsLeft > 0 && (
            <p style={{ margin: '0 0 18px', fontSize: 16, fontWeight: 800 }}>
              🔥 רק 8 הנרשמים הראשונים: {earlyBirdPrice.toLocaleString()} ₪ במקום {regularPrice.toLocaleString()} ₪
              <br />
              <span style={{ color: PINK_LIGHT }}>נשארו עוד {slotsLeft} מקומות במחיר השקה</span>
            </p>
          )}
          <span className="btn-primary" style={{ display: 'inline-block' }}>לפרטים והרשמה ←</span>
        </div>
      </a>
    </section>
  )
}
