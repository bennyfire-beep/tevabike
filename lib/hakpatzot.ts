// Shared config for the shuttle-day ("הקפצות") registration — used by the
// public form (app/hakpatzot), its API (app/api/hakpatzot) and the
// coordinator screen (app/admin/coordinator/hakpatzot), so the dates, price
// and cap can never drift between them.
//
// Each round of shuttle days gets its own dates here. Registrations are
// stored per date (hakpatzot_registrations.event_date), so switching to new
// dates starts every counter from zero while earlier rounds stay in the
// table as history (event_date null = the original Misgav-Yaad day).

// Hard cap per date — vehicles are booked, not elastic.
// Currently 8 for this round (first-come-first-served); raise to 15 only when told to.
export const CAPACITY = 8

// Manual override to close registration early (e.g. the coordinator filled
// the vehicles through other channels before the online count hit CAPACITY).
// true → the public form and API treat every date as closed regardless of
// the actual count; existing registrations and the admin screen are
// unaffected. Reset to false when opening the next round.
export const REGISTRATION_CLOSED = false

// Current round: shuttle day in Yaar Switzerland (יער שווייץ), Friday 25.12.2026.
export const PRICE = 150

// Arbox payment link — same link reused across rounds; riders are told the
// price on this page, Arbox itself is configured separately per round.
// null → the confirmation screen says the link will be sent on WhatsApp.
export const PAY_URL: string | null = 'https://arbox.link/NqkgOCKC'

export const DATES = [
  { value: '2026-12-25', label: 'שישי 25.12', long: 'יום שישי 25 בדצמבר' },
] as const

export const HOURS = '8:00–12:00'

// Where the group meets and where the day ends.
export const LOCATION = 'יער שווייץ'
export const MEETING_POINT = 'פארק ברקו'

// Rain policy — shown on the public page and in the confirmation.
export const RAIN_NOTE = 'בגשם ההקפצות נדחות למועד חדש שיימסר בהמשך.'

// Wording of the WhatsApp checkbox on this form. It asks only for updates
// about the shuttle day itself (so messages read as service updates, not
// promotions). Stored in the same whatsapp_optin columns as every other form
// (source 'hakpatzot'), unchecked by default.
export const WHATSAPP_UPDATES_LABEL =
  'רוצים לקבל עדכונים בלייב ואת שעות ההגעה המדויקות, כדי שנוכל להיות איתכם בקשר? סמנו כאן לקבלת הודעות וואטסאפ על יום ההקפצות'

// Invite link to the Teva Bike gravity-groups WhatsApp group, shown after a
// rider registers. null → the link is not shown.
export const WHATSAPP_GROUP_URL: string | null = null

export const DATE_VALUES: string[] = DATES.map((d) => d.value)
export const DATE_LABEL: Record<string, string> = Object.fromEntries(DATES.map((d) => [d.value, d.label]))

export const GROUP_LABEL: Record<string, string> = { mini: 'מיני גרביטי', full: 'גרביטי' }
export const AREA_LABEL: Record<string, string> = { misgav: 'משגב', mata_asher: 'מטה אשר', biriya: 'ביריה' }
