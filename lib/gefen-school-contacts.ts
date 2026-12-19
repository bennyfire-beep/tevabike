// Server-only: school staff who get a גפן attendance email every time a
// lesson at their school is reported (app/api/gefen/notify-school). Keyed by
// the exact name in GEFEN_SCHOOLS (lib/gefen-access.ts). A school that is not
// here gets nothing. To add a school, add a line.
//
// Kept out of lib/gefen-access.ts on purpose: that file ships to the browser,
// and these are school staff addresses. Import it only from server routes.

export const GEFEN_SCHOOL_CONTACTS: Record<string, { email: string; label: string }[]> = {
  'אסיף משגב': [
    { email: '1002846000@hityash.org.il', label: 'שחר — רכז שכבה ז' },
    { email: '1002466283@hityash.org.il', label: 'רעות — רכזת שכבה ח' },
    { email: '1002234262@hityash.org.il', label: 'אילת — רכזת שכבה ט' },
  ],
}
