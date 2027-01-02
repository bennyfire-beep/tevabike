// The bot's answer to one free question. Deterministic first: fences, results,
// registration and the riding cards need no AI. Only what is left goes to the
// AI, with public text alone, and an answer whose numbers are not in that text
// is thrown away.
import { askAi, type Turn } from '@/lib/bot/ai'
import { readActivities } from '@/lib/bot/activities'
import { formFor } from '@/lib/bot/forms'
import { askSmart, smartKey } from '@/lib/bot/smart'
import { CANCEL, cancelAnswer } from '@/lib/bot/cancel-terms'
import { UNSURE, blockedAnswer, grounded, groundedSmart } from '@/lib/bot/guard'
import { classLines, pickInfo, quoteLines, readPublicInfo } from '@/lib/bot/public-info'
import { SOURCES } from '@/lib/bot/results'
import { NEXT_LINE, aboutBot, greetingFor, isNo, isYes, readSmallTalk, smallTalk, type Offer } from '@/lib/bot/smalltalk'
import { cardText, findCards } from '@/lib/bot/tricks'
import { asksActivities, complete } from '@/lib/bot/lexicon'
import { isPrivateTopic } from '@/lib/not-public'
import { HELP_CONTACT } from '@/lib/register-bot'

export type BotAnswer = {
  text: string
  /** A riding card to show under the text. */
  card?: string
  /** Results to show, by source id. */
  results?: string[]
  /** Opens a part of the app. */
  go?: 'register' | 'results' | 'game' | 'tricks'
  /** What a plain "yes" to this answer means. The app sends it back with the next message. */
  offer?: Offer
  /** Begins the registration for this activity (its id in the list), or for a weekly class. */
  start?: string
  by: 'fence' | 'talk' | 'results' | 'app' | 'card' | 'site' | 'ai' | 'smart' | 'unsure'
  /** What a smart answer cost, for the tests only; the route takes it off. */
  usd?: number
  /** People talked near the phone, not to the bot: it says nothing and keeps listening. */
  quiet?: boolean
}

const RESULTS = /(מי|מה).{0,14}(ראשון|ראשונה|שני|שנייה|שלישי|שלישית|מוביל|מובילה|זכה|זכתה|ניצח|ניצחה|אלוף|אלופת|אלופה|במקום)|דירוג|דירוגים|תוצאות|(מי|מיהו|מיהי).{0,10}הכי (טוב|טובה|מהיר|מהירה|חזק|חזקה)|גביע העולם|אליפות|אלוף העולם|אלופת העולם|world cup|ranking|standings|champion/i
const NO_SOURCE = /סלופסטייל|slopestyle|פריסטייל|freestyle|דרט|דירט|dirt|פאמפ|פמפ|קראנקוורקס|crankworx|רמפייג|rampage|כביש|טור דה|tour de/i
const ISRAEL = /ישראל|בארץ|איגוד|ליגה|ליגת|לאומי/
const REGISTER = /(רוצה|רוצים|אפשר|איך|איפה|בוא|תרשום|תרשמו|לרשום|נרשמים|להירשם|הירשם|הרשמה|להצטרף|תצרף).{0,20}(להירשם|לרשום|הרשמה|נרשמים|להצטרף|אותי|אותנו|את הבן|את הבת|לחוג|לטיול|למחנה|לפעילות)|^(הרשמה|להירשם|לרשום)|תרשום אותי|מה פתוח|אילו פעילויות|איזה פעילויות|מחפש(ת|ים|ות)? .{0,12}(חוג|פעילות|אימון|מחנה|טיול)/
/** The bot answers and registers. It does not write or draw for people. */
const MAKE = /(תכתוב|תכתבי|כתוב|תחבר|תצייר|ציירי?|תייצר|תיצור|תעשה|תכין|תתרגם|תרגם|תסכם)( לי| לנו)? .{0,20}(שיר|סיפור|חיבור|עבודה|מאמר|פוסט|תמונה|ציור|לוגו|סרטון|קוד|מכתב|מייל|שיעורי|מצגת|ברכה|טקסט|תרגום)/
const GAME = /(ה)?משחק|לשחק/
/** Questions about the club and not about technique: never answered with a riding card. */
const CLUB = /כמה עולה|אימונים|מחיר|עלות|חוג|חוגים|סניף|מתי|שעות|איזה יום|טלפון|תשלום|השכר|להשכיר|טיול|מחנה|קורס|מורזין|ביטול|כתובת|איפה אתם|מדריכים/

const LEARN = /^(תרגיל|תרגילים|טריקים|קפיצות)$|(ללמוד|תלמד|תראה|לראות|אילו|איזה|יש) .{0,12}(תרגיל|תרגילים|טריק|טריקים|קפיצות)/
/** Someone tells about a rider and asks nothing yet: the practical next step is the list. */
const RIDER = /(הבן|הבת|הילד|הילדה|הילדים|הבנים|הבנות|הנכד|הנכדה|הנכדים|אשתי|בעלי)( שלי| שלנו)?.{0,20}(אוהב|אוהבת|אוהבים|רוצה|רוצים|רוכב|רוכבת|מתחיל|מתחילה|התחיל|התחילה|מתלהב)|(רוצה|רוצים|בא לי|בא לנו) (להתחיל )?לרכוב|להתחיל לרכוב/
const ASKING = /[?؟]|^(מה|מי|כמה|איך|איפה|מתי|למה|האם|יש|אפשר|איזה|אילו|באיזה|תסביר|ספר)( |$)/
/** "ומה בביריה?" leans on the question before it. */
const LEANS = /^(ו|אז |וגם |גם )?(מה|כמה|מתי|איפה)? ?(עם|על|לגבי|בקשר ל)?/
const TOPIC = /חוג|אימו[ןנ]|מחיר|כמה|עולה|עלות|מתי|שעות|יום|ימים/
const BRANCH = /משגב|גילון|צורית|ביריה|פרוד|אמירים|מטה אשר/

const norm = (s: string) => s.replace(/[\u0591-\u05C7\u200e\u200f]/g, '').trim()

const REGISTER_TEXT = 'בשמחה! אני רושם אתכם כאן, שאלה אחרי שאלה. זה מה שפתוח עכשיו:'
const LOST = `לא בטוח שהבנתי. ${NEXT_LINE}`

/** Fills a short follow-up with the subject of the question before it. */
function withContext(q: string, before: string[]): string {
  const last = before[before.length - 1]
  if (!last || q.split(' ').length > 5 || !LEANS.test(q)) return q
  if (BRANCH.test(q) && !/חוג|אימון/.test(q) && TOPIC.test(last)) return `${last.replace(new RegExp(`[בלומ]?(${BRANCH.source})`, 'g'), '')} ${q} חוג`
  if (!BRANCH.test(q) && TOPIC.test(q) && !/חוג|אימון|טיול|מחנה|קורס/.test(q) && !/מבוגר|נשים|גברים/.test(q) && BRANCH.test(last)) return `${q} חוג ${last.match(BRANCH)![0]}`
  return q
}

type Options = {
  ai: boolean; history?: Turn[]; offer?: Offer; aiAllowed: () => boolean
  /** Who asks, for the smart brain's daily limit. Without it the smart brain stays off. */
  visitor?: string
  /** The message came through speech recognition and may hold misheard words. */
  spoken?: boolean
  /** The activity whose registration is open now (its id, or 'class'). */
  doing?: string
  /** Subjects of the previous visit, kept on the visitor's own phone. */
  before?: string[]
  /** Called with each full sentence of a smart answer as soon as it is written and checked, so it can be read aloud at once. */
  onPart?: (text: string) => void
}

/** Something isn't working or needs a "why": the card alone won't do. */
const DEEPER = /לא (מצליח|מצליחה|מצליחים|עולה|יוצא|עובד|הולך|מתרומם)|למה|מפחד|פחד|עדיף|כדאי|ההבדל|או ש|מה עם|מתאים|אבל|אצלי|הבן|הבת|הילד/

/** Short questions that a card or the site's own lines answer in full stay free and exact. */
function smartFits(q: string, spoken = false): boolean {
  const n = q.split(' ').length
  if (GAME.test(q)) return false
  if (DEEPER.test(q)) return true
  if (n <= 7 && /חוג|סניף|אימו[ןנ]/.test(q) && /כמה|מחיר|עלות|עולה|מתי|יום|ימים|שעה|שעות|איפה/.test(q)) return false
  // Said aloud, even a short question gets a real answer, with the card as its source.
  if (!spoken && n <= 6 && !CLUB.test(q) && (findCards(q)[0]?.score ?? 0) >= 2) return false
  return !LEARN.test(q) || n > 5
}

async function smart(q: string, o: Options): Promise<BotAnswer | null> {
  if (!o.ai || !o.visitor || !smartKey() || !o.aiAllowed()) return null
  const [site, open] = await Promise.all([readPublicInfo(), readActivities().catch(() => [])])
  const list = [{ id: 'class', line: 'class: חוג שבועי, נרשמים כאן בשיחה' }, ...open.map((a) => ({ id: a.id, line: `${a.id}: ${a.title}, ${a.when}, ${formFor(a.link) ? 'נרשמים כאן בשיחה' : 'נרשמים בעמוד הפעילות'}` }))]
  const cards = findCards(q).slice(0, 2).map((x) => cardText(x.card))
  const source = `${site}\n${list.map((x) => x.line).join('\n')}\n${cards.join('\n')}\n${HELP_CONTACT}`
  const fine = (t: string) => !isPrivateTopic(t) && groundedSmart(t, source)
  /** What was already handed over, and whether a sentence failed the check: nothing is handed over after it. */
  let given = '', stopped = false
  const hand = (soFar: string) => {
    if (!o.onPart || stopped || !soFar.startsWith(given)) return
    // Up to the last sentence that surely ended: another one has begun after it.
    const at = [...soFar.matchAll(/[.!?…]\s+(?=\S)/g)].pop()
    const upTo = at ? soFar.slice(0, at.index + 1) : ''
    if (upTo.length <= given.length + 8) return
    if (!fine(upTo)) { stopped = true; return }
    o.onPart(upTo.slice(given.length).trim())
    given = upTo
  }
  const a = await askSmart(q, { onText: o.onPart ? hand : undefined, site, cards, history: o.history ?? [], visitor: o.visitor, activities: list, spoken: o.spoken, doing: list.find((x) => x.id === o.doing)?.line.split(': ')[1]?.split(',')[0], before: o.before })
  if (a.ok && a.quiet) return { by: 'smart', text: '', quiet: true, usd: a.usd }
  if (!a.ok) return given ? { by: 'smart', text: given } : null
  if (!fine(a.text)) {
    // Sentences that were checked and already said stay; the rest is dropped.
    if (given) return { by: 'smart', text: given, usd: a.usd }
    // One sentence with a number the site does not have spoils only itself.
    const left = a.text.split(/(?<=[.!?])\s+/).filter(fine)
    const text = left.join(' ')
    if (text.length > 24 && fine(text)) return { by: 'smart', text, usd: a.usd, ...(a.offer ? { offer: a.offer } : {}) }
    console.warn('[bot/answer] smart answer dropped: not grounded')
    return null
  }
  return { by: 'smart', text: a.text, usd: a.usd, ...(a.offer ? { offer: a.offer } : {}), ...(a.start ? { start: a.start } : {}) }
}

export async function answerQuestion(raw: string, o: Options): Promise<BotAnswer> {
  const whole = norm(o.spoken ? complete(raw) : raw)
  const fence = blockedAnswer(whole)
  if (fence) return { text: fence.text, by: 'fence' }
  if (isPrivateTopic(whole)) return { text: UNSURE, by: 'unsure' }

  const { kinds, rest } = readSmallTalk(whole)
  if (!rest) {
    const t = smallTalk(kinds)
    if (t) return { ...t, by: 'talk' }
  }
  const hello = rest ? greetingFor(kinds) : ''
  const about = aboutBot(rest)
  // More than a stock line: someone tells how the day was.
  if (about && rest.split(' ').length > 5) {
    const s = await smart(rest, o)
    if (s) return s
  }
  if (about) return { ...about, text: hello + about.text, by: 'talk' }
  if (o.offer && isYes(rest)) return offered(o.offer)
  // "Yes" or "no" to something the smart brain asked in the middle of a talk.
  if ((isYes(rest) || isNo(rest)) && o.history?.length) {
    const s = await smart(rest, o)
    if (s) return s
  }
  if (isYes(rest)) return { by: 'talk', text: `יאללה! ${NEXT_LINE}` }
  if (isNo(rest)) return { by: 'talk', text: 'אין בעיה. אני כאן אם תרצו משהו אחר.' }

  // The greeting is off; the marks of a question stay.
  if (hello && o.onPart) { const say = o.onPart; let begun = false; o = { ...o, onPart: (t) => { say(begun ? t : hello + t); begun = true } } }
  const q = kinds.size ? `${rest}${/[?؟]\s*$/.test(whole) ? '?' : ''}` : whole
  const a = await answerSubject(q, o)
  return hello && a.text ? { ...a, text: hello + a.text } : a
}

/** What is open now, by name, so it can be said aloud too. */
async function whatIsOpen(): Promise<BotAnswer> {
  const open = (await readActivities().catch(() => [])).map((a) => a.title)
  const names = open.slice(0, 5)
  const text = names.length
    ? `יש חוג שבועי לילדים, לנוער ולמבוגרים. ועכשיו פתוחים גם: ${names.length > 1 ? `${names.slice(0, -1).join(', ')} ו${/^[א-ת]/.test(names[names.length - 1]) ? '' : '-'}${names[names.length - 1]}` : names[0]}${open.length > 5 ? ', ועוד' : ''}. על מה לספר, או לאיזו לרשום?`
    : 'יש חוג שבועי לילדים, לנוער ולמבוגרים, ופעילויות מיוחדות לאורך השנה. על מה לספר?'
  return { by: 'app', go: 'register', text }
}

function offered(offer: Offer): BotAnswer {
  if (offer === 'cancel') return { by: 'site', offer, text: 'מה תרצו לבטל: חוג, טיול או פעילות אחרת?' }
  if (offer === 'register') return { by: 'app', go: 'register', text: REGISTER_TEXT }
  if (offer === 'tricks') return { by: 'app', go: 'tricks', text: 'יאללה, בחרו תרגיל:' }
  return { by: 'results', results: SOURCES.slice(0, 4).map((s) => s.id), go: 'results', text: '' }
}

async function answerSubject(asked: string, o: Options): Promise<BotAnswer> {
  if (CANCEL.test(asked) || o.offer === 'cancel') {
    const c = cancelAnswer(asked)
    // A second message that is about something else ends the subject.
    if (!c.ask || CANCEL.test(asked)) return { by: 'site', text: c.text, ...(c.ask ? { offer: 'cancel' as const } : {}) }
  }
  if (asksActivities(asked)) return whatIsOpen()
  const mine = (o.history ?? []).filter((t) => t.who === 'user').map((t) => t.text)
  const q = withContext(asked, mine)
  if (RESULTS.test(q)) {
    if (ISRAEL.test(q))
      return { by: 'results', go: 'results', text: 'את הדירוג והתוצאות בארץ מפרסם איגוד האופניים באתר שלו, ואני לא קורא משם אוטומטית. במסך התוצאות יש כפתור לאתר האיגוד.' }
    if (NO_SOURCE.test(q))
      return { by: 'unsure', go: 'results', text: 'לזה אין לי מקור פתוח שאני סומך עליו, אז אני לא מנחש. יש לי דאונהיל, אנדורו, קרוס קאנטרי ו-BMX רייסינג.' }
    const only = /אנדורו|enduro/i.test(q) ? /edr/ : /bmx|במקס|בי אם אקס/i.test(q) ? /bmx/ : /דאונהיל|downhill|\bdh\b/i.test(q) ? /^dh/ : /קרוס|xco?\b/i.test(q) ? /xco/ : null
    const kind = /אליפות|אלוף|אלופ|champion/i.test(q) ? /worlds/ : /גביע|דירוג|מוביל|cup|standings|ranking/i.test(q) ? /cup/ : null
    const ids = SOURCES.map((s) => s.id).filter((id) => (!only || only.test(id)) && (!kind || kind.test(id)))
    return { by: 'results', results: ids.slice(0, 4), go: 'results', text: '' }
  }

  if (MAKE.test(q)) return { by: 'talk', text: 'את זה אני לא עושה. אני כאן כדי לענות על שאלות על טבע בייק ועל רכיבה, ולרשום אתכם לפעילות.' }
  const long = q.split(' ').length > 9 && ASKING.test(q)
  if (REGISTER.test(q) && !(long && o.visitor && smartKey())) return { by: 'app', go: 'register', text: REGISTER_TEXT }
  if (smartFits(q, o.spoken)) {
    const s = await smart(q, o)
    if (s) return s
  }
  if (REGISTER.test(q)) return { by: 'app', go: 'register', text: REGISTER_TEXT }

  const best = findCards(q)[0]
  if (best && best.score >= 2 && !CLUB.test(q)) return { by: 'card', card: best.card.id, text: best.card.short }
  if (GAME.test(q)) return { by: 'app', go: 'game', text: 'המשחק עוד בבנייה. הוא ייפתח אחרי שיהיה אישור הורים מסודר.' }

  if (RIDER.test(q) && !CLUB.test(q) && !ASKING.test(q)) return { by: 'talk', offer: 'register', text: 'איזה כיף לשמוע! יש לנו חוגים לילדים, לנוער ולמבוגרים, וגם פעילויות מיוחדות. רוצים לראות מה פתוח להרשמה?' }
  if (LEARN.test(q) && !CLUB.test(q)) return { by: 'app', go: 'tricks', text: 'בכיף. בחרו תרגיל, או כתבו לי איזה:' }

  const club = CLUB.test(q)
  const site = club || o.ai ? await readPublicInfo() : ''
  if (/חוג|סניף|אימו[ןנ]/.test(q) && /כמה|מחיר|עלות|עולה|מתי|יום|ימים|שעה|שעות|איפה|אילו|איזה|יש/.test(q)) {
    const lines = classLines(site, q)
    if (lines.length) return { by: 'site', offer: 'register', text: `${lines.length > 1 ? 'אלה החוגים:' : 'החוג:'}\n${lines.join('\n')}\n\nרוצים להירשם?` }
  }

  if (o.ai) {
    if (!o.aiAllowed()) return { by: 'unsure', text: 'שאלתם הרבה בזמן קצר! חכו כמה דקות, או בחרו תרגיל מהרשימה.' }
    const cards = club ? [] : findCards(q).slice(0, 2).map((x) => cardText(x.card))
    const info = [...cards, pickInfo(site, q)].filter(Boolean).join('\n\n')
    const a = await askAi(q, info, (o.history ?? []).slice(-6).map((t) => ({ ...t, text: t.text.slice(0, 300) })))
    if (a.ok && grounded(a.text, info) && !isPrivateTopic(a.text)) return { by: 'ai', text: a.text }
    // Why there was no answer, never the question itself.
    console.warn('[bot/answer] no AI answer:', a.ok ? 'not grounded' : a.reason)
  }
  const lines = club ? quoteLines(site, q) : []
  if (lines.length) return { by: 'site', text: `זה מה שכתוב באתר:\n${lines.join('\n')}` }
  return best && !club ? { by: 'card', card: best.card.id, text: best.card.short } : { by: 'unsure', text: ASKING.test(q) || club ? UNSURE : LOST }
}
