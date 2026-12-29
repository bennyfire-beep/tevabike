// ─────────────────────────────────────────────────────────────────────────────
// What one ordinary lesson pays.
//
// Every instructor has one of two models, on `staff_pay.lesson_pay_model`:
//
//   flat          — staff_pay.rate_per_lesson, the same for every lesson.
//   by_attendance — the rate depends on how many riders actually turned up,
//                   in either two or three tiers depending on whether
//                   attendance_rate_mid / attendance_threshold_2 are set:
//
//     2-tier (attendance_rate_mid is null):
//       present < attendance_threshold                          → rate_low
//       present >= attendance_threshold                         → rate_high
//
//     3-tier (attendance_rate_mid is set):
//       present < attendance_threshold                          → rate_low
//       attendance_threshold <= present < attendance_threshold_2 → rate_mid
//       present >= attendance_threshold_2                       → rate_high
//
// Special activities (מחנה, ימי שיא) are untouched by either model — they are
// always duration × hourly_rate.
//
// Every pay screen runs its lessons through lessonRateFor, so the models
// cannot drift apart between screens — the same job lib/travel.ts does for
// travel reimbursement.
// ─────────────────────────────────────────────────────────────────────────────

import { DEFAULT_RATE_PER_LESSON } from './attendance'

export type LessonPayModel = 'flat' | 'by_attendance'

export const LESSON_PAY_MODELS: LessonPayModel[] = ['flat', 'by_attendance']

export const LESSON_PAY_LABEL: Record<LessonPayModel, string> = {
  flat:          'קבוע',
  by_attendance: 'לפי נוכחות',
}

export const LESSON_PAY_HINT: Record<LessonPayModel, string> = {
  flat:          'אותו תעריף לכל שיעור רגיל',
  by_attendance: 'התעריף לכל שיעור נקבע לפי מספר החניכים שנכחו בו',
}

// Used for an instructor whose staff_pay row has nothing in these columns.
// The defaults describe a plain 2-tier model — attendance_rate_mid stays
// unset (null) unless a 3-tier arrangement is deliberately configured.
export const DEFAULT_ATTENDANCE_RATE_LOW  = 90
export const DEFAULT_ATTENDANCE_RATE_HIGH = 150
export const DEFAULT_ATTENDANCE_THRESHOLD = 9

export interface LessonPayFields {
  lesson_pay_model: string | null
  rate_per_lesson: number | null
  attendance_rate_low: number | null
  attendance_rate_mid: number | null
  attendance_rate_high: number | null
  attendance_threshold: number | null
  attendance_threshold_2: number | null
}

/** The stored number when there is one, the fallback when there isn't — 0 is a real value. */
function numOr(v: unknown, fallback: number): number {
  if (v == null || v === '') return fallback
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}

/** Null/blank stays null — attendance_rate_mid absent is what selects the 2-tier model. */
function numOrNull(v: unknown): number | null {
  if (v == null || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

/** Normalise whatever came back from staff_pay into a usable config. */
export function lessonPayConfigOf(row: Partial<LessonPayFields> | undefined | null): {
  model: LessonPayModel; flat: number
  low: number; mid: number | null; high: number
  threshold: number; threshold2: number | null
} {
  const mid        = numOrNull(row?.attendance_rate_mid)
  const threshold2 = numOrNull(row?.attendance_threshold_2)
  return {
    model:      row?.lesson_pay_model === 'by_attendance' ? 'by_attendance' : 'flat',
    flat:       numOr(row?.rate_per_lesson,      DEFAULT_RATE_PER_LESSON),
    low:        numOr(row?.attendance_rate_low,  DEFAULT_ATTENDANCE_RATE_LOW),
    // A 3-tier setup needs both a mid rate AND a second threshold to mean
    // anything; missing either one falls back to the plain 2-tier model.
    mid:        mid != null && threshold2 != null ? mid : null,
    high:       numOr(row?.attendance_rate_high, DEFAULT_ATTENDANCE_RATE_HIGH),
    threshold:  numOr(row?.attendance_threshold, DEFAULT_ATTENDANCE_THRESHOLD),
    threshold2: mid != null && threshold2 != null ? threshold2 : null,
  }
}

/**
 * When a lesson is co-taught, each credited instructor's band is judged
 * against present ÷ number of instructors credited (rounded up), not the
 * raw headcount — two instructors sharing 15 riders are each judged as if
 * they'd taught 8, not 15. This only changes which band a lesson falls
 * into; pay is never split, each credited instructor still gets their own
 * full per-lesson rate at whatever band that adjusted number lands on.
 * A solo-taught lesson (instructorCount <= 1) is unaffected.
 */
export function coTaughtPresent(
  presentCount: number | null | undefined,
  instructorCount: number,
): number {
  const p = Number(presentCount) || 0
  const n = Math.max(1, Math.trunc(instructorCount) || 1)
  return n <= 1 ? p : Math.ceil(p / n)
}

// ── How many riders one instructor takes ─────────────────────────────────────
// Usually 8 to 10. Above that somebody is missing from the lesson, so the
// register asks who. Benny may take any number, and a combined lesson (an
// instructor did not arrive) is the one accepted exception.
export const RIDERS_PER_INSTRUCTOR = 10
export const BENNY_INSTRUCTOR_ID = '71505ef8-ad76-40f7-91b6-291da09dc09b'

type CreditedSession = {
  type?: string | null
  instructor_id: string | null
  instructor_ids?: string[] | null
  is_combined?: boolean | null
}

/** Everyone credited with a lesson, once each. */
export function creditedIds(s: CreditedSession): string[] {
  return [...new Set([...(s.instructor_id ? [s.instructor_id] : []), ...(s.instructor_ids ?? [])])]
}

/** Whether the lesson should ask who else taught it. */
export function needsMoreInstructors(s: CreditedSession, present: number): boolean {
  if (s.type === 'special' || present <= 0) return false
  const ids = creditedIds(s)
  if (!ids.length) return true
  if (s.is_combined || ids.includes(BENNY_INSTRUCTOR_ID)) return false
  return present > RIDERS_PER_INSTRUCTOR * ids.length
}

/** "17 ילדים, 2 מדריכים: 9 לכל אחד" — how the headcount behind a rate was reached. */
export function headcountNote(present: number, instructors: number, combined?: boolean | null): string {
  if (instructors > 1) {
    const each = present / instructors
    const band = coTaughtPresent(present, instructors)
    const exact = Number.isInteger(each) ? '' : ` (${Math.round(each * 10) / 10}, מעוגל למעלה)`
    return `${present} ילדים, ${instructors} מדריכים: ${band} לכל אחד${exact}`
  }
  return `${present} ילדים${combined ? ', אימון משולב' : ''}`
}

/**
 * What one ordinary lesson pays this instructor.
 *
 * `presentCount` — riders marked present in that lesson, already adjusted by
 *                  coTaughtPresent() if the lesson was co-taught. Null
 *                  (attendance was never saved) counts as none present, i.e.
 *                  the bottom band.
 */
export function lessonRateFor(
  row: Partial<LessonPayFields> | undefined | null,
  presentCount: number | null | undefined,
): number {
  const cfg = lessonPayConfigOf(row)
  if (cfg.model === 'flat') return cfg.flat
  const present = Number(presentCount) || 0
  if (cfg.mid != null && cfg.threshold2 != null) {
    if (present >= cfg.threshold2) return cfg.high
    if (present >= cfg.threshold)  return cfg.mid
    return cfg.low
  }
  return present >= cfg.threshold ? cfg.high : cfg.low
}

// ─────────────────────────────────────────────────────────────────────────────
// Fixed per-lesson amounts for one instructor in one group, replacing whatever
// their staff_pay model would say. Matched on admin_roles.id + class_name.
//
// טל ברקן in "גרביטי מטה אשר": the group is paid by מטה אשר directly, so the
// lesson itself pays ₪0 here — and מטה אשר also covers his car upkeep, so each
// time he teaches it ₪180 is taken off his pay (net −₪180 per lesson).
// ─────────────────────────────────────────────────────────────────────────────
export const SESSION_RATE_OVERRIDES: ReadonlyArray<{
  instructorId: string; className: string; rate: number; note: string
}> = [
  {
    instructorId: 'f12f3570-49db-46f8-be77-6312c49dcdef', // טל ברקן (instructor)
    className:    'גרביטי מטה אשר',
    rate:         -180,
    note:         'משולם ע״י מטה אשר · קיזוז אחזקת רכב',
  },
]

// ─────────────────────────────────────────────────────────────────────────────
// Instructors who may file a training (אימון) themselves from "דיווח שעות
// עבודה". Such a report is saved as an ordinary lesson (type 'regular', no
// group), so every pay screen prices it at the instructor's per-lesson rate
// (staff_pay.rate_per_lesson) instead of hours × hourly_rate.
//
// אופיר כהן: every training he teaches is ₪180 flat, wherever it was; his
// other work hours (מחסן, בניה, מחנה ...) go by staff_pay.hourly_rate.
// ─────────────────────────────────────────────────────────────────────────────
export const TRAINING_SELF_REPORTERS: ReadonlyArray<string> = [
  '5af24d21-8305-4d8b-ae5b-66a14d364300', // אופיר כהן
]

export function canSelfReportTraining(adminRoleId: string | null | undefined): boolean {
  return !!adminRoleId && TRAINING_SELF_REPORTERS.includes(adminRoleId)
}

/** The fixed amount this instructor gets for a lesson of this group, or null for the normal rate. */
export function sessionRateOverride(
  instructorId: string | null | undefined,
  className: string | null | undefined,
): { rate: number; note: string } | null {
  if (!instructorId || !className) return null
  const o = SESSION_RATE_OVERRIDES.find(
    x => x.instructorId === instructorId && x.className === className.trim(),
  )
  return o ? { rate: o.rate, note: o.note } : null
}

/** One lesson in a month's tally: its (band-adjusted) attendance, or a fixed amount from SESSION_RATE_OVERRIDES. */
export type LessonEntry = number | null | undefined | { fixed: number }

/** The tally entry for one lesson — a fixed amount when an override applies, else the band headcount. */
export function lessonEntryFor(
  instructorId: string, className: string | null | undefined, bandPresent: number,
): LessonEntry {
  const o = sessionRateOverride(instructorId, className)
  return o ? { fixed: o.rate } : bandPresent
}

/** A month's lesson pay: every lesson priced on its own attendance (or its fixed override). */
export function lessonPayFor(
  row: Partial<LessonPayFields> | undefined | null,
  presentCounts: LessonEntry[],
): number {
  return Math.round(
    presentCounts.reduce<number>(
      (sum, pc) => sum + (pc != null && typeof pc === 'object' ? pc.fixed : lessonRateFor(row, pc)),
      0,
    ) * 100,
  ) / 100
}

/** How the bands are set, for the report screens. */
export function attendanceBandDetail(
  row: Partial<LessonPayFields> | undefined | null,
  lessons: number,
): string {
  const cfg = lessonPayConfigOf(row)
  if (cfg.mid != null && cfg.threshold2 != null) {
    return `${lessons} שיעורים · לפי נוכחות (עד ${cfg.threshold - 1} → ₪${cfg.low}, ${cfg.threshold}–${cfg.threshold2 - 1} → ₪${cfg.mid}, מ־${cfg.threshold2} → ₪${cfg.high})`
  }
  return `${lessons} שיעורים · לפי נוכחות (עד ${cfg.threshold - 1} → ₪${cfg.low}, מ־${cfg.threshold} → ₪${cfg.high})`
}
