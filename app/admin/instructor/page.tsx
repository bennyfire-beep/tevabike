'use client'
// app/admin/instructor/page.tsx — v4: add-existing-rider search + "קבע כחבר
// קבוע" checkbox + 🗑 remove-from-group, synced from the coordinator
// attendance screen ("➕ הוסף חניך" now opens a search panel; "➕ חניך חדש"
// moved inside it as the fallback for someone truly new to the system)
import ExtraInstructorDialog, { type InstructorAnswer } from '@/components/ExtraInstructorDialog'
import { creditedIds, needsMoreInstructors } from '@/lib/lesson-pay'
import WorkAgreements from '@/components/WorkAgreements'
import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import RiderForm from '@/components/RiderForm'
import { resolveGroupId, loadRegister } from '@/lib/rider-groups'
import { clearAdminSession } from '@/lib/auth-actions'
import { today as localToday, monthLabel as fmtMonth, currentMonth, monthBounds } from '@/lib/month'
import { rowForRole } from '@/lib/roles'
import { GEFEN_HOURLY_RATE } from '@/lib/attendance'
import { isGefenUser, isGefenPaid, createGefenSession, notifyGefenSchool, parseChildrenNames, GEFEN_LESSON_OPTIONS, GEFEN_SCHOOLS, gefenLessonLabel } from '@/lib/gefen-access'
import { isBenny } from '@/lib/salary-access'

// ─────────────────────────────────────────────────────────────────────────────
// Instructor screen — for a SIGNED-IN instructor.
//
// There is no "who is teaching today?" name picker any more, here or anywhere
// else — it was retired deliberately, not moved. The instructor is identified
// by their login: admin_roles.user_id = auth.uid(). Everything below assumes a
// signed-in user and the page redirects to /admin/login when there isn't one.
//
// Mobile-first, big thumb-friendly targets, purple / black / pink branding,
// built to WCAG 2.1: real <button> elements for keyboard nav, aria labels /
// aria-pressed on toggles, text+icon (not colour alone) to convey state, and
// high-contrast colours on the dark background.
//
// Three tabs for everyone, plus a fourth for the people on GEFEN_USERS:
//
//   אימונים        — today's sessions first (mine, then everyone else's,
//                    because instructors cover for each other), then my usual
//                    groups, then every group in the club across all branches.
//                    Picking any of them opens the register; a group with no
//                    session today gets one opened for it server-side.
//                    Above them, "➕ דיווח שעות עבודה": the instructor's own
//                    non-lesson hours (מחסן, עבודה מועדון...), filed through
//                    /api/instructor/report-hours — see WorkHoursSection.
//   התלמידים שלי   — the riders of the groups I teach.
//   המשכורת שלי    — this month's pay, mine only.
//   ★ גפן          — GEFEN_PEOPLE only (lib/gefen-access.ts): Benny, Tal,
//                    Ofir. Logs a special activity session per school/date:
//                    school, lesson length (45 min = ₪90 / 1.5h = ₪180)
//                    (class_sessions.is_gefen) and — required, no save
//                    without them — the names of the children present
//                    (class_sessions.gefen_children). Benny's entries record
//                    the same way but are never priced (gefenRateFor → 0).
//
// The last two, plus opening a register, are served by service-role routes that
// resolve the instructor from the access token rather than from anything this
// page sends — see lib/instructor-identity.ts. RLS on staff_pay stays shut: no
// instructor can read another instructor's pay, and there is no request shape
// that would return it.
//
// "➕ חניך חדש" is RiderForm's contract: מבוגר/ילד at the top (defaulted from
// the open group's own kind), payment_status='unpaid', a lead opened in
// "מתעניינים", Tal's email — see /api/staff-lead — and a post-save WhatsApp
// welcome screen (manual send, the API isn't approved yet). Adding a rider
// updates this screen's own attendance list immediately, without leaving it.
//
// Instructors on the per_km travel arrangement also report where they travelled
// from and how far, once for the day. Neither their arrangement nor their rate
// is readable with the anon key, so that card is driven by two service-role
// routes (travel-status / travel-save) which return the instructor's own km and
// nothing else off staff_pay.
//
// House rule, learned the hard way: no `!` non-null assertions in components.
// Under reactCompiler they turn a null into a white screen instead of a
// harmless empty render. Read the value into a local and check it.
// ─────────────────────────────────────────────────────────────────────────────

// Brand palette
const C = {
  bg:        '#0d0b10',
  surface:   '#1a1320',
  surface2:  '#241a2e',
  border:    '#3a2f47',
  purple:    '#a855f7',
  purpleSoft:'#c4b5fd',
  pink:      '#ec4899',
  pinkSoft:  '#f9a8d4',
  text:      '#f5f3f7',
  muted:     '#b6a7c9',
  present:   '#4ade80',
  absent:    '#f87171',
  unpaid:    '#f0b90b',
}
const FONT = 'Heebo, Arial, sans-serif'

const DAY_NAMES = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת']

// The signed-in instructor's own staff row. email comes straight from the
// Supabase Auth user, not admin_roles — it's only used to gate the ★ גפן tab.
type Account = { id: string; name: string; branch: string | null; role: string; email: string }

type Session = {
  id: string
  class_name: string
  branch: string
  session_date: string
  instructor_id: string | null
  group_id: string | null
  start_time: string | null
  duration: number | null
  type: 'regular' | 'special' | null
  instructor_ids: string[] | null
  created_via?: string | null
  is_combined?: boolean | null
}
type Group = {
  id: string
  name: string
  branch: string | null
  days: string | null
  days_of_week: number[] | null
  start_time: string | null
  level: string | null
  // 'adults' | 'kids' | null — used only to default RiderForm's מבוגר/ילד
  // toggle to whichever this group actually is.
  type: 'adults' | 'kids' | null
}
type Rider = {
  id: string
  full_name: string
  phone: string | null
  // 'unpaid' | 'paid' | null. RiderForm stamps 'unpaid' on anyone added in the
  // field; null on riders who predate the column.
  payment_status: string | null
}
type TravelDay = { origin: string; km: number }
type TravelStatus = { is_per_km: boolean; today: TravelDay | null; last: TravelDay | null }

type Tab = 'sessions' | 'students' | 'salary' | 'gefen'

// One row logged in the ★ גפן tab.
type GefenEntry = {
  id: string
  session_date: string
  branch: string | null   // school name
  duration: number | null // lesson length in 45-minute units: 1 or 2
  gefen_children: string[] | null
  created_at: string | null
}

type Student = {
  id: string
  name: string
  group: string
  branch: string | null
  parentPhone: string | null
  phone: string | null
}

type PayKind = 'base' | 'regular' | 'special' | 'travel' | 'activity'
type PayItem = {
  key: string
  kind: PayKind
  label: string
  branch: string | null
  date: string | null
  present: number | null
  pay: number
}
type PayReport = {
  month: string
  /** False when this instructor has no staff_pay row — no wage arranged. */
  hasPay: boolean
  items: PayItem[]
  lessonCount: number
  specialCount: number
  workDays: number
  total: number
  payModel: { model: string; flat: number; low: number; mid: number | null; high: number; threshold: number; threshold2: number | null }
}

// ── Formatting ──────────────────────────────────────────────────────────────
const fmtTime = (t: string | null) => (t ? t.slice(0, 5) : '')
const fmtMoney = (n: number) => `₪${n.toLocaleString('he-IL')}`
// Noon, so the date can't slide a day when the string is read as UTC.
const fmtDay = (d: string) =>
  new Date(d + 'T12:00:00').toLocaleDateString('he-IL', { day: 'numeric', month: 'short' })
// Month naming and "what day is it" come from lib/month.ts — the same helpers
// the pay routes and the coordinator report use, so no screen can disagree with
// another about where a month starts or ends.
function groupDays(g: Group): string {
  const dow = g.days_of_week
  if (dow && dow.length > 0) {
    return dow.slice().sort((a, b) => a - b).map(d => DAY_NAMES[d] ?? '').filter(Boolean).join(', ')
  }
  return g.days ?? ''
}

// The token the personal routes authenticate with.
async function accessToken(): Promise<string | null> {
  const { data } = await supabase.auth.getSession()
  return data?.session?.access_token ?? null
}
async function authHeaders(): Promise<Record<string, string> | null> {
  const token = await accessToken()
  return token ? { Authorization: `Bearer ${token}` } : null
}

const PAY_BADGE: Record<PayKind, { text: string; color: string }> = {
  base:    { text: '💼 קבוע',   color: '#f0b90b' },
  travel:  { text: '🚗 נסיעות', color: '#81d4fa' },
  special: { text: '★ מיוחדת',  color: '#c084fc' },
  activity: { text: '✍️ סוכם מראש', color: '#4ade80' },
  regular: { text: '',          color: C.muted   },
}

// ── Page chrome ─────────────────────────────────────────────────────────────
// Module level so it stays a stable component type — nesting it inside the page
// would remount the whole subtree on every state change (worse under the React
// Compiler).
function Shell({
  account, onLogout, sub, children,
}: {
  account: Account | null
  onLogout: () => void
  sub?: string
  children: React.ReactNode
}) {
  return (
    <div dir="rtl" style={{ fontFamily: FONT, background: C.bg, minHeight: '100vh', color: C.text }}>
      <header style={{ background: `linear-gradient(90deg, ${C.surface}, ${C.surface2})`, borderBottom: `1px solid ${C.border}`, padding: '16px 18px', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 22, fontWeight: 900, color: C.purpleSoft }}>🚵 טבע בייק</span>
        <span style={{ background: C.pink, color: '#0d0b10', padding: '4px 12px', borderRadius: 20, fontSize: 14, fontWeight: 800 }}>מדריך</span>
        {account && (
          <button
            onClick={onLogout}
            style={{ marginInlineStart: 'auto', minHeight: 44, background: 'transparent', border: `1px solid ${C.border}`, color: C.purpleSoft, borderRadius: 12, padding: '8px 16px', fontFamily: FONT, fontSize: 15, fontWeight: 700, cursor: 'pointer' }}
          >
            יציאה
          </button>
        )}
      </header>
      <main style={{ maxWidth: 640, margin: '0 auto', padding: '20px 16px 48px' }}>
        {sub && <p style={{ color: C.muted, fontSize: 15, margin: '0 0 18px' }}>{sub}</p>}
        {children}
      </main>
    </div>
  )
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div dir="rtl" style={{ fontFamily: FONT, background: C.bg, minHeight: '100vh', color: C.muted, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, textAlign: 'center', fontSize: 16 }}>
      {children}
    </div>
  )
}

// ── Tabs ────────────────────────────────────────────────────────────────────
// Base set for everyone; the ★ גפן tab is appended only for GEFEN_USERS
// (see the tabsFor() call at the bottom of this file), so TabBar takes the
// list rather than reading a module-level constant.
const BASE_TABS: Array<{ id: Tab; label: string }> = [
  { id: 'sessions', label: '🗓️ אימונים' },
  { id: 'students', label: '🚵 התלמידים שלי' },
  { id: 'salary',   label: '💰 המשכורת שלי' },
]
const GEFEN_TAB: { id: Tab; label: string } = { id: 'gefen', label: '★ גפן' }

function tabsFor(email: string): Array<{ id: Tab; label: string }> {
  return isGefenUser(email) ? [...BASE_TABS, GEFEN_TAB] : BASE_TABS
}

function TabBar({ tabs, tab, onPick }: { tabs: Array<{ id: Tab; label: string }>; tab: Tab; onPick: (t: Tab) => void }) {
  return (
    <nav aria-label="מסכי המדריך" style={{ display: 'flex', gap: 8, marginBottom: 20, flexWrap: 'wrap' }}>
      {tabs.map(t => {
        const on = t.id === tab
        return (
          <button
            key={t.id}
            onClick={() => onPick(t.id)}
            aria-current={on ? 'page' : undefined}
            style={{
              flex: '1 1 40%', minHeight: 48, whiteSpace: 'nowrap',
              background: on ? C.purple : C.surface,
              color: on ? '#0d0b10' : C.purpleSoft,
              border: `1px solid ${on ? C.purple : C.border}`,
              borderRadius: 14, padding: '0 16px',
              fontFamily: FONT, fontSize: 15, fontWeight: 800, cursor: 'pointer',
            }}
          >
            {t.label}
          </button>
        )
      })}
    </nav>
  )
}

// ── One tappable row, shared by the session and group lists ─────────────────
function PickRow({
  title, meta, tag, tagColor, onClick, busy,
}: {
  title: string
  meta: string
  tag?: string
  tagColor?: string
  onClick: () => void
  busy?: boolean
}) {
  return (
    <button
      onClick={onClick}
      disabled={busy}
      style={{ minHeight: 72, width: '100%', display: 'flex', alignItems: 'center', gap: 12, background: C.surface, border: `1px solid ${C.border}`, borderRadius: 18, padding: '14px 18px', fontFamily: FONT, cursor: busy ? 'default' : 'pointer', textAlign: 'start', opacity: busy ? 0.6 : 1 }}
    >
      <span style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0, flex: 1 }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 18, fontWeight: 800, color: C.text }}>{title}</span>
          {tag && (
            <span style={{ background: `${tagColor ?? C.purple}22`, color: tagColor ?? C.purpleSoft, borderRadius: 10, padding: '1px 9px', fontSize: 12, fontWeight: 700 }}>
              {tag}
            </span>
          )}
        </span>
        {meta && <span style={{ fontSize: 13.5, color: C.muted }}>{meta}</span>}
      </span>
      <span aria-hidden="true" style={{ color: C.pinkSoft, fontSize: 26, fontWeight: 900 }}>‹</span>
    </button>
  )
}

function ListBlock({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section style={{ marginBottom: 26 }}>
      <h2 style={{ fontSize: 17, fontWeight: 900, margin: '0 0 2px', color: C.purpleSoft }}>{title}</h2>
      {hint && <p style={{ color: C.muted, fontSize: 13, margin: '0 0 12px' }}>{hint}</p>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: hint ? 0 : 12 }}>{children}</div>
    </section>
  )
}

// ── "התלמידים שלי" ──────────────────────────────────────────────────────────
function StudentsSection({
  students, loading, error, onRetry,
}: {
  students: Student[] | null
  loading: boolean
  error: string
  onRetry: () => void
}) {
  const list = students ?? []
  const groups: Array<{ name: string; branch: string | null; rows: Student[] }> = []
  for (const s of list) {
    const last = groups[groups.length - 1]
    if (last && last.name === s.group) last.rows.push(s)
    else groups.push({ name: s.group, branch: s.branch, rows: [s] })
  }

  return (
    <section aria-label="התלמידים שלי">
      <h1 style={{ fontSize: 24, fontWeight: 900, margin: '0 0 4px' }}>התלמידים שלי</h1>
      <p style={{ color: C.muted, fontSize: 15, margin: '0 0 20px' }}>
        {loading ? 'טוען...' : `${list.length} חניכים · ${groups.length} קבוצות`}
      </p>

      {error ? (
        <div style={{ background: C.surface, border: `1px solid ${C.absent}66`, borderRadius: 18, padding: 28, textAlign: 'center' }}>
          <p role="alert" style={{ color: C.absent, fontSize: 16, margin: '0 0 16px' }}>{error}</p>
          <button onClick={onRetry} style={{ minHeight: 48, background: C.surface2, border: `1px solid ${C.border}`, color: C.purpleSoft, borderRadius: 14, padding: '0 22px', fontFamily: FONT, fontSize: 16, fontWeight: 800, cursor: 'pointer' }}>
            נסה שוב
          </button>
        </div>
      ) : loading ? (
        <p style={{ color: C.muted, textAlign: 'center', padding: 40, fontSize: 16 }}>טוען תלמידים...</p>
      ) : list.length === 0 ? (
        <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 18, padding: 40, textAlign: 'center' }}>
          <div style={{ fontSize: 44, marginBottom: 10 }} aria-hidden="true">🚵</div>
          <p style={{ color: C.muted, fontSize: 17, margin: 0 }}>לא נמצאו חניכים בקבוצות שלך</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {groups.map(g => (
            <div key={g.name} style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 18, overflow: 'hidden' }}>
              <div style={{ background: C.surface2, borderBottom: `1px solid ${C.border}`, padding: '12px 18px', display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 18, fontWeight: 900, color: C.purpleSoft }}>{g.name}</span>
                {g.branch && <span style={{ fontSize: 13, color: C.muted }}>📍 {g.branch}</span>}
                <span style={{ marginInlineStart: 'auto', fontSize: 13, color: C.muted }}>{g.rows.length} חניכים</span>
              </div>
              <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                {g.rows.map((s, i) => {
                  const phone = s.parentPhone ?? s.phone
                  return (
                    <li key={s.id + g.name} style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: '12px 18px', borderTop: i === 0 ? 'none' : `1px solid ${C.border}` }}>
                      <span style={{ flex: 1, minWidth: 140, fontSize: 17, fontWeight: 700, color: C.text }}>{s.name}</span>
                      {phone ? (
                        <a
                          href={`tel:${phone}`}
                          aria-label={`התקשרות להורה של ${s.name}`}
                          style={{ minHeight: 44, display: 'inline-flex', alignItems: 'center', gap: 6, background: C.surface2, border: `1px solid ${C.border}`, color: C.pinkSoft, borderRadius: 12, padding: '0 14px', fontSize: 15, fontWeight: 700, textDecoration: 'none', direction: 'ltr' }}
                        >
                          <span aria-hidden="true">📞</span>{phone}
                        </a>
                      ) : (
                        <span style={{ fontSize: 14, color: C.muted }}>אין טלפון הורה</span>
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

// ── "המשכורת שלי" ───────────────────────────────────────────────────────────
function SalarySection({
  report, loading, error, onRetry,
}: {
  report: PayReport | null
  loading: boolean
  error: string
  onRetry: () => void
}) {
  return (
    <section aria-label="המשכורת שלי">
      <h1 style={{ fontSize: 24, fontWeight: 900, margin: '0 0 4px' }}>המשכורת שלי</h1>
      <p style={{ color: C.muted, fontSize: 15, margin: '0 0 20px' }}>
        {report ? fmtMonth(report.month) : 'החודש הנוכחי'}
      </p>

      {error ? (
        <div style={{ background: C.surface, border: `1px solid ${C.absent}66`, borderRadius: 18, padding: 28, textAlign: 'center' }}>
          <p role="alert" style={{ color: C.absent, fontSize: 16, margin: '0 0 16px' }}>{error}</p>
          <button onClick={onRetry} style={{ minHeight: 48, background: C.surface2, border: `1px solid ${C.border}`, color: C.purpleSoft, borderRadius: 14, padding: '0 22px', fontFamily: FONT, fontSize: 16, fontWeight: 800, cursor: 'pointer' }}>
            נסה שוב
          </button>
        </div>
      ) : loading || !report ? (
        <p style={{ color: C.muted, textAlign: 'center', padding: 40, fontSize: 16 }}>טוען שכר...</p>
      ) : !report.hasPay ? (
        // No staff_pay row: no wage was ever arranged for this person. Showing
        // ₪0 would read as "you earned nothing", which is a different and
        // alarming claim.
        <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 20, padding: '36px 24px', textAlign: 'center' }}>
          <div style={{ fontSize: 44, marginBottom: 12 }} aria-hidden="true">🗒️</div>
          <h2 style={{ fontSize: 19, fontWeight: 900, margin: '0 0 8px' }}>לא מוגדר לך שכר במערכת</h2>
          <p style={{ color: C.muted, fontSize: 15, margin: 0, lineHeight: 1.8 }}>
            {report.lessonCount + report.specialCount > 0
              ? `רשומים לך ${report.lessonCount + report.specialCount} אימונים החודש, אבל אין הסדר שכר מוגדר — דברו עם ההנהלה.`
              : 'אין הסדר שכר מוגדר עבורך. אם זו טעות, דברו עם ההנהלה.'}
          </p>
        </div>
      ) : (
        <>
          <div style={{ background: C.surface, border: `1px solid ${C.purple}`, borderRadius: 20, padding: '24px 20px', textAlign: 'center', marginBottom: 16 }}>
            <div style={{ fontSize: 14, color: C.muted, marginBottom: 6 }}>סה״כ לתשלום החודש</div>
            <div style={{ fontSize: 44, fontWeight: 900, color: C.present, lineHeight: 1.1 }}>{fmtMoney(report.total)}</div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 20 }}>
            {[
              { label: 'שיעורים',   value: report.lessonCount },
              { label: 'מיוחדות',   value: report.specialCount },
              { label: 'ימי עבודה', value: report.workDays },
            ].map(c => (
              <div key={c.label} style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 14, padding: '12px 8px', textAlign: 'center' }}>
                <div style={{ fontSize: 12, color: C.muted, marginBottom: 3 }}>{c.label}</div>
                <div style={{ fontSize: 22, fontWeight: 900, color: C.purpleSoft }}>{c.value}</div>
              </div>
            ))}
          </div>

          {report.payModel.model === 'by_attendance' && (
            <p style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 14, padding: '12px 16px', color: C.muted, fontSize: 14, margin: '0 0 20px', lineHeight: 1.7 }}>
              <strong style={{ color: C.text }}>כמה מקבלים על אימון</strong><br />
              עד {report.payModel.threshold - 1} ילדים: {fmtMoney(report.payModel.low)}<br />
              {report.payModel.mid != null && report.payModel.threshold2 != null && (
                <>{report.payModel.threshold}–{report.payModel.threshold2 - 1} ילדים: {fmtMoney(report.payModel.mid)}<br /></>
              )}
              {report.payModel.threshold2 ?? report.payModel.threshold} ילדים ומעלה: {fmtMoney(report.payModel.high)}<br />
              כשיש כמה מדריכים, מחלקים את הילדים ביניהם, וכל מדריך מקבל את מלוא הסכום לפי החלק שלו.
            </p>
          )}

          {report.items.length === 0 ? (
            <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 18, padding: 40, textAlign: 'center' }}>
              <div style={{ fontSize: 44, marginBottom: 10 }} aria-hidden="true">💸</div>
              <p style={{ color: C.muted, fontSize: 17, margin: 0 }}>אין עדיין שיעורים החודש</p>
            </div>
          ) : (
            <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 18, overflow: 'hidden' }}>
              {report.items.map((it, i) => {
                const badge = PAY_BADGE[it.kind]
                return (
                  <div key={it.key} style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: '13px 16px', borderTop: i === 0 ? 'none' : `1px solid ${C.border}` }}>
                    <span style={{ minWidth: 52, fontSize: 13, color: C.muted }}>{it.date ? fmtDay(it.date) : '—'}</span>
                    <span style={{ flex: 1, minWidth: 150, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 15.5, fontWeight: 700, color: C.text }}>{it.label}</span>
                      {badge.text
                        ? <span style={{ background: `${badge.color}22`, color: badge.color, borderRadius: 10, padding: '1px 9px', fontSize: 12, fontWeight: 700 }}>{badge.text}</span>
                        : it.branch && <span style={{ fontSize: 12, color: C.muted }}>📍 {it.branch}</span>}
                    </span>
                    <span style={{ fontSize: 17, fontWeight: 900, color: C.present }}>{fmtMoney(it.pay)}</span>
                  </div>
                )
              })}
              <div style={{ display: 'flex', alignItems: 'center', padding: '15px 16px', borderTop: `2px solid ${C.border}`, background: C.surface2 }}>
                <span style={{ flex: 1, fontSize: 16, fontWeight: 800, color: C.text }}>סה״כ</span>
                <span style={{ fontSize: 20, fontWeight: 900, color: C.present }}>{fmtMoney(report.total)}</span>
              </div>
            </div>
          )}

          <p style={{ color: C.muted, fontSize: 13, margin: '16px 0 0', lineHeight: 1.7 }}>
            הנתונים מחושבים לפי הדיווחים שנשמרו במערכת. שאלה על השכר? דברו עם ההנהלה.
          </p>
        </>
      )}
    </section>
  )
}

// Noon anchor again — see fmtDay above; a real timestamp doesn't need it, but
// the session_date column is a bare date and reading it as UTC risks the same
// day-early slip fmtDay exists to avoid.
const fmtClock = (iso: string) =>
  new Date(iso).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })

// ── "★ גפן" ──────────────────────────────────────────────────────────────────
// GEFEN_PEOPLE only (lib/gefen-access.ts). A school class isn't in `riders`,
// so attendance is the children's names typed in (one per line) and stored on
// the session itself. Saving is blocked until at least one name is filled in.
// `payable` decides whether this signed-in person's own entries show a
// computed wage: true for Tal and Ofir (₪90 per 45-minute lesson hour),
// false for Benny, who logs the same for the record but draws no Gefen wage.
function GefenSection({
  payable, entries, loading, error,
  school, setSchool, hours, setHours, date, setDate, startTime, setStartTime, kids, setKids,
  saving, formError, notice, onSave,
}: {
  payable: boolean
  entries: GefenEntry[]
  loading: boolean
  error: string
  school: string
  setSchool: (v: string) => void
  hours: string
  setHours: (v: string) => void
  date: string
  setDate: (v: string) => void
  startTime: string
  setStartTime: (v: string) => void
  notice: string
  kids: string
  setKids: (v: string) => void
  saving: boolean
  formError: string
  onSave: () => void
}) {
  const names = parseChildrenNames(kids)
  const units = Number(hours)
  const preview = GEFEN_LESSON_OPTIONS.some(o => o.units === units) ? units * GEFEN_HOURLY_RATE : 0
  const canSave = !saving && school.trim() !== '' && preview > 0 && names.length > 0 && /^\d{2}:\d{2}$/.test(startTime)

  const monthTotal = payable
    ? entries.reduce((sum, e) => sum + (Number(e.duration) || 0) * GEFEN_HOURLY_RATE, 0)
    : 0

  return (
    <section aria-label="גפן">
      <h1 style={{ fontSize: 24, fontWeight: 900, margin: '0 0 4px' }}>★ גפן</h1>
      <p style={{ color: C.muted, fontSize: 15, margin: '0 0 20px', lineHeight: 1.7 }}>
        {payable
          ? `דיווח נוכחות בבתי ספר בפרויקט גפן — דיווח אחד לכל שיעור: 45 דקות = ₪${GEFEN_HOURLY_RATE}, שעה וחצי = ₪${2 * GEFEN_HOURLY_RATE}.`
          : 'דיווח נוכחות ושעות בבתי ספר בפרויקט גפן, לרישום ולדוח החודשי — ללא תשלום.'}
      </p>

      <div style={{ background: C.surface, border: `1px solid ${C.purple}`, borderRadius: 20, padding: '20px 18px', marginBottom: 20 }}>
        <label htmlFor="gefen-school" style={{ display: 'block', color: C.muted, fontSize: 15, fontWeight: 700, marginBottom: 6 }}>
          בית ספר
        </label>
        <select
          id="gefen-school"
          value={school}
          onChange={e => setSchool(e.target.value)}
          required
          style={{ width: '100%', minHeight: 56, boxSizing: 'border-box', background: C.surface2, border: `1px solid ${school ? C.border : C.unpaid}`, color: school ? C.text : C.muted, borderRadius: 14, padding: '0 16px', fontFamily: FONT, fontSize: 18, marginBottom: 14 }}
        >
          <option value="">בחר בית ספר...</option>
          {GEFEN_SCHOOLS.map(s => <option key={s} value={s}>{s}</option>)}
        </select>

        <label htmlFor="gefen-date" style={{ display: 'block', color: C.muted, fontSize: 15, fontWeight: 700, marginBottom: 6 }}>
          תאריך
        </label>
        <input
          id="gefen-date"
          type="date"
          value={date}
          max={localToday()}
          onChange={e => setDate(e.target.value)}
          style={{ width: '100%', minHeight: 56, boxSizing: 'border-box', background: C.surface2, border: `1px solid ${C.border}`, color: C.text, borderRadius: 14, padding: '0 16px', fontFamily: FONT, fontSize: 18, marginBottom: 14 }}
        />

        <label htmlFor="gefen-time" style={{ display: 'block', color: C.muted, fontSize: 15, fontWeight: 700, marginBottom: 6 }}>
          שעת התחלת השיעור *
        </label>
        <input
          id="gefen-time"
          type="time"
          value={startTime}
          required
          onChange={e => setStartTime(e.target.value)}
          style={{ width: '100%', minHeight: 56, boxSizing: 'border-box', background: C.surface2, border: `1px solid ${startTime ? C.border : C.unpaid}`, color: C.text, borderRadius: 14, padding: '0 16px', fontFamily: FONT, fontSize: 18, marginBottom: 14 }}
        />
        {school === 'אסיף משגב' && (
          <p style={{ color: C.muted, fontSize: 14, margin: '-8px 0 14px' }}>
            באסיף הנוכחות נשלחת לרכז/ת השכבה לפי השעה: 08:00 ח׳ · 10:00 ז׳ · 11:40 ט׳
          </p>
        )}

        <div id="gefen-length-label" style={{ color: C.muted, fontSize: 15, fontWeight: 700, marginBottom: 6 }}>
          משך השיעור *
        </div>
        <div role="radiogroup" aria-labelledby="gefen-length-label" style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
          {GEFEN_LESSON_OPTIONS.map(o => {
            const on = units === o.units
            return (
              <button
                key={o.units}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setHours(String(o.units))}
                style={{ flex: 1, minHeight: 64, borderRadius: 14, border: `2px solid ${on ? C.purple : C.border}`, background: on ? C.purple + '33' : C.surface2, color: C.text, fontFamily: FONT, fontSize: 18, fontWeight: 900, cursor: 'pointer' }}
              >
                {on ? '✓ ' : ''}{o.label}
                {payable && <span style={{ display: 'block', fontSize: 14, fontWeight: 700, color: C.present }}>{fmtMoney(o.units * GEFEN_HOURLY_RATE)}</span>}
              </button>
            )
          })}
        </div>

        <label htmlFor="gefen-children" style={{ display: 'block', color: C.muted, fontSize: 15, fontWeight: 700, marginBottom: 6 }}>
          שמות הילדים שהשתתפו * <span style={{ fontWeight: 400 }}>(שם בכל שורה)</span>
        </label>
        <textarea
          id="gefen-children"
          value={kids}
          onChange={e => setKids(e.target.value)}
          rows={6}
          required
          aria-required="true"
          placeholder={'ישראל ישראלי\nנועה כהן\n...'}
          style={{ width: '100%', boxSizing: 'border-box', background: C.surface2, border: `1px solid ${names.length ? C.border : C.unpaid}`, color: C.text, borderRadius: 14, padding: '12px 16px', fontFamily: FONT, fontSize: 17, lineHeight: 1.6, resize: 'vertical' }}
        />
        <p style={{ color: names.length ? C.present : C.unpaid, fontSize: 14, margin: '6px 0 0', fontWeight: 700 }}>
          {names.length ? `✓ ${names.length} ילדים ברשימה` : '⚠ חובה למלא שמות ילדים — בלי שמות אי אפשר לשמור'}
        </p>

        {formError && (
          <p role="alert" style={{ color: C.absent, fontSize: 15, margin: '12px 0 0' }}>{formError}</p>
        )}
        {notice && (
          <p role="status" style={{ color: C.present, fontSize: 15, margin: '12px 0 0', fontWeight: 700 }}>{notice}</p>
        )}

        <button
          onClick={onSave}
          disabled={!canSave}
          style={{ width: '100%', marginTop: 16, minHeight: 56, background: !canSave ? C.surface2 : `linear-gradient(90deg, ${C.purple}, ${C.pink})`, color: !canSave ? C.muted : '#fff', border: 'none', borderRadius: 16, fontFamily: FONT, fontWeight: 900, fontSize: 18, cursor: !canSave ? 'default' : 'pointer' }}
        >
          {saving ? 'שומר...' : '💾 שמירת דיווח'}
        </button>
      </div>

      <h2 style={{ fontSize: 17, fontWeight: 900, margin: '0 0 12px', color: C.purpleSoft }}>הדיווחים שלי</h2>

      {error ? (
        <p role="alert" style={{ color: C.absent, fontSize: 15 }}>{error}</p>
      ) : loading ? (
        <p style={{ color: C.muted, textAlign: 'center', padding: 30, fontSize: 16 }}>טוען...</p>
      ) : entries.length === 0 ? (
        <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 18, padding: 32, textAlign: 'center' }}>
          <p style={{ color: C.muted, fontSize: 16, margin: 0 }}>עדיין אין דיווחים החודש</p>
        </div>
      ) : (
        <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 18, overflow: 'hidden' }}>
          {entries.map((e, i) => (
            <div key={e.id} style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: '13px 16px', borderTop: i === 0 ? 'none' : `1px solid ${C.border}` }}>
              <span style={{ minWidth: 90, fontSize: 13, color: C.muted }}>
                {fmtDay(e.session_date)}{e.created_at ? ` · ${fmtClock(e.created_at)}` : ''}
              </span>
              <span style={{ flex: 1, minWidth: 130, fontSize: 15.5, fontWeight: 700, color: C.text }}>{e.branch ?? '—'}</span>
              <span style={{ fontSize: 14, color: C.muted }}>{gefenLessonLabel(e.duration)} · {e.gefen_children?.length ?? 0} ילדים</span>
              {e.gefen_children && e.gefen_children.length > 0 && (
                <span style={{ flexBasis: '100%', fontSize: 13, color: C.muted, lineHeight: 1.6 }}>{e.gefen_children.join(' · ')}</span>
              )}
              {payable && (
                <span style={{ fontSize: 17, fontWeight: 900, color: C.present }}>
                  {fmtMoney((Number(e.duration) || 0) * GEFEN_HOURLY_RATE)}
                </span>
              )}
            </div>
          ))}
          {payable && (
            <div style={{ display: 'flex', alignItems: 'center', padding: '15px 16px', borderTop: `2px solid ${C.border}`, background: C.surface2 }}>
              <span style={{ flex: 1, fontSize: 16, fontWeight: 800, color: C.text }}>סה״כ החודש</span>
              <span style={{ fontSize: 20, fontWeight: 900, color: C.present }}>{fmtMoney(monthTotal)}</span>
            </div>
          )}
        </div>
      )}
    </section>
  )
}

// ── "➕ דיווח שעות עבודה" ─────────────────────────────────────────────────────
// Non-lesson work hours (עבודה במועדון, מחסן, בניה, ...) that the instructor
// files themselves, through /api/instructor/report-hours. That route makes a
// special-activity session of the same shape as the coordinator's "★ פעילות
// מיוחדת", so pay reports price it at the instructor's own hourly rate with no
// change. The instructor is taken from the access token on the server — this
// component never sends an instructor id.
//
// Self-contained (own state, own fetches) and declared at module level so it
// is a stable component type under the React Compiler.
type WorkEntry = {
  id: string
  session_date: string
  activity_name: string
  duration: number
  notes: string | null
  created_at: string | null
  self_reported: boolean
  editable: boolean
  kind: 'hours' | 'training'
}
type WorkList = { today: string; minDate: string; monthStart: string; entries: WorkEntry[]; canReportTraining?: boolean }

const WORK_SUGGESTIONS = ['עבודה מועדון', 'מחסן', 'בניה', 'הכנת ציוד']

function WorkHoursSection() {
  const [list, setList]       = useState<WorkList | null>(null)
  const [loadError, setLoadError] = useState('')
  const [open, setOpen]       = useState(false)
  // null = new report; otherwise the id of the report being fixed.
  const [editId, setEditId]   = useState<string | null>(null)
  const [date, setDate]       = useState('')
  const [name, setName]       = useState('')
  const [hours, setHours]     = useState('')
  const [notes, setNotes]     = useState('')
  // 'training' — an אימון paid as one lesson (only for TRAINING_SELF_REPORTERS).
  const [kind, setKind]       = useState<'hours' | 'training'>('hours')
  const [saving, setSaving]   = useState(false)
  const [formError, setFormError] = useState('')
  const [busyId, setBusyId]   = useState<string | null>(null)
  const [savedMsg, setSavedMsg] = useState('')
  // Last month's reports stay listed (they can still be fixed) but collapsed,
  // so they don't read as part of this month's pay.
  const [showLast, setShowLast] = useState(false)

  // Returns the list or an error message; callers decide when to set state,
  // so the mount effect only sets state from the resolved promise.
  const fetchList = useCallback(async (): Promise<{ list?: WorkList; error?: string }> => {
    try {
      const headers = await authHeaders()
      if (!headers) return { error: 'החיבור פג — יש להתחבר מחדש' }
      const r = await fetch('/api/instructor/report-hours', { headers })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) return { error: d.error ?? 'טעינת הדיווחים נכשלה' }
      return { list: d as WorkList }
    } catch (e) {
      return { error: 'טעינת הדיווחים נכשלה: ' + (e as Error).message }
    }
  }, [])

  const load = useCallback(async () => {
    const res = await fetchList()
    setLoadError(res.error ?? '')
    if (res.list) setList(res.list)
  }, [fetchList])

  useEffect(() => {
    let cancelled = false
    fetchList().then(res => {
      if (cancelled) return
      setLoadError(res.error ?? '')
      if (res.list) setList(res.list)
    })
    return () => { cancelled = true }
  }, [fetchList])

  function startNew() {
    setEditId(null)
    setDate(list?.today ?? localToday())
    setName('')
    setHours('')
    setNotes('')
    setKind('hours')
    setFormError('')
    setSavedMsg('')
    setOpen(true)
  }

  function startEdit(e: WorkEntry) {
    setEditId(e.id)
    setDate(e.session_date)
    setName(e.activity_name)
    setHours(String(e.duration))
    setNotes(e.notes ?? '')
    setKind(e.kind ?? 'hours')
    setFormError('')
    setSavedMsg('')
    setOpen(true)
  }

  async function submit() {
    const training = kind === 'training'
    const hrs = training ? 1.5 : parseFloat(hours)
    if (!name.trim()) { setFormError(training ? 'צריך למלא שם האימון' : 'צריך למלא שם פעילות'); return }
    if (!training && (!Number.isFinite(hrs) || hrs < 0.25 || hrs > 16)) { setFormError('מספר השעות חייב להיות בין 0.25 ל-16'); return }
    if (!date) { setFormError('צריך לבחור תאריך'); return }

    setFormError('')
    setSaving(true)
    try {
      const headers = await authHeaders()
      if (!headers) { setFormError('החיבור פג — יש להתחבר מחדש'); return }
      const r = await fetch('/api/instructor/report-hours', {
        method: editId ? 'PATCH' : 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(editId ? { id: editId } : {}),
          date, activity_name: name.trim(), hours: hrs, notes: notes.trim(), kind,
        }),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { setFormError(d.error ?? 'השמירה נכשלה'); return }
      setOpen(false)
      setEditId(null)
      setSavedMsg(editId ? '✓ הדיווח עודכן' : training ? '✓ האימון נשמר' : `✓ נשמרו ${hrs} שעות`)
      await load()
    } catch (e) {
      setFormError('השמירה נכשלה: ' + (e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  async function remove(e: WorkEntry) {
    if (!confirm(`למחוק את הדיווח "${e.activity_name}" (${e.duration} ש׳) מ-${fmtDay(e.session_date)}?`)) return
    setBusyId(e.id)
    setSavedMsg('')
    try {
      const headers = await authHeaders()
      if (!headers) { setLoadError('החיבור פג — יש להתחבר מחדש'); return }
      const r = await fetch(`/api/instructor/report-hours?id=${encodeURIComponent(e.id)}`, { method: 'DELETE', headers })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { alert(d.error ?? 'המחיקה נכשלה'); return }
      if (editId === e.id) { setOpen(false); setEditId(null) }
      await load()
    } finally {
      setBusyId(null)
    }
  }

  const monthStart = list?.monthStart ?? ''
  const entries    = list?.entries ?? []
  const thisMonth  = entries.filter(e => e.session_date >= monthStart)
  const lastMonth  = entries.filter(e => e.session_date < monthStart)
  const monthHours = thisMonth.filter(e => e.kind !== 'training').reduce((sum, e) => sum + e.duration, 0)
  const canTraining = !!list?.canReportTraining

  const inputStyle: React.CSSProperties = {
    width: '100%', minHeight: 56, boxSizing: 'border-box', background: C.surface2, border: `1px solid ${C.border}`,
    color: C.text, borderRadius: 14, padding: '0 16px', fontFamily: FONT, fontSize: 18,
  }
  const labelStyle: React.CSSProperties = { display: 'block', color: C.muted, fontSize: 15, fontWeight: 700, marginBottom: 6 }

  const rows = (items: WorkEntry[]) => (
    <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 18, overflow: 'hidden' }}>
      {items.map((e, i) => (
        <div key={e.id} style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '12px 16px', borderTop: i === 0 ? 'none' : `1px solid ${C.border}` }}>
          <span style={{ minWidth: 64, fontSize: 13.5, color: C.muted }}>{fmtDay(e.session_date)}</span>
          <span style={{ flex: 1, minWidth: 120, display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: 15.5, fontWeight: 700, color: C.text }}>{e.activity_name}</span>
            {!e.self_reported && <span style={{ fontSize: 12, color: C.muted }}>נרשם ע״י רכז</span>}
            {e.notes && <span style={{ fontSize: 12.5, color: C.muted }}>{e.notes}</span>}
          </span>
          <span style={{ fontSize: 15, fontWeight: 800, color: C.present }}>{e.kind === 'training' ? 'אימון' : `${e.duration} ש׳`}</span>
          {e.editable && (
            <span style={{ display: 'flex', gap: 6 }}>
              <button
                onClick={() => startEdit(e)}
                aria-label={`עריכת ${e.activity_name} מ-${fmtDay(e.session_date)}`}
                style={{ minHeight: 40, minWidth: 40, background: C.surface2, border: `1px solid ${C.border}`, color: C.purpleSoft, borderRadius: 10, fontFamily: FONT, fontSize: 15, cursor: 'pointer' }}
              >
                ✎
              </button>
              <button
                onClick={() => remove(e)}
                disabled={busyId === e.id}
                aria-label={`מחיקת ${e.activity_name} מ-${fmtDay(e.session_date)}`}
                style={{ minHeight: 40, minWidth: 40, background: C.surface2, border: `1px solid ${C.border}`, color: C.absent, borderRadius: 10, fontFamily: FONT, fontSize: 15, cursor: busyId === e.id ? 'default' : 'pointer', opacity: busyId === e.id ? 0.5 : 1 }}
              >
                🗑
              </button>
            </span>
          )}
        </div>
      ))}
    </div>
  )

  return (
    <section aria-label="דיווח שעות עבודה" style={{ marginBottom: 26 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
        <h2 style={{ flex: 1, minWidth: 150, fontSize: 17, fontWeight: 900, margin: 0, color: C.purpleSoft }}>
          ⏱️ השעות שלי החודש{thisMonth.length > 0 ? ` · ${monthHours} ש׳` : ''}
        </h2>
        {!open && (
          <button
            onClick={startNew}
            style={{ minHeight: 48, background: `linear-gradient(90deg, ${C.purple}, ${C.pink})`, color: '#fff', border: 'none', borderRadius: 14, padding: '0 18px', fontFamily: FONT, fontSize: 16, fontWeight: 900, cursor: 'pointer' }}
          >
            ➕ דיווח שעות עבודה
          </button>
        )}
      </div>

      {savedMsg && <p role="status" style={{ color: C.present, fontSize: 15, fontWeight: 700, margin: '0 0 12px' }}>{savedMsg}</p>}

      {open && (
        <div style={{ background: C.surface, border: `1px solid ${C.purple}`, borderRadius: 20, padding: '18px 18px', marginBottom: 16 }}>
          <h3 style={{ fontSize: 18, fontWeight: 900, margin: '0 0 4px' }}>{editId ? '✎ תיקון דיווח' : '➕ דיווח שעות עבודה'}</h3>
          {canTraining && (
            <div role="group" aria-label="סוג הדיווח" style={{ display: 'flex', gap: 8, margin: '8px 0 10px' }}>
              {([['training', '🚵 אימון'], ['hours', '⏱️ שעות עבודה']] as const).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setKind(k)}
                  aria-pressed={kind === k}
                  style={{ flex: 1, minHeight: 48, background: kind === k ? C.purple : C.surface2, color: kind === k ? '#0d0b10' : C.purpleSoft, border: `1px solid ${kind === k ? C.purple : C.border}`, borderRadius: 14, fontFamily: FONT, fontSize: 16, fontWeight: 900, cursor: 'pointer' }}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          <p style={{ color: C.muted, fontSize: 13.5, margin: '0 0 14px' }}>
            {kind === 'training'
              ? 'אימון בכל מקום — נרשם על שמך ומשולם כשיעור אחד בתעריף הקבוע שלך.'
              : 'עבודה שאינה אימון קבוצתי — נרשמת על שמך ומחושבת לפי התעריף השעתי שלך.'}
          </p>

          <label htmlFor="wh-date" style={labelStyle}>תאריך</label>
          <input
            id="wh-date" type="date" value={date} onChange={e => setDate(e.target.value)}
            min={list?.minDate} max={list?.today} dir="ltr"
            style={{ ...inputStyle, marginBottom: 14 }}
          />

          <label htmlFor="wh-name" style={labelStyle}>{kind === 'training' ? 'שם האימון / הקבוצה' : 'שם הפעילות'}</label>
          <input
            id="wh-name" value={name} onChange={e => setName(e.target.value)} maxLength={60}
            placeholder={kind === 'training' ? 'למשל: אימון נשים בוקר' : 'למשל: עבודה מועדון'}
            style={{ ...inputStyle, marginBottom: 8 }}
          />
          {kind === 'hours' && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
            {WORK_SUGGESTIONS.map(s => (
              <button
                key={s}
                type="button"
                onClick={() => setName(s)}
                aria-pressed={name === s}
                style={{ minHeight: 40, background: name === s ? C.purple : C.surface2, color: name === s ? '#0d0b10' : C.purpleSoft, border: `1px solid ${name === s ? C.purple : C.border}`, borderRadius: 20, padding: '0 14px', fontFamily: FONT, fontSize: 14.5, fontWeight: 700, cursor: 'pointer' }}
              >
                {s}
              </button>
            ))}
          </div>}
          {kind === 'training' && <div style={{ marginBottom: 14 }} />}

          {kind === 'hours' && <>
          <label htmlFor="wh-hours" style={labelStyle}>מספר שעות</label>
          <input
            id="wh-hours" value={hours} onChange={e => setHours(e.target.value)}
            type="number" inputMode="decimal" step="0.25" min="0.25" max="16" placeholder="0" dir="ltr"
            style={{ ...inputStyle, marginBottom: 14 }}
          />
          </>}

          <label htmlFor="wh-notes" style={labelStyle}>הערות (לא חובה)</label>
          <textarea
            id="wh-notes" value={notes} onChange={e => setNotes(e.target.value)} maxLength={500} rows={2}
            style={{ ...inputStyle, minHeight: 72, padding: '12px 16px', fontSize: 16, resize: 'vertical' }}
          />

          {formError && <p role="alert" style={{ color: C.absent, fontSize: 15, margin: '12px 0 0' }}>{formError}</p>}

          <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
            <button
              onClick={submit}
              disabled={saving}
              style={{ flex: 1, minHeight: 56, background: saving ? C.surface2 : `linear-gradient(90deg, ${C.purple}, ${C.pink})`, color: saving ? C.muted : '#fff', border: 'none', borderRadius: 16, fontFamily: FONT, fontWeight: 900, fontSize: 18, cursor: saving ? 'default' : 'pointer' }}
            >
              {saving ? 'שומר...' : editId ? '💾 שמירת תיקון' : '💾 שמירת דיווח'}
            </button>
            <button
              onClick={() => { setOpen(false); setEditId(null); setFormError('') }}
              disabled={saving}
              style={{ minHeight: 56, background: 'transparent', border: `1px solid ${C.border}`, color: C.muted, borderRadius: 16, padding: '0 20px', fontFamily: FONT, fontWeight: 800, fontSize: 16, cursor: 'pointer' }}
            >
              ביטול
            </button>
          </div>
        </div>
      )}

      {loadError ? (
        <p role="alert" style={{ color: C.absent, fontSize: 15, margin: 0 }}>{loadError}</p>
      ) : !list ? (
        <p style={{ color: C.muted, fontSize: 15, margin: 0 }}>טוען...</p>
      ) : thisMonth.length === 0 ? (
        <p style={{ color: C.muted, fontSize: 15, margin: 0 }}>עדיין אין שעות עבודה החודש.</p>
      ) : (
        rows(thisMonth)
      )}

      {lastMonth.length > 0 && (
        <>
          <button
            type="button"
            onClick={() => setShowLast(v => !v)}
            aria-expanded={showLast}
            style={{ minHeight: 44, marginTop: 16, marginBottom: showLast ? 8 : 0, background: 'transparent', border: `1px solid ${C.border}`, color: C.muted, borderRadius: 12, padding: '0 16px', fontFamily: FONT, fontSize: 15, fontWeight: 800, cursor: 'pointer' }}
          >
            {showLast ? '▲ הסתר חודש קודם' : `▼ חודש קודם (${lastMonth.length})`}
          </button>
          {showLast && (
            <>
              <p style={{ color: C.muted, fontSize: 13.5, margin: '0 0 8px' }}>דיווחים מהחודש הקודם — עדיין אפשר לתקן. לא נכללים במשכורת של החודש.</p>
              {rows(lastMonth)}
            </>
          )}
        </>
      )}
    </section>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
export default function InstructorPage() {
  const router = useRouter()
  const today = localToday()
  const todayLabel = new Date().toLocaleDateString('he-IL', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
  })

  // ── Who is signed in ──────────────────────────────────────────────────────
  const [account, setAccount] = useState<Account | null>(null)
  const [authState, setAuthState] = useState<'checking' | 'ok' | 'no-role'>('checking')

  const [tab, setTab] = useState<Tab>('sessions')

  // ── Sessions and groups ───────────────────────────────────────────────────
  const [daySessions, setDaySessions] = useState<Session[]>([])
  const [groups, setGroups]           = useState<Group[]>([])
  const [myGroupIds, setMyGroupIds]   = useState<Set<string>>(new Set())
  const [instructorNames, setInstructorNames] = useState<Record<string, string>>({})
  const [activeInstructors, setActiveInstructors] = useState<{ id: string; name: string }[]>([])
  const [loadingBoard, setLoadingBoard] = useState(true)
  const [opening, setOpening]         = useState<string | null>(null)
  const [boardError, setBoardError]   = useState('')

  // ── The open register ─────────────────────────────────────────────────────
  const [session, setSession]             = useState<Session | null>(null)
  const [riders, setRiders]               = useState<Rider[]>([])
  const [attendance, setAttendance]       = useState<Record<string, boolean>>({})
  const [loadingRiders, setLoadingRiders] = useState(false)
  const [saving, setSaving]               = useState(false)
  const [confirmCount, setConfirmCount]   = useState<number | null>(null)
  const [showAddRider, setShowAddRider]   = useState(false)
  const [addedMsg, setAddedMsg]           = useState('')

  // Add-existing-rider search — same contract as the coordinator attendance
  // screen's "➕ הוסף חניך": search riders already in the system, optionally
  // pin them to the group so they show up automatically next time.
  const [adding, setAdding]               = useState(false)
  const [searchQ, setSearchQ]             = useState('')
  const [searchRes, setSearchRes]         = useState<Rider[]>([])
  const [searching, setSearching]         = useState(false)
  const [makePermanent, setMakePermanent] = useState(false)

  // Co-instructor for this session — "לעבודה משותפת": lets the instructor
  // credit a colleague as co-teaching this specific lesson (instructor_ids).
  // Splits which pay band the lesson falls into for both of them — see
  // coTaughtPresent in lib/lesson-pay.ts — but never splits the pay itself.
  const [showCoPicker, setShowCoPicker] = useState(false)
  const [coSaving, setCoSaving]         = useState(false)
  // Too many riders for whoever is credited: ask before saving.
  const [askWho, setAskWho]             = useState(false)
  const [askError, setAskError]         = useState('')

  // ── Today's travel report — per_km instructors only ───────────────────────
  const [travel,        setTravel]        = useState<TravelStatus | null>(null)
  const [travelOrigin,  setTravelOrigin]  = useState('')
  const [travelKm,      setTravelKm]      = useState('')
  const [travelEditing, setTravelEditing] = useState(false)
  const [travelSaving,  setTravelSaving]  = useState(false)
  const [travelError,   setTravelError]   = useState('')

  // ── The two personal tabs ─────────────────────────────────────────────────
  const [students,        setStudents]        = useState<Student[] | null>(null)
  const [studentsLoading, setStudentsLoading] = useState(false)
  const [studentsError,   setStudentsError]   = useState('')

  const [payReport,  setPayReport]  = useState<PayReport | null>(null)
  const [payLoading, setPayLoading] = useState(false)
  const [payError,   setPayError]   = useState('')

  // ── "★ גפן" (Benny + Tal only — see tabsFor / isGefenUser) ────────────────
  const [gefenEntries, setGefenEntries] = useState<GefenEntry[] | null>(null)
  const [gefenLoading, setGefenLoading] = useState(false)
  const [gefenError,   setGefenError]   = useState('')
  const [gefenSchool,  setGefenSchool]  = useState('')
  const [gefenHours,   setGefenHours]   = useState('')
  const [gefenDate,    setGefenDate]    = useState(() => localToday())
  const [gefenTime,    setGefenTime]    = useState('')
  const [gefenNotice,  setGefenNotice]  = useState('')
  const [gefenChildren, setGefenChildren] = useState('')
  const [gefenSaving,  setGefenSaving]  = useState(false)
  const [gefenFormError, setGefenFormError] = useState('')

  // ── Identify the instructor ───────────────────────────────────────────────
  // admin_roles.user_id is the link between the Supabase login and the staff
  // row. This read only drives the UI; every API route re-resolves the same
  // link server-side from the access token and trusts nothing sent from here.
  //
  // Specifically the INSTRUCTOR row: admin_roles is one row per job, and Benny
  // is coordinator + instructor. `.maybeSingle()` errored on two rows (so the
  // screen said "not linked to an instructor record" to an actual instructor),
  // and taking whichever row came first would hand the coordinator row's
  // admin_roles.id to the sessions and pay queries — an id that owns neither,
  // so everything would just look empty.
  useEffect(() => {
    let cancelled = false
    async function identify() {
      const { data: { user: supaUser } } = await supabase.auth.getUser()
      if (cancelled) return
      if (!supaUser) { router.replace('/admin/login'); return }

      const { data: rows } = await supabase
        .from('admin_roles')
        .select('id, name, branch, role')
        .eq('user_id', supaUser.id)
      if (cancelled) return

      const rd = rowForRole(rows, 'instructor')
      if (!rd) { setAuthState('no-role'); return }
      setAccount({ id: rd.id, name: rd.name, branch: rd.branch ?? null, role: rd.role, email: supaUser.email ?? '' })
      setAuthState('ok')
    }
    identify().catch(() => { if (!cancelled) setAuthState('no-role') })
    return () => { cancelled = true }
  }, [router])

  async function logout() {
    await Promise.all([supabase.auth.signOut({ scope: 'local' }), clearAdminSession()])
    router.push('/admin/login')
  }

  // ── The board: today's sessions everywhere + every group + my groups ──────
  useEffect(() => {
    if (!account) return
    let cancelled = false

    async function loadBoard(me: Account) {
      setLoadingBoard(true)
      setBoardError('')

      // Every session today, from every branch — instructors cover for one
      // another, so this is deliberately not filtered to the signed-in one.
      const [sessRes, groupRes, staffRes, mineRes] = await Promise.all([
        supabase
          .from('class_sessions')
          .select('id, class_name, branch, session_date, instructor_id, group_id, start_time, duration, type, instructor_ids, created_via, is_combined')
          .eq('session_date', today)
          .order('start_time', { nullsFirst: true }),
        supabase
          .from('groups')
          .select('id, name, branch, days, days_of_week, start_time, level, type')
          .eq('is_active', true)
          .order('branch')
          .order('name'),
        supabase
          .from('admin_roles')
          .select('id, name, active')
          .eq('role', 'instructor'),
        // Which groups are usually mine — used only to float them to the top.
        supabase
          .from('class_sessions')
          .select('group_id')
          .or(`instructor_id.eq.${me.id},instructor_ids.cs.{${me.id}}`)
          .not('group_id', 'is', null),
      ])

      if (cancelled) return

      if (sessRes.error) setBoardError('טעינת האימונים נכשלה')
      // Self-reported work hours have no register to mark — they are listed in
      // "השעות שלי החודש" instead of as a session to open.
      setDaySessions(((sessRes.data ?? []) as Session[]).filter(s => s.created_via !== 'instructor_self_report'))
      setGroups((groupRes.data ?? []) as Group[])

      const names: Record<string, string> = {}
      for (const s of (staffRes.data ?? []) as Array<{ id: string; name: string }>) names[s.id] = s.name
      setInstructorNames(names)
      setActiveInstructors(((staffRes.data ?? []) as Array<{ id: string; name: string; active: boolean | null }>)
        .filter(s => s.active))

      const mine = new Set<string>()
      for (const r of (mineRes.data ?? []) as Array<{ group_id: string | null }>) {
        if (r.group_id) mine.add(r.group_id)
      }
      setMyGroupIds(mine)
      setLoadingBoard(false)
    }

    loadBoard(account).catch(() => {
      if (!cancelled) { setBoardError('טעינת האימונים נכשלה'); setLoadingBoard(false) }
    })
    return () => { cancelled = true }
  }, [account, today])

  // ── Travel status ─────────────────────────────────────────────────────────
  useEffect(() => {
    if (!account) return
    let cancelled = false
    fetch(`/api/instructor/travel-status?instructor_id=${encodeURIComponent(account.id)}&date=${today}`)
      .then(r => r.json())
      .then((d: TravelStatus) => {
        if (cancelled || !d?.is_per_km) return
        setTravel(d)
        // Prefill from today's report, or the last one filed — most instructors
        // leave from the same place every week.
        const prefill = d.today ?? d.last
        setTravelOrigin(prefill?.origin ?? '')
        setTravelKm(prefill ? String(prefill.km) : '')
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [account, today])

  // ── Open a register ───────────────────────────────────────────────────────
  const openSession = useCallback(async (s: Session) => {
    setSession(s)
    setConfirmCount(null)
    setRiders([])
    setAttendance({})
    setAddedMsg('')
    setAdding(false)
    setSearchQ('')
    setSearchRes([])
    setShowCoPicker(false)
    setLoadingRiders(true)

    // Special activities aren't group-bound — their participants live in the
    // attendance rows created when the activity was set up.
    if (s.type === 'special') {
      const { data: attData } = await supabase.from('attendance').select('rider_id, present').eq('session_id', s.id)
      const ids = (attData ?? []).map(a => a.rider_id)
      let plist: Rider[] = []
      if (ids.length) {
        const { data } = await supabase.from('riders').select('id, full_name, phone, payment_status').in('id', ids).order('full_name')
        plist = (data ?? []) as Rider[]
      }
      const map: Record<string, boolean> = {}
      for (const a of attData ?? []) map[a.rider_id] = a.present
      for (const r of plist) if (!(r.id in map)) map[r.id] = true
      setRiders(plist)
      setAttendance(map)
      setLoadingRiders(false)
      return
    }

    // Saved attendance rows are authoritative; the group roster only seeds an
    // unsaved register (see loadRegister).
    const reg = await loadRegister<Rider>(s, 'id, full_name, phone, payment_status')
    setRiders(reg.riders)
    setAttendance(reg.attendance)
    setLoadingRiders(false)
  }, [])

  // ── Add an existing rider from the system (search, not "חניך חדש") ────────
  async function searchRiders(q: string) {
    setSearchQ(q)
    if (q.trim().length < 2) { setSearchRes([]); return }
    setSearching(true)
    const { data } = await supabase
      .from('riders')
      .select('id, full_name, phone, payment_status')
      .ilike('full_name', `%${q.trim()}%`)
      .order('full_name')
      .limit(15)
    const existing = new Set(riders.map(r => r.id))
    setSearchRes(((data ?? []) as Rider[]).filter(r => !existing.has(r.id)))
    setSearching(false)
  }

  async function addRider(r: Rider) {
    setRiders(p => [...p, r])
    setAttendance(p => ({ ...p, [r.id]: true }))
    setSearchQ('')
    setSearchRes([])
    setAdding(false)
    if (makePermanent && session) {
      const gid = await resolveGroupId(session.group_id, session.class_name, session.branch)
      if (gid) {
        await supabase.from('rider_groups').upsert({ rider_id: r.id, group_id: gid }, { onConflict: 'rider_id,group_id' })
      }
      const patch: Record<string, unknown> = {
        group_name: session.class_name,
        branch:     session.branch,
        is_regular: true,
      }
      if (gid) patch.group_id = gid
      await supabase.from('riders').update(patch).eq('id', r.id)
    }
  }

  async function removeFromGroup(rider: Rider) {
    if (!session) return
    if (session.type === 'special') {
      if (!window.confirm(`להסיר את ${rider.full_name} מהפעילות?`)) return
      await supabase.from('attendance').delete().eq('session_id', session.id).eq('rider_id', rider.id)
      setRiders(p => p.filter(x => x.id !== rider.id))
      setAttendance(p => { const n = { ...p }; delete n[rider.id]; return n })
      return
    }
    if (!window.confirm(`להסיר את ${rider.full_name} מהקבוצה?\nהוא יישאר במערכת, אבל לא יופיע יותר אוטומטית באימוני קבוצה זו.`)) return
    if (session.group_id) {
      await supabase.from('rider_groups').delete().eq('rider_id', rider.id).eq('group_id', session.group_id)
    } else {
      await supabase.from('riders').update({ is_regular: false }).eq('id', rider.id)
    }
    setRiders(p => p.filter(x => x.id !== rider.id))
    setAttendance(p => { const n = { ...p }; delete n[rider.id]; return n })
  }

  // ── Co-instructor for this session ("לעבודה משותפת") ───────────────────────
  async function addCoInstructor(id: string) {
    const s = session
    if (!s || coSaving) return
    setCoSaving(true)
    const nextIds = [...new Set([...(s.instructor_ids ?? []), id])]
    const { error } = await supabase.from('class_sessions').update({ instructor_ids: nextIds }).eq('id', s.id)
    if (!error) {
      setSession({ ...s, instructor_ids: nextIds })
      setShowCoPicker(false)
    }
    setCoSaving(false)
  }

  async function removeCoInstructor(id: string) {
    const s = session
    if (!s || coSaving) return
    setCoSaving(true)
    const nextIds = (s.instructor_ids ?? []).filter(x => x !== id)
    const { error } = await supabase.from('class_sessions').update({ instructor_ids: nextIds }).eq('id', s.id)
    if (!error) setSession({ ...s, instructor_ids: nextIds })
    setCoSaving(false)
  }

  // Picking a group rather than a scheduled session: the server finds today's
  // register for that group or opens one. It never reassigns an existing
  // session's instructor, so covering a lesson can't move anyone's pay.
  const openGroup = useCallback(async (g: Group) => {
    setOpening(g.id)
    setBoardError('')
    try {
      const headers = await authHeaders()
      if (!headers) { setBoardError('החיבור פג — יש להתחבר מחדש'); return }
      const r = await fetch('/api/instructor/open-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ group_id: g.id, date: today }),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok || !d.session) { setBoardError(d.error ?? 'פתיחת האימון נכשלה'); return }
      const s = d.session as Session
      if (d.created) setDaySessions(prev => [...prev, s])
      openSession(s)
    } catch (e) {
      setBoardError('פתיחת האימון נכשלה: ' + (e as Error).message)
    } finally {
      setOpening(null)
    }
  }, [today, openSession])

  async function save(answer?: InstructorAnswer) {
    let s = session
    if (!s || riders.length === 0) return
    if (!answer && needsMoreInstructors(s, presentCount)) { setAskError(''); setAskWho(true); return }
    setSaving(true)
    if (answer) {
      const patch = answer.combined ? { is_combined: true } : { instructor_ids: [...new Set([...(s.instructor_ids ?? []), ...answer.extraIds])] }
      const { data, error } = await supabase.from('class_sessions').update(patch).eq('id', s.id).select('id')
      if (error || !data?.length) { setAskError('השמירה נכשלה. נסו שוב.'); setSaving(false); return }
      s = { ...s, ...patch }
      setSession(s)
      setAskWho(false)
    }
    // Saved through the service-role route: attendance and its present_count
    // are what the pay reports price the lesson from.
    try {
      const r = await fetch('/api/instructor/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session: {
            id: s.id,
            instructor_id: s.instructor_id,
            group_id: s.group_id,
            session_date: s.session_date,
            type: s.type,
            duration: s.duration,
            instructor_ids: s.instructor_ids,
          },
          riders: riders.map(r => ({ id: r.id, full_name: r.full_name })),
          attendance,
        }),
      })
      const d = await r.json()
      if (!r.ok) { alert('שגיאה בשמירה: ' + (d.error ?? r.statusText)); return }
      setConfirmCount(d.presentCount ?? presentCount)
    } catch (e) {
      alert('שגיאה בשמירה: ' + (e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  // One row per instructor per day — saving again corrects today's report.
  async function saveTravelDay() {
    const me = account
    if (!me) return
    const km = Number(travelKm)
    if (!travelOrigin.trim()) { setTravelError('צריך למלא מאיפה הגעת'); return }
    if (travelKm.trim() === '' || !Number.isFinite(km) || km < 0 || km > 1000) {
      setTravelError('מספר ק״מ לא תקין (0–1000)'); return
    }

    setTravelSaving(true)
    setTravelError('')
    try {
      const r = await fetch('/api/instructor/travel-save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ instructor_id: me.id, travel_date: today, origin: travelOrigin.trim(), km }),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { setTravelError(d.error ?? 'שמירת הנסיעות נכשלה'); return }
      setTravel(t => (t ? { ...t, today: d.saved, last: d.saved } : t))
      setTravelEditing(false)
    } catch (e) {
      setTravelError('שמירת הנסיעות נכשלה: ' + (e as Error).message)
    } finally {
      setTravelSaving(false)
    }
  }

  const loadStudents = useCallback(async () => {
    setStudentsLoading(true)
    setStudentsError('')
    try {
      const headers = await authHeaders()
      if (!headers) { setStudentsError('החיבור פג — יש להתחבר מחדש'); return }
      const r = await fetch('/api/instructor/my-students', { headers })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { setStudentsError(d.error ?? 'טעינת התלמידים נכשלה'); return }
      setStudents((d.students ?? []) as Student[])
    } catch (e) {
      setStudentsError('טעינת התלמידים נכשלה: ' + (e as Error).message)
    } finally {
      setStudentsLoading(false)
    }
  }, [])

  const loadSalary = useCallback(async () => {
    setPayLoading(true)
    setPayError('')
    try {
      const headers = await authHeaders()
      if (!headers) { setPayError('החיבור פג — יש להתחבר מחדש'); return }
      const r = await fetch('/api/instructor/my-salary', { headers })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { setPayError(d.error ?? 'טעינת השכר נכשלה'); return }
      setPayReport(d as PayReport)
    } catch (e) {
      setPayError('טעינת השכר נכשלה: ' + (e as Error).message)
    } finally {
      setPayLoading(false)
    }
  }, [])

  // ── ★ גפן — plain client-side queries, not a service-role route: unlike pay,
  // these rows carry no staff_pay and are readable under the same RLS as any
  // other class_sessions row (class_sessions_read: "any admin"). Scoped to
  // this month, same as the salary report, so "סה״כ החודש" means the same
  // thing everywhere in the app.
  const loadGefen = useCallback(async () => {
    if (!account) return
    setGefenLoading(true)
    setGefenError('')
    try {
      const { first, last } = monthBounds(currentMonth())
      const { data, error: err } = await supabase
        .from('class_sessions')
        .select('id, session_date, branch, duration, gefen_children, created_at')
        .eq('instructor_id', account.id)
        .eq('is_gefen', true)
        .gte('session_date', first)
        .lte('session_date', last)
        .order('session_date', { ascending: false })
        .order('created_at', { ascending: false })
      if (err) { setGefenError('טעינת הדיווחים נכשלה: ' + err.message); return }
      setGefenEntries((data ?? []) as GefenEntry[])
    } catch (e) {
      setGefenError('טעינת הדיווחים נכשלה: ' + (e as Error).message)
    } finally {
      setGefenLoading(false)
    }
  }, [account])

  async function saveGefen() {
    if (!account) return
    const school = gefenSchool.trim()
    const hrs = Number(gefenHours)
    const children = parseChildrenNames(gefenChildren)
    if (!school) { setGefenFormError('צריך למלא בית ספר'); return }
    if (!GEFEN_LESSON_OPTIONS.some(o => o.units === hrs)) { setGefenFormError('צריך לבחור משך שיעור: 45 דקות או שעה וחצי'); return }
    if (children.length === 0) { setGefenFormError('חובה למלא את שמות הילדים שהשתתפו'); return }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(gefenDate) || gefenDate > localToday()) { setGefenFormError('תאריך לא תקין'); return }

    if (!/^\d{2}:\d{2}$/.test(gefenTime)) { setGefenFormError('צריך למלא את שעת השיעור'); return }

    setGefenFormError('')
    setGefenNotice('')
    setGefenSaving(true)
    try {
      // Shared with the coordinator screen's "★ גפן" button (lib/gefen-access.ts)
      // so the two entry points can't drift apart on the session's shape.
      const { data, error } = await createGefenSession({
        instructorId: account.id, school, hours: hrs, children, startTime: gefenTime, date: gefenDate,
      })
      if (error) { setGefenFormError('השמירה נכשלה: ' + error); return }
      // Only list it here if it falls in this month — the list is this month's.
      const { first, last } = monthBounds(currentMonth())
      const row = data as GefenEntry
      if (row.session_date >= first && row.session_date <= last) {
        setGefenEntries(p => [row, ...(p ?? [])].sort((a, b) => b.session_date.localeCompare(a.session_date)))
      }
      // School is usually the same next time; length, names and date reset.
      setGefenHours('')
      setGefenChildren('')
      setGefenDate(localToday())
      setGefenTime('')
      setGefenNotice('✓ הדיווח נשמר')
      // Schools with contacts (אסיף משגב) get the attendance by email.
      const mail = await notifyGefenSchool(row.id, await accessToken())
      if (mail.message) {
        if (mail.sent) setGefenNotice('✓ הדיווח נשמר · ' + mail.message)
        else setGefenFormError(mail.message)
      }
    } catch (e) {
      setGefenFormError('השמירה נכשלה: ' + (e as Error).message)
    } finally {
      setGefenSaving(false)
    }
  }

  // Fetch when the tab is first opened rather than from an effect: an effect
  // keyed on "no data yet" would re-fire forever once a request fails.
  const openTab = useCallback((t: Tab) => {
    setTab(t)
    if (t === 'students' && students === null && !studentsLoading) loadStudents()
    if (t === 'salary'   && payReport === null && !payLoading)     loadSalary()
    if (t === 'gefen'    && gefenEntries === null && !gefenLoading) loadGefen()
  }, [students, studentsLoading, loadStudents, payReport, payLoading, loadSalary, gefenEntries, gefenLoading, loadGefen])

  const presentCount = riders.filter(r => attendance[r.id] !== false).length

  // ── 0. Auth gates ─────────────────────────────────────────────────────────
  if (authState === 'checking') return <Centered>טוען...</Centered>

  if (authState === 'no-role' || !account) return (
    <Shell account={null} onLogout={logout}>
      <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 20, padding: '36px 24px', textAlign: 'center' }}>
        <div style={{ fontSize: 44, marginBottom: 12 }} aria-hidden="true">🔒</div>
        <h1 style={{ fontSize: 21, fontWeight: 900, margin: '0 0 8px' }}>המשתמש אינו מקושר לרשומת מדריך</h1>
        <p style={{ color: C.muted, fontSize: 15, margin: '0 0 22px', lineHeight: 1.7 }}>
          פנה/י למנהל המערכת כדי לקשר את החשבון שלך לרשומת המדריך.
        </p>
        <a href="/admin/login" style={{ display: 'inline-block', minHeight: 48, background: C.purple, color: '#0d0b10', borderRadius: 14, padding: '13px 26px', fontWeight: 900, fontSize: 16, textDecoration: 'none' }}>
          התחברות מחדש
        </a>
      </div>
    </Shell>
  )

  // ── 1. Save confirmation ──────────────────────────────────────────────────
  if (confirmCount !== null && session) {
    const s = session
    return (
      <Shell account={account} onLogout={logout}>
        <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 20, padding: '40px 24px', textAlign: 'center' }}>
          <div style={{ fontSize: 64, marginBottom: 12 }} aria-hidden="true">✅</div>
          <h1 style={{ fontSize: 26, fontWeight: 900, margin: '0 0 8px' }}>הנוכחות נשמרה!</h1>
          <p style={{ color: C.muted, fontSize: 17, margin: '0 0 24px' }}>{s.class_name} · {s.branch}</p>
          <div style={{ display: 'inline-flex', alignItems: 'baseline', gap: 10, background: C.surface2, border: `1px solid ${C.purple}`, borderRadius: 16, padding: '18px 30px' }}>
            <span style={{ fontSize: 52, fontWeight: 900, color: C.present, lineHeight: 1 }}>{confirmCount}</span>
            <span style={{ fontSize: 20, fontWeight: 700, color: C.text }}>רוכבים נוכחים</span>
          </div>
          <div style={{ marginTop: 30, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <button
              onClick={() => openSession(s)}
              style={{ minHeight: 56, background: C.surface2, color: C.purpleSoft, border: `1px solid ${C.border}`, borderRadius: 16, fontFamily: FONT, fontWeight: 800, fontSize: 17, cursor: 'pointer' }}
            >
              ✏️ ערוך שוב את האימון הזה
            </button>
            <button
              onClick={() => { setSession(null); setConfirmCount(null) }}
              style={{ minHeight: 56, background: C.purple, color: '#0d0b10', border: 'none', borderRadius: 16, fontFamily: FONT, fontWeight: 900, fontSize: 18, cursor: 'pointer' }}
            >
              → חזרה לרשימת האימונים
            </button>
          </div>
        </div>
      </Shell>
    )
  }

  // ── 2. Board: pick a session or a group ───────────────────────────────────
  if (!session) {
    const mySessions    = daySessions.filter(s => {
      const ids = [s.instructor_id, ...(s.instructor_ids ?? [])]
      return ids.includes(account.id)
    })
    const otherSessions = daySessions.filter(s => !mySessions.includes(s))
    const myGroups      = groups.filter(g => myGroupIds.has(g.id))
    const otherGroups   = groups.filter(g => !myGroupIds.has(g.id))

    const sessionRow = (s: Session, tag?: string, tagColor?: string) => {
      const lead = s.instructor_id ? instructorNames[s.instructor_id] : undefined
      const meta = [
        s.branch ? `📍 ${s.branch}` : '',
        s.start_time ? `🕒 ${fmtTime(s.start_time)}` : '',
        lead ? `🧑‍🏫 ${lead}` : '',
      ].filter(Boolean).join(' · ')
      return (
        <PickRow key={s.id} title={s.class_name} meta={meta} tag={tag} tagColor={tagColor} onClick={() => openSession(s)} />
      )
    }

    const groupRow = (g: Group, tag?: string, tagColor?: string) => {
      const days = groupDays(g)
      const meta = [
        g.branch ? `📍 ${g.branch}` : '',
        days ? `📅 ${days}` : '',
        g.start_time ? `🕒 ${fmtTime(g.start_time)}` : '',
        g.level ?? '',
      ].filter(Boolean).join(' · ')
      return (
        <PickRow
          key={g.id}
          title={g.name}
          meta={meta}
          tag={tag}
          tagColor={tagColor}
          busy={opening === g.id}
          onClick={() => openGroup(g)}
        />
      )
    }

    return (
      <Shell account={account} onLogout={logout} sub={`שלום ${account.name} 👋 · ${todayLabel}`}>
        <WorkAgreements />
        <TabBar tabs={tabsFor(account.email)} tab={tab} onPick={openTab} />

        {tab === 'students' && (
          <StudentsSection students={students} loading={studentsLoading} error={studentsError} onRetry={loadStudents} />
        )}

        {tab === 'salary' && (
          <SalarySection report={payReport} loading={payLoading} error={payError} onRetry={loadSalary} />
        )}

        {tab === 'gefen' && (
          <GefenSection
            payable={!isBenny(account.email) && isGefenPaid(account.name)}
            entries={gefenEntries ?? []}
            loading={gefenLoading}
            error={gefenError}
            school={gefenSchool} setSchool={setGefenSchool}
            hours={gefenHours} setHours={setGefenHours}
            date={gefenDate} setDate={setGefenDate}
            startTime={gefenTime} setStartTime={setGefenTime}
            notice={gefenNotice}
            kids={gefenChildren} setKids={setGefenChildren}
            saving={gefenSaving}
            formError={gefenFormError}
            onSave={saveGefen}
          />
        )}

        {tab === 'sessions' && (
          <>
            {travel?.is_per_km && (
              <section
                aria-label="דיווח נסיעות היום"
                style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 18, padding: '16px 18px', marginBottom: 24 }}
              >
                <h2 style={{ fontSize: 19, fontWeight: 900, margin: '0 0 4px' }}>
                  <span aria-hidden="true">🚗</span> נסיעות היום
                </h2>

                {travel.today && !travelEditing ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginTop: 12 }}>
                    <span style={{ flex: 1, minWidth: 170, color: C.present, fontSize: 18, fontWeight: 800 }}>
                      ✓ דווח: {travel.today.km} ק״מ מ־{travel.today.origin}
                    </span>
                    <button
                      onClick={() => {
                        // Read it into a local first — no `!` in a component.
                        const reported = travel.today
                        if (!reported) return
                        setTravelEditing(true)
                        setTravelOrigin(reported.origin)
                        setTravelKm(String(reported.km))
                        setTravelError('')
                      }}
                      style={{ minHeight: 48, background: C.surface2, border: `1px solid ${C.border}`, color: C.purpleSoft, borderRadius: 14, padding: '0 18px', fontFamily: FONT, fontSize: 16, fontWeight: 800, cursor: 'pointer' }}
                    >
                      ✎ עריכה
                    </button>
                  </div>
                ) : (
                  <>
                    <p style={{ color: C.muted, fontSize: 14, margin: '0 0 14px' }}>
                      {travel.last && !travel.today
                        ? 'מולא מראש מהדיווח האחרון שלך — עדכן/י אם נסעת מאיפה שהוא אחר.'
                        : 'דיווח אחד ליום, הלוך-חזור.'}
                    </p>

                    <label htmlFor="travel-origin" style={{ display: 'block', color: C.muted, fontSize: 15, fontWeight: 700, marginBottom: 6 }}>
                      מאיפה הגעת?
                    </label>
                    <input
                      id="travel-origin"
                      value={travelOrigin}
                      onChange={e => setTravelOrigin(e.target.value)}
                      placeholder="למשל: כרמיאל"
                      style={{ width: '100%', minHeight: 56, boxSizing: 'border-box', background: C.surface2, border: `1px solid ${C.border}`, color: C.text, borderRadius: 14, padding: '0 16px', fontFamily: FONT, fontSize: 18, marginBottom: 14 }}
                    />

                    <label htmlFor="travel-km" style={{ display: 'block', color: C.muted, fontSize: 15, fontWeight: 700, marginBottom: 6 }}>
                      כמה ק״מ (הלוך-חזור)?
                    </label>
                    <input
                      id="travel-km"
                      value={travelKm}
                      onChange={e => setTravelKm(e.target.value)}
                      type="number" inputMode="decimal" dir="ltr" placeholder="0"
                      style={{ width: '100%', minHeight: 56, boxSizing: 'border-box', background: C.surface2, border: `1px solid ${C.border}`, color: C.text, borderRadius: 14, padding: '0 16px', fontFamily: FONT, fontSize: 18 }}
                    />

                    {travelError && (
                      <p role="alert" style={{ color: C.absent, fontSize: 15, margin: '12px 0 0' }}>{travelError}</p>
                    )}

                    <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
                      <button
                        onClick={saveTravelDay}
                        disabled={travelSaving}
                        style={{ flex: 1, minHeight: 56, background: travelSaving ? C.surface2 : `linear-gradient(90deg, ${C.purple}, ${C.pink})`, color: travelSaving ? C.muted : '#fff', border: 'none', borderRadius: 16, fontFamily: FONT, fontWeight: 900, fontSize: 18, cursor: travelSaving ? 'default' : 'pointer' }}
                      >
                        {travelSaving ? 'שומר...' : '💾 שמור נסיעות'}
                      </button>
                      {travel.today && (
                        <button
                          onClick={() => { setTravelEditing(false); setTravelError('') }}
                          disabled={travelSaving}
                          style={{ minHeight: 56, background: 'transparent', border: `1px solid ${C.border}`, color: C.muted, borderRadius: 16, padding: '0 20px', fontFamily: FONT, fontWeight: 800, fontSize: 16, cursor: 'pointer' }}
                        >
                          ביטול
                        </button>
                      )}
                    </div>
                  </>
                )}
              </section>
            )}

            {boardError && (
              <p role="alert" style={{ background: `${C.absent}1f`, border: `1px solid ${C.absent}66`, color: C.absent, borderRadius: 14, padding: '11px 16px', marginBottom: 18, fontSize: 15 }}>
                {boardError}
              </p>
            )}

            <WorkHoursSection />

            {loadingBoard ? (
              <p style={{ color: C.muted, textAlign: 'center', padding: 40, fontSize: 16 }}>טוען אימונים...</p>
            ) : (
              <>
                {mySessions.length > 0 && (
                  <ListBlock title="האימונים שלי היום">
                    {mySessions.map(s => sessionRow(s, 'שלי', C.present))}
                  </ListBlock>
                )}

                {otherSessions.length > 0 && (
                  <ListBlock title="אימונים נוספים היום" hint="מכל הסניפים — אפשר להיכנס ולסמן נוכחות גם כמחליף/ה.">
                    {otherSessions.map(s => sessionRow(s, 'היום', C.pinkSoft))}
                  </ListBlock>
                )}

                {mySessions.length === 0 && otherSessions.length === 0 && (
                  <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 18, padding: 32, textAlign: 'center', marginBottom: 26 }}>
                    <div style={{ fontSize: 40, marginBottom: 8 }} aria-hidden="true">🗓️</div>
                    <p style={{ color: C.muted, fontSize: 16, margin: 0 }}>אין אימונים מתוזמנים היום — אפשר לבחור קבוצה מהרשימה למטה.</p>
                  </div>
                )}

                {myGroups.length > 0 && (
                  <ListBlock title="הקבוצות שלי" hint="בחירת קבוצה פותחת נוכחות לתאריך היום.">
                    {myGroups.map(g => groupRow(g, 'שלי', C.present))}
                  </ListBlock>
                )}

                <ListBlock
                  title={myGroups.length > 0 ? 'כל הקבוצות' : 'הקבוצות של טבע בייק'}
                  hint="כל הסניפים. בחירת קבוצה פותחת נוכחות לתאריך היום."
                >
                  {otherGroups.length === 0 && myGroups.length === 0 ? (
                    <p style={{ color: C.muted, fontSize: 15, margin: 0 }}>לא נמצאו קבוצות פעילות</p>
                  ) : (
                    otherGroups.map(g => groupRow(g))
                  )}
                </ListBlock>
              </>
            )}
          </>
        )}
      </Shell>
    )
  }

  // ── 3. Attendance ─────────────────────────────────────────────────────────
  const openGroupId = session.group_id
  // Looked up from the board's group list so RiderForm can default its
  // מבוגר/ילד toggle to what this group actually is; null for legacy sessions
  // whose group isn't in that list (RiderForm then falls back to "ילד").
  const openGroupType = openGroupId ? groups.find(g => g.id === openGroupId)?.type ?? null : null
  const formGroups = openGroupId
    ? [{ id: openGroupId, name: session.class_name, branch: session.branch, type: openGroupType }]
    : []

  return (
    <Shell account={account} onLogout={logout}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
        <button
          onClick={() => setSession(null)}
          aria-label="חזרה לרשימת האימונים"
          style={{ minWidth: 48, minHeight: 48, background: C.surface, border: `1px solid ${C.border}`, color: C.purpleSoft, borderRadius: 14, fontSize: 22, fontWeight: 900, cursor: 'pointer' }}
        >›</button>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 900, margin: 0 }}>{session.class_name}</h1>
          <p style={{ color: C.muted, fontSize: 14, margin: '2px 0 0' }}>
            📍 {session.branch}{session.start_time ? ` · 🕒 ${fmtTime(session.start_time)}` : ''}
          </p>
        </div>
        {/* Same spot as the coordinator attendance screen's "➕ הוסף חניך" — a
            compact pill in the session header, not a full-width CTA below it. */}
        {(openGroupId || session.type === 'special') && (
          <div style={{ marginInlineStart: 'auto', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {session.type !== 'special' && (
              <button
                onClick={() => { setShowCoPicker(p => !p); setAdding(false) }}
                style={{ minHeight: 40, background: showCoPicker ? C.surface2 : `${C.pink}1f`,
                         border: `1px solid ${C.pink}55`, color: C.pinkSoft, borderRadius: 20,
                         padding: '8px 16px', fontFamily: FONT, fontWeight: 800, fontSize: 14,
                         cursor: 'pointer', whiteSpace: 'nowrap' }}
              >
                {showCoPicker ? '✕ סגור' : '🤝 מדריך שותף'}
              </button>
            )}
            {openGroupId && (
              <button
                onClick={() => { setAdding(p => !p); setShowCoPicker(false) }}
                style={{ minHeight: 40, background: adding ? C.surface2 : `${C.purple}22`,
                         border: `1px solid ${C.purple}55`, color: C.purpleSoft, borderRadius: 20,
                         padding: '8px 16px', fontFamily: FONT, fontWeight: 800, fontSize: 14,
                         cursor: 'pointer', whiteSpace: 'nowrap' }}
              >
                {adding ? '✕ סגור' : '➕ הוסף חניך'}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Co-instructor for this session ("לעבודה משותפת") — credits a colleague
          on instructor_ids so they're paid for it too. Splits which pay band
          the lesson falls into for both (see coTaughtPresent), never the pay
          itself, and needs no coordinator involvement. */}
      {(session.instructor_ids ?? []).length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: showCoPicker ? 10 : 16 }}>
          {(session.instructor_ids ?? []).map(id => (
            <span key={id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: C.surface2,
                                     border: `1px solid ${C.border}`, borderRadius: 16, padding: '5px 6px 5px 12px', fontSize: 13 }}>
              🤝 {instructorNames[id] ?? '...'}
              <button
                onClick={() => removeCoInstructor(id)}
                aria-label={`הסר את ${instructorNames[id] ?? ''} מהאימון`}
                style={{ minWidth: 24, minHeight: 24, borderRadius: '50%', border: 'none', background: 'transparent', color: C.muted, cursor: 'pointer', fontSize: 14 }}
              >✕</button>
            </span>
          ))}
        </div>
      )}

      {askWho && (
        <ExtraInstructorDialog
          present={presentCount} lesson={session.class_name}
          credited={creditedIds(session).map(id => instructorNames[id] ?? '?')}
          options={activeInstructors.filter(i => !creditedIds(session).includes(i.id))}
          busy={saving} error={askError} onAnswer={save} onClose={() => setAskWho(false)}
        />
      )}

      {showCoPicker && (
        <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 16, padding: 16, marginBottom: 16 }}>
          <p style={{ margin: '0 0 10px', fontSize: 13, color: C.muted }}>
            מי לימד איתך את האימון הזה? השכר שלו יחושב לפי זה בנפרד — שלכם לא מתחלק.
          </p>
          {activeInstructors
            .filter(i => i.id !== account?.id && !(session.instructor_ids ?? []).includes(i.id))
            .map(i => (
              <div
                key={i.id}
                onClick={() => addCoInstructor(i.id)}
                style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 10, cursor: coSaving ? 'default' : 'pointer', opacity: coSaving ? 0.6 : 1, background: C.surface2, marginBottom: 6 }}
              >
                <span style={{ fontWeight: 800, fontSize: 14 }}>{i.name}</span>
                <span style={{ marginInlineStart: 'auto', color: C.pinkSoft, fontSize: 20, fontWeight: 800, lineHeight: 1 }}>＋</span>
              </div>
            ))}
          {activeInstructors.filter(i => i.id !== account?.id && !(session.instructor_ids ?? []).includes(i.id)).length === 0 && (
            <div style={{ color: C.muted, fontSize: 13 }}>אין עוד מדריכים פעילים להוספה</div>
          )}
        </div>
      )}

      {/* Search-existing-rider panel — same contract as the coordinator
          attendance screen: search first, "קבע כחבר קבוע" checkbox pins the
          rider to the group for next time, and a fallback button at the
          bottom opens RiderForm for a rider who isn't in the system yet. */}
      {adding && openGroupId && (
        <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 16, padding: 16, marginBottom: 16 }}>
          <input
            autoFocus
            value={searchQ}
            onChange={e => searchRiders(e.target.value)}
            placeholder="חיפוש חניך לפי שם..."
            style={{ width: '100%', boxSizing: 'border-box', background: C.bg, border: `1px solid ${C.border}`,
                     borderRadius: 10, color: C.text, fontFamily: FONT, fontSize: 15, padding: '11px 14px', outline: 'none' }}
          />
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, color: makePermanent ? C.present : C.muted, fontSize: 13, margin: '12px 0', cursor: 'pointer' }}>
            <input type="checkbox" checked={makePermanent} onChange={e => setMakePermanent(e.target.checked)} style={{ width: 18, height: 18, accentColor: C.present, cursor: 'pointer' }} />
            קבע כחבר קבוע בקבוצה (יופיע אוטומטית באימונים הבאים)
          </label>
          {searching && <div style={{ color: C.muted, fontSize: 13 }}>מחפש...</div>}
          {searchRes.map(r => (
            <div
              key={r.id}
              onClick={() => addRider(r)}
              style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 10, cursor: 'pointer', background: C.surface2, marginBottom: 6 }}
            >
              <span style={{ fontWeight: 800, fontSize: 14 }}>{r.full_name}</span>
              {r.phone && <span style={{ color: C.muted, fontSize: 13 }}>📞 {r.phone}</span>}
              <span style={{ marginInlineStart: 'auto', color: C.present, fontSize: 20, fontWeight: 800, lineHeight: 1 }}>＋</span>
            </div>
          ))}
          {!searching && searchQ.trim().length >= 2 && searchRes.length === 0 && (
            <div style={{ color: C.muted, fontSize: 13, marginBottom: 10 }}>לא נמצאו רוכבים תואמים (ייתכן שכבר ברשימה)</div>
          )}
          <button
            onClick={() => setShowAddRider(true)}
            style={{ width: '100%', marginTop: 10, background: 'transparent', border: `1px dashed ${C.purple}66`,
                     color: C.purpleSoft, borderRadius: 10, padding: '10px', fontFamily: FONT, fontWeight: 800, fontSize: 13.5, cursor: 'pointer' }}
          >
            ➕ חניך חדש לגמרי (לא קיים במערכת)
          </button>
        </div>
      )}

      {addedMsg && (
        <div style={{ background: `${C.present}1f`, border: `1px solid ${C.present}66`, color: C.present,
                      borderRadius: 14, padding: '11px 16px', marginBottom: 14, fontSize: 15, lineHeight: 1.6 }}>
          {addedMsg}
        </div>
      )}

      <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
        <span style={{ flex: 1, textAlign: 'center', background: `${C.present}1f`, border: `1px solid ${C.present}66`, color: C.present, borderRadius: 14, padding: '10px 0', fontSize: 17, fontWeight: 800 }}>✔ {presentCount} נוכחים</span>
        <span style={{ flex: 1, textAlign: 'center', background: `${C.absent}1f`, border: `1px solid ${C.absent}66`, color: C.absent, borderRadius: 14, padding: '10px 0', fontSize: 17, fontWeight: 800 }}>✖ {riders.length - presentCount} נעדרים</span>
      </div>

      {loadingRiders ? (
        <p style={{ color: C.muted, textAlign: 'center', padding: 40, fontSize: 16 }}>טוען רוכבים...</p>
      ) : riders.length === 0 ? (
        <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 18, padding: 40, textAlign: 'center', color: C.muted, fontSize: 16 }}>
          לא נמצאו רוכבים רשומים לקבוצה זו
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {riders.map(r => {
            const present = attendance[r.id] !== false
            // Riders an instructor added in the field are not on the paying
            // roster yet — tinted amber so it's obvious at a glance.
            const unpaid = r.payment_status === 'unpaid'
            return (
              <div
                key={r.id}
                style={{ display: 'flex', alignItems: 'center', gap: 12, background: unpaid ? `${C.unpaid}14` : C.surface, border: `1px solid ${unpaid ? `${C.unpaid}66` : present ? C.border : `${C.absent}66`}`, borderRadius: 16, padding: '12px 14px' }}
              >
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 18, fontWeight: 800, color: present ? C.text : C.muted, overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.full_name}</span>
                    {unpaid && (
                      <span style={{ background: `${C.unpaid}26`, color: C.unpaid, borderRadius: 10, padding: '1px 9px', fontSize: 12, fontWeight: 800 }}>
                        טרם שולם
                      </span>
                    )}
                  </span>
                  {r.phone && <span style={{ display: 'block', fontSize: 13, color: C.muted }}>📞 {r.phone}</span>}
                </span>
                <button
                  onClick={() => setAttendance(p => ({ ...p, [r.id]: true }))}
                  aria-label={`סמן ${r.full_name} כנוכח`}
                  aria-pressed={present}
                  style={{ minWidth: 56, minHeight: 56, borderRadius: 14, border: `2px solid ${C.present}`, cursor: 'pointer', fontSize: 24, fontWeight: 900, background: present ? C.present : 'transparent', color: present ? '#0d0b10' : C.present }}
                >✔</button>
                <button
                  onClick={() => setAttendance(p => ({ ...p, [r.id]: false }))}
                  aria-label={`סמן ${r.full_name} כנעדר`}
                  aria-pressed={!present}
                  style={{ minWidth: 56, minHeight: 56, borderRadius: 14, border: `2px solid ${C.absent}`, cursor: 'pointer', fontSize: 24, fontWeight: 900, background: !present ? C.absent : 'transparent', color: !present ? '#0d0b10' : C.absent }}
                >✖</button>
                <button
                  onClick={() => removeFromGroup(r)}
                  aria-label={`הסר את ${r.full_name} מהקבוצה`}
                  style={{ minWidth: 44, minHeight: 44, borderRadius: 14, border: `1px solid ${C.border}`, cursor: 'pointer', fontSize: 18, background: 'transparent', color: C.muted }}
                >🗑</button>
              </div>
            )
          })}
        </div>
      )}

      {riders.length > 0 && (
        <div style={{ position: 'sticky', bottom: 0, marginTop: 20, paddingTop: 12, background: `linear-gradient(180deg, transparent, ${C.bg} 40%)` }}>
          <button
            onClick={() => save()}
            disabled={saving}
            style={{ width: '100%', minHeight: 64, background: saving ? C.surface2 : `linear-gradient(90deg, ${C.purple}, ${C.pink})`, color: saving ? C.muted : '#fff', border: 'none', borderRadius: 18, fontFamily: FONT, fontWeight: 900, fontSize: 20, cursor: saving ? 'default' : 'pointer', boxShadow: saving ? 'none' : '0 6px 20px rgba(168,85,247,0.35)' }}
          >
            {saving ? 'שומר...' : `💾 שמור נוכחות (${presentCount})`}
          </button>
        </div>
      )}

      {/* RiderForm already carries the whole "new rider" contract: מבוגר/ילד,
          payment_status='unpaid', a lead opened in "מתעניינים" via
          /api/staff-lead, the email to Tal, and its own post-save WhatsApp
          screen. Nothing to add here beyond wiring onSaved.
          onSaved fires the instant the rider is saved — well before the user
          dismisses RiderForm's success screen — so the register refreshes
          (and the new rider defaults to present, same as any rider not yet in
          the attendance map) without waiting on that dialog to close. The
          dialog itself is left open; RiderForm's own "סגור"/"הוסף עוד" buttons
          call onClose, which is the only thing that unmounts it now. */}
      {showAddRider && openGroupId && (
        <RiderForm
          rider={null}
          allowDelete={false}
          defaultGroupId={openGroupId}
          groups={formGroups}
          onClose={() => setShowAddRider(false)}
          // A direct local splice, not a reload: group membership lives in
          // rider_groups, and RiderForm's best-effort write to it may or may
          // not succeed under an instructor's RLS grants (unverified either
          // way). Re-fetching the register would silently overwrite this
          // splice back out the moment that write didn't land — so instead
          // this appends the exact row RiderForm just created, the same way
          // addRider() does for an existing rider on the coordinator screen.
          onCreated={r => {
            setRiders(p => [...p, { id: r.id, full_name: r.full_name, phone: r.phone, payment_status: 'unpaid' }])
            setAttendance(p => ({ ...p, [r.id]: true }))
          }}
          onSaved={name => {
            setAddedMsg(`${name} נוסף/ה לקבוצה כ״לא שולם״ ומסומן/ת נוכח/ת — נפתח ליד ב״מתעניינים״ ונשלח מייל לטל.`)
            setTimeout(() => setAddedMsg(''), 10000)
          }}
        />
      )}
    </Shell>
  )
}
