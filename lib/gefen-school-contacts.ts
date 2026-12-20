// Server-only: school staff who get a גפן attendance email every time a
// lesson at their school is reported (app/api/gefen/notify-school). Keyed by
// the exact name in GEFEN_SCHOOLS (lib/gefen-access.ts). A school that is not
// here gets nothing. To add a school, add an entry.
//
// Kept out of lib/gefen-access.ts on purpose: that file ships to the browser,
// and these are school staff addresses. Import it only from server routes.
//
// A school can split its lessons by grade by time of day: each grade has a
// window of lesson START times ("HH:MM", from inclusive, to exclusive), and the
// email goes only to that grade's coordinator. A lesson with no start time, or
// one that falls outside every window, goes to all of the school's contacts so
// nothing is lost.

export type GefenGradeContact = {
  grade: string          // shown in the email: "כיתות ח׳"
  from: string           // lesson start time, inclusive
  to: string             // lesson start time, exclusive
  email: string
  label: string
}

export const GEFEN_SCHOOL_CONTACTS: Record<string, GefenGradeContact[]> = {
  // אסיף משגב — שיעור ראשון 08:00–09:30 ח׳, שני ~09:50–11:25 ז׳, שלישי 11:40–13:00 ט׳.
  'אסיף משגב': [
    { grade: 'ח׳', from: '07:00', to: '09:40', email: '1002466283@hityash.org.il', label: 'רעות — רכזת שכבה ח' },
    { grade: 'ז׳', from: '09:40', to: '11:30', email: '1002846000@hityash.org.il', label: 'שחר — רכז שכבה ז' },
    { grade: 'ט׳', from: '11:30', to: '15:00', email: '1002234262@hityash.org.il', label: 'אילת — רכזת שכבה ט' },
  ],
  // קציר משגב — כל השיעורים, בכל שעה, לשירן בן שיטרית. בלי חלוקה לשכבות
  // (grade ריק, כך שבמייל לא מופיעה שכבה).
  'קציר משגב': [
    { grade: '', from: '00:00', to: '24:00', email: '1002644325@hityash.org.il', label: 'שירן בן שיטרית' },
  ],
}

/**
 * Who gets this lesson's attendance, by its start time. Returns the matching
 * grade's contact(s), or every contact of the school (grade null) if the time
 * is missing or outside all windows.
 */
export function gefenRecipientsFor(
  school: string,
  startTime: string | null | undefined,
): { grade: string | null; emails: string[] } {
  const contacts = GEFEN_SCHOOL_CONTACTS[school] ?? []
  const t = (startTime ?? '').slice(0, 5)
  const match = /^\d{2}:\d{2}$/.test(t) ? contacts.filter(c => t >= c.from && t < c.to) : []
  if (match.length) return { grade: match[0].grade, emails: [...new Set(match.map(c => c.email))] }
  return { grade: null, emails: [...new Set(contacts.map(c => c.email))] }
}
