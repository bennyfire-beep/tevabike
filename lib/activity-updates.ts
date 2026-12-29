// Updates about activities, one way for every device: an invitation to the calendar
// by mail. The mail is the alert, and the calendar follows it: a new activity enters,
// a moved one moves, a cancelled one leaves. This file decides what each person
// should get and writes the mail. Reading, saving and sending:
// lib/activity-updates-server.ts.
import { isActivity, isFor, buildInvite, eventLink, type FeedName } from '@/lib/calendar-feed'
import { DEFAULT_CTA, longDates, parseDay, weekdays, type CalendarItem } from '@/lib/calendar-events'

export type Version = { uid: string; sequence: number; data: CalendarItem; cancelled: boolean; closed: boolean }
export type Delivery = { uid: string; sequence: number; data: CalendarItem }
export type Change = { kind: 'new' | 'moved' | 'changed' | 'cancelled'; version: Version; before?: CalendarItem }

export const uidOf = (e: CalendarItem) => e.uid ?? e.id
const lastDay = (e: CalendarItem) => e.end_date ?? e.start_date

const when = (e: CalendarItem) => [e.start_date, lastDay(e), e.start_time ?? '', e.end_time ?? ''].join('|')
/** What people should hear about. A reworded note is not worth a mail. */
const print = (e: CalendarItem) => [when(e), e.title, e.place ?? '', eventLink(e)].join('|')

/**
 * The announced activities brought up to the site as it is now. `missing` were
 * announced and are gone before their day: cancelled, or only closed for
 * registration. The site can't tell, so a person decides (the calendar's admin page).
 */
export function syncVersions(current: CalendarItem[], known: Version[], today: string) {
  const byUid = new Map(known.map((v) => [v.uid, v]))
  const changed: Version[] = []
  const here = new Set<string>()
  for (const e of current) {
    if (!isActivity(e, today)) continue
    const uid = uidOf(e)
    here.add(uid)
    const old = byUid.get(uid)
    if (!old) changed.push({ uid, sequence: 0, data: e, cancelled: false, closed: false })
    else if (old.cancelled || print(old.data) !== print(e)) changed.push({ uid, sequence: old.sequence + 1, data: e, cancelled: false, closed: false })
    else if (old.closed) changed.push({ ...old, closed: false })
  }
  const missing = known.filter((v) => !here.has(v.uid) && !v.cancelled && !v.closed && v.data.start_date > today)
  return { changed, missing }
}

/** What this person's calendar does not have yet. */
export function changesFor(audience: FeedName, versions: Version[], sent: Delivery[], today: string): Change[] {
  const had = new Map(sent.map((d) => [d.uid, d]))
  return versions
    .filter((v) => lastDay(v.data) >= today)
    .flatMap((version): Change[] => {
      const last = had.get(version.uid)
      if (!last) return version.cancelled || version.closed || !isFor(version.data, audience) ? [] : [{ kind: 'new', version }]
      if (last.sequence >= version.sequence) return []
      if (version.cancelled) return [{ kind: 'cancelled', version }]
      return [{ kind: when(last.data) === when(version.data) ? 'changed' : 'moved', version, before: last.data }]
    })
    .sort((a, b) => a.version.data.start_date.localeCompare(b.version.data.start_date))
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** "חמישי–שישי, 21–22 בינואר" and, for a day with hours, "10:00–14:00". */
export function whenText(e: CalendarItem) {
  const range = { s: parseDay(e.start_date), e: parseDay(lastDay(e)) }
  const hours = e.start_time && e.end_time && e.start_date === lastDay(e) ? `, ${e.start_time}–${e.end_time}` : ''
  return `${weekdays(range)}${longDates(range)}${hours}`
}

const SUBJECT: Record<Change['kind'], (e: CalendarItem) => string> = {
  new: (e) => `פעילות חדשה: ${e.title}, ${whenText(e)}`,
  moved: (e) => `תאריך חדש: ${e.title}, ${whenText(e)}`,
  changed: (e) => `עדכון: ${e.title}`,
  cancelled: (e) => `בוטל: ${e.title}`,
}
const LABEL: Record<Change['kind'], string> = { new: 'פעילות חדשה', moved: 'עברה לתאריך חדש', changed: 'פרטים עודכנו', cancelled: 'בוטלה' }

export type Mail = { subject: string; html: string; attachments: { filename: string; content: string; content_type: string }[] }

const button = (href: string, text: string) =>
  `<a href="${esc(href)}" style="display:inline-block;background:#7B2CBF;color:#fff;padding:12px 24px;border-radius:10px;text-decoration:none;font-weight:700;font-size:16px">${esc(text)}</a>`

const page = (title: string, body: string, manageUrl: string) => `<div dir="rtl" style="font-family:Heebo,Arial,sans-serif;color:#0C1814;max-width:560px;margin:0 auto;font-size:16px;line-height:1.6">
  <div style="background:#7B2CBF;color:#fff;border-radius:14px;padding:18px 22px;font-size:20px;font-weight:800">${esc(title)}</div>
  ${body}
  <p style="margin:28px 0 0;padding-top:14px;border-top:1px solid #e5dcec;color:#56635C;font-size:14px">טבע בייק, משגב · 052-5708084<br>קיבלתם את המייל כי ביקשתם באתר לקבל פעילויות ליומן. <a href="${esc(manageUrl)}" style="color:#7B2CBF">להפסקה או לשינוי</a></p>
</div>`

const attach = (c: Change, to: string, i: number) => ({
  filename: `teva-bike-${i + 1}.ics`,
  content: Buffer.from(buildInvite(c.version.data, to, c.version.sequence, c.kind === 'cancelled')).toString('base64'),
  content_type: `text/calendar; charset=utf-8; method=${c.kind === 'cancelled' ? 'CANCEL' : 'REQUEST'}`,
})

function card(c: Change) {
  const e = c.version.data
  const cancelled = c.kind === 'cancelled'
  return `<div style="margin:16px 0 0;padding:16px 18px;border:1px solid #d9c8e8;border-radius:14px;background:#FBF7FC">
    <div style="color:#7B2CBF;font-weight:700;font-size:14px">${LABEL[c.kind]}</div>
    <div style="font-size:19px;font-weight:800">${esc(e.title)}</div>
    <div${cancelled ? ' style="text-decoration:line-through"' : ''}>${esc(whenText(e))}</div>
    ${c.kind === 'moved' && c.before ? `<div style="color:#56635C">במקום ${esc(whenText(c.before))}</div>` : ''}
    ${e.place && !cancelled ? `<div>${esc(e.place)}</div>` : ''}
    ${cancelled ? '' : `<p style="margin:12px 0 0">${button(eventLink(e), e.cta ?? DEFAULT_CTA)}</p>`}
  </div>`
}

/** One mail with everything that changed for this person. The calendar updates from the files in it. */
export function updateMail(changes: Change[], to: string, manageUrl: string): Mail {
  const [first] = changes
  const subject = changes.length === 1 ? SUBJECT[first.kind](first.version.data) : `${changes.length} עדכונים על פעילויות טבע בייק`
  return {
    subject,
    html: page(changes.length === 1 ? LABEL[first.kind] : 'מה חדש בפעילויות', changes.map(card).join(''), manageUrl),
    attachments: changes.map((c, i) => attach(c, to, i)),
  }
}

/**
 * The first mail. It carries one invitation: Google shows invitations from a sender
 * it doesn't know only after the person answers one, and from then on the rest
 * enter by themselves. The button confirms the address and sends the others.
 */
export function welcomeMail(first: Change | null, to: string, manageUrl: string): Mail {
  const step = (n: number, text: string) => `<p style="margin:14px 0 0"><b style="color:#7B2CBF">${n}.</b> ${text}</p>`
  const confirm = `<p style="margin:16px 0 0">${button(`${manageUrl}&confirm=1`, 'אישור, שלחו לי את הפעילויות')}</p>`
  return {
    subject: 'רגע אחד, והפעילויות של טבע בייק ביומן שלכם',
    html: page('עוד רגע הפעילויות ביומן', first
      ? `${step(1, `ההזמנה הראשונה מצורפת: <b>${esc(first.version.data.title)}</b>, ${esc(whenText(first.version.data))}. מקישים בה <b>כן</b>, כדי שהיומן יכיר אותנו. זו לא הרשמה לפעילות.`)}
         ${step(2, 'מאשרים כאן, וכל שאר הפעילויות מגיעות ליומן:')}${confirm}`
      : `<p style="margin:14px 0 0">מאשרים כאן, וכל פעילות חדשה תגיע ליומן:</p>${confirm}`, manageUrl)
      .concat('<p dir="rtl" style="font-family:Arial,sans-serif;color:#56635C;font-size:13px;max-width:560px;margin:8px auto 0">לא ביקשתם? אפשר להתעלם, ולא נשלח עוד.</p>'),
    attachments: first ? [attach(first, to, 0)] : [],
  }
}

