// The email Benny gets on every new club registration, from the /register form
// and from the registration bot.

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

// Summer 2026 tracks, for the coordinator alert email.
const TRACK_LABEL: Record<string, string> = {
  once_weekly:  'פעם בשבוע — ₪300',
  twice_weekly: 'פעמיים בשבוע — ₪550',
}
const DAY_LABEL = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת']

/**
 * Fire-and-forget email alert on a new registration.
 * Never blocks or fails the registration itself — if the mail fails, the row
 * is already safely stored and the coordinator dashboard still shows it.
 */
export async function notifyRegistration(r: {
  full_name: string
  phone: string
  branch: string
  registration_type: string
  child_name: string | null
  child_age: string | null
  city: string | null
  membership_plan: string | null
  track: string | null
  chosen_day: number | null
  promo_code: string | null
  source: string
  utm_campaign: string | null
  /** e.g. "ממתין לתשלום ₪300". Only the registration bot sends it. */
  payment?: string
}) {
  const key = process.env.RESEND_API_KEY
  if (!key) return // not configured — skip silently

  const isKids = r.registration_type === 'annual_kids'
  const rows: [string, string][] = [
    ['סוג', isKids ? 'ילדים' : 'מבוגרים'],
    ...(isKids ? ([['שם הרוכב', `${r.child_name ?? '—'}${r.child_age ? ` (גיל ${r.child_age})` : ''}`]] as [string, string][]) : []),
    [isKids ? 'שם ההורה' : 'שם מלא', r.full_name],
    ['טלפון', r.phone],
    ['סניף', r.branch],
    ['יישוב', r.city ?? '—'],
    ['מסלול', r.track ? TRACK_LABEL[r.track] ?? r.track : r.membership_plan ?? '—'],
    ...(r.chosen_day !== null ? ([['יום קבוע', DAY_LABEL[r.chosen_day] ?? '—']] as [string, string][]) : []),
    ['קוד מבצע', r.promo_code ?? '—'],
    ['מקור', r.source],
    ['קמפיין', r.utm_campaign ?? '—'],
    ...(r.payment ? ([['תשלום', r.payment]] as [string, string][]) : []),
  ]

  const html = rows
    .map(([k, v]) => `<tr><td style="padding:6px 12px;font-weight:700">${esc(k)}</td><td style="padding:6px 12px">${esc(v)}</td></tr>`)
    .join('')

  try {
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: 'Teva Bike <leads@mail.tevabike.com>',
        to: ['bennyfire@gmail.com'],
        subject: `הרשמה חדשה — ${r.branch} — ${isKids ? r.child_name ?? r.full_name : r.full_name}`,
        html: `<div dir="rtl" style="font-family:Arial,sans-serif">
          <h2 style="margin:0 0 12px">🎉 הרשמה שנתית חדשה</h2>
          <table style="border-collapse:collapse;font-size:15px">${html}</table>
          <p style="margin-top:16px">
            <a href="https://wa.me/972${r.phone.replace(/\D/g, '').replace(/^0/, '')}"
               style="background:#25D366;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:700">
              פתיחת וואטסאפ
            </a>
            &nbsp;
            <a href="https://tevabike.com/admin/coordinator/registrations"
               style="background:#7c3aed;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:700">
              לדשבורד
            </a>
          </p>
        </div>`,
      }),
    })
  } catch (e) {
    console.error('[register] notification failed (registration was still saved):', e)
  }
}
