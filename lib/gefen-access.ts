import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { GEFEN_HOURLY_RATE } from './attendance'

// ─────────────────────────────────────────────────────────────────────────────
// Who may log hours and attendance for the "גפן" special activity, and how a session for it
// gets created. Two entry points share this: the "★ גפן" tab on the instructor
// screen (app/admin/instructor/page.tsx) and the "★ גפן" button next to
// "★ פעילות מיוחדת" on the coordinator attendance screen
// (app/admin/coordinator/attendance/page.tsx).
//
// Deliberately separate from SALARY_ADMINS (lib/salary-access.ts): that list
// decides who may SEE pay; this one decides who may fill in the Gefen form at
// all. Benny is on both lists for different reasons — here because he logs his
// own (unpaid) Gefen hours, there because he is a salary admin.
//
// Billing: one report = one lesson, either 45 minutes (₪90) or an hour and a
// half (₪180). `duration` on a גפן session holds the lesson's length in
// 45-minute units (1 or 2), so pay is always duration × ₪90.
//
// Attendance: every report must list the children present by name
// (class_sessions.gefen_children); a report without names is refused.
//
// UI-only gating, same as the rest of this app's per-person screens (e.g.
// isBenny) — the real payroll enforcement is that only a salary admin can ever
// read staff_pay or the pay reports. A stray insert from someone not on this
// list would just be an ordinary special-activity session, priced at their own
// rate rather than the fixed Gefen one, since it would come in with
// is_gefen unset from a screen these two are the only ones shown.
// ─────────────────────────────────────────────────────────────────────────────

// `paid: false` = logs attendance and hours for the record and the monthly
// report, but is never priced (Benny — the club's owner draws no Gefen wage).
export const GEFEN_PEOPLE = [
  { email: 'bennyfire@gmail.com', name: 'בני להט',   paid: false },
  { email: 'talmatoki@gmail.com', name: 'טל ברקן',   paid: true  },
  { email: 'ofiros396@gmail.com', name: 'אופיר כהן', paid: true  },
] as const

export const GEFEN_USERS = GEFEN_PEOPLE.map(p => p.email)

// The coordinator screen picks WHICH of the two instructors a Gefen session is
// credited to from the same admin_roles instructor list every session uses —
// matched by name, since that list carries no email. Not a security boundary
// (the button itself is already gated by isGefenUser); just which two names
// the picker offers.
export const GEFEN_INSTRUCTOR_NAMES = GEFEN_PEOPLE.map(p => p.name)

const UNPAID_GEFEN_NAMES: readonly string[] =
  GEFEN_PEOPLE.filter(p => !p.paid).map(p => p.name)

/** Is this instructor (by admin_roles.name) paid for their גפן hours? */
export function isGefenPaid(name: string | null | undefined): boolean {
  return !UNPAID_GEFEN_NAMES.includes((name ?? '').trim())
}

/**
 * Rate per גפן lesson-hour for this instructor: GEFEN_HOURLY_RATE (₪90 per
 * 45-minute school hour), or 0 for someone on GEFEN_PEOPLE with paid: false.
 * Every pay report prices גפן through this, never through the constant
 * directly, so Benny's entries never turn into a wage anywhere.
 */
export function gefenRateFor(name: string | null | undefined): number {
  return isGefenPaid(name) ? GEFEN_HOURLY_RATE : 0
}

/**
 * The schools a גפן lesson can be reported for — the form offers only these
 * (no free text), so the monthly report groups cleanly per school. To add a
 * school, add it here.
 */
export const GEFEN_SCHOOLS = [
  'קציר משגב',
  'אסיף משגב',
  'כברי',
  'גשר זיו',
  'רגבה',
  'הר וגיא',
  'יגור זבולון',
  'קריות',
  'נטעים',
] as const

// Older reports were typed in free text ("בית ספר מעיינות כברי", "קציר",
// "בית ספר חופי הגליל גשר הזיו"...). A distinctive word per school maps those
// onto the list for the monthly report.
const SCHOOL_ALIASES: [RegExp, (typeof GEFEN_SCHOOLS)[number]][] = [
  [/קציר/, 'קציר משגב'],
  [/אסיף/, 'אסיף משגב'],
  [/כברי/, 'כברי'],
  [/גשר/, 'גשר זיו'],
  [/רגבה/, 'רגבה'],
  [/הר\s*ו?גיא/, 'הר וגיא'],
  [/יגור|זבולון/, 'יגור זבולון'],
  [/קריות/, 'קריות'],
  [/נטעים/, 'נטעים'],
]

/** The list name for a stored school string, or the string itself if unknown. */
export function canonicalGefenSchool(raw: string | null | undefined): string {
  const s = (raw ?? '').trim()
  if ((GEFEN_SCHOOLS as readonly string[]).includes(s)) return s
  return SCHOOL_ALIASES.find(([re]) => re.test(s))?.[1] ?? s
}

/** Minutes in one גפן "hour" — a school lesson hour, priced as one unit. */
export const GEFEN_LESSON_MINUTES = 45

/**
 * Each גפן report is ONE lesson, and a lesson is either 45 minutes (1 unit,
 * ₪90) or an hour and a half (2 units, ₪180) — the reporter picks one of
 * these two, nothing else. `units` is what goes into class_sessions.duration.
 */
export const GEFEN_LESSON_OPTIONS = [
  { units: 1, label: '45 דקות' },
  { units: 2, label: 'שעה וחצי' },
] as const

/** "HH:MM" + minutes → "HH:MM" (wraps past midnight, which a lesson never does). */
export function addMinutes(hhmm: string, minutes: number): string {
  const [h, m] = hhmm.split(':').map(Number)
  const t = (h * 60 + m + minutes) % (24 * 60)
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
}

/**
 * After a גפן report is saved, ask the server to email the school its
 * attendance (only schools listed in lib/gefen-school-contacts.ts get one —
 * currently אסיף משגב). Never throws: the report is already saved, so a mail
 * problem is returned as a message to show, not an error to undo with.
 */
export async function notifyGefenSchool(
  sessionId: string,
  accessToken: string | null,
): Promise<{ sent: boolean; message: string | null }> {
  if (!accessToken) return { sent: false, message: null }
  try {
    const r = await fetch('/api/gefen/notify-school', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ sessionId }),
    })
    const j = await r.json().catch(() => ({})) as { sent?: boolean; skipped?: string; error?: string }
    if (j.sent) return { sent: true, message: '✉️ הנוכחות נשלחה במייל לבית הספר' }
    if (j.skipped) return { sent: false, message: null }
    return { sent: false, message: 'הדיווח נשמר, אבל שליחת המייל לבית הספר נכשלה' + (j.error ? `: ${j.error}` : '') }
  } catch {
    return { sent: false, message: 'הדיווח נשמר, אבל שליחת המייל לבית הספר נכשלה' }
  }
}

export function gefenLessonLabel(units: number | null | undefined): string {
  const u = Number(units) || 0
  const opt = GEFEN_LESSON_OPTIONS.find(o => o.units === u)
  return opt ? opt.label : `${u * GEFEN_LESSON_MINUTES} דק׳`
}

/**
 * Split free text (one name per line, or comma-separated) into a clean list of
 * children's names: trimmed, empties dropped, duplicates removed.
 */
export function parseChildrenNames(text: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of text.split(/[\n,،;]+/)) {
    const n = raw.replace(/\s+/g, ' ').trim()
    if (n && !seen.has(n)) { seen.add(n); out.push(n) }
  }
  return out
}

export function isGefenUser(email: string | null | undefined): boolean {
  if (!email) return false
  return (GEFEN_USERS as readonly string[]).includes(email.trim().toLowerCase())
}

export interface CreateGefenSessionInput {
  /** admin_roles.id of the INSTRUCTOR row this session is credited to — not
   *  a coordinator row's id, even when the caller is a coordinator, or the
   *  pay reports (which key off the instructor row) will never see it. */
  instructorId: string
  /** School name — stored in `branch`, same free-text field a regular
   *  session's location lives in. */
  school: string
  /** Length of this one lesson in 45-minute units: 1 (45 min, ₪90) or
   *  2 (1.5 hours, ₪180) — see GEFEN_LESSON_OPTIONS. */
  hours: number
  /** Names of the children who were present. Required — at least one. */
  children: string[]
  /** "HH:MM" — when the lesson started. Required; end_time is derived from
   *  the lesson length. Goes into the school's attendance email. */
  startTime: string
  /** yyyy-mm-dd, local — the day the activity happened. */
  date: string
}

export interface GefenSessionRow {
  id: string
  session_date: string
  branch: string | null
  duration: number | null
  gefen_children: string[] | null
  created_at: string | null
}

/**
 * Create one גפן session. No participant roster, unlike an ordinary special
 * activity — a school class isn't in `riders` — and is_gefen: true so the
 * payroll code prices it at the fixed GEFEN_HOURLY_RATE (lib/attendance.ts)
 * instead of the credited instructor's own staff_pay.hourly_rate.
 */
export async function createGefenSession(
  { instructorId, school, hours, children, startTime, date }: CreateGefenSessionInput,
  client: SupabaseClient = supabase,
): Promise<{ data: GefenSessionRow | null; error: string | null }> {
  // No save without attendance — enforced here, the single path both screens
  // use, rather than by a DB constraint (older rows predate the names).
  const names = children.map(n => n.trim()).filter(Boolean)
  if (names.length === 0) return { data: null, error: 'חובה למלא את שמות הילדים שהשתתפו' }
  if (!(GEFEN_SCHOOLS as readonly string[]).includes(school.trim())) {
    return { data: null, error: 'צריך לבחור בית ספר מהרשימה' }
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime)) {
    return { data: null, error: 'צריך למלא את שעת השיעור' }
  }
  if (!GEFEN_LESSON_OPTIONS.some(o => o.units === hours)) {
    return { data: null, error: 'צריך לבחור משך שיעור: 45 דקות או שעה וחצי' }
  }

  const { data, error } = await client
    .from('class_sessions')
    .insert({
      type: 'special',
      is_gefen: true,
      activity_name: 'גפן',
      class_name: 'גפן',   // keep class_name populated for pages that read it
      branch: school.trim(),
      session_date: date,
      start_time: startTime,
      end_time: addMinutes(startTime, hours * GEFEN_LESSON_MINUTES),
      duration: hours,
      gefen_children: names,
      present_count: names.length,
      instructor_id: instructorId,
      instructor_ids: [instructorId],
      status: 'open',
    })
    .select('id, session_date, branch, duration, gefen_children, created_at')
    .single()

  return { data: data as GefenSessionRow | null, error: error?.message ?? null }
}
