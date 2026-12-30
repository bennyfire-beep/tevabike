// The bot's answer to one free question. Deterministic first: fences, results,
// registration and the riding cards need no AI. Only what is left goes to the
// AI, with public text alone, and an answer whose numbers are not in that text
// is thrown away.
import { askAi, type Turn } from '@/lib/bot/ai'
import { UNSURE, blockedAnswer, grounded } from '@/lib/bot/guard'
import { classLines, pickInfo, quoteLines, readPublicInfo } from '@/lib/bot/public-info'
import { SOURCES } from '@/lib/bot/results'
import { NEXT_LINE, aboutBot, greetingFor, isNo, isYes, readSmallTalk, smallTalk, type Offer } from '@/lib/bot/smalltalk'
import { cardText, findCards } from '@/lib/bot/tricks'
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
  by: 'fence' | 'talk' | 'results' | 'app' | 'card' | 'site' | 'ai' | 'unsure'
}

const RESULTS = /(מי|מה).{0,14}(ראשון|ראשונה|שני|שנייה|שלישי|שלישית|מוביל|מובילה|זכה|זכתה|ניצח|ניצחה|אלוף|אלופת|אלופה|במקום)|דירוג|דירוגים|תוצאות|(מי|מיהו|מיהי).{0,10}הכי (טוב|טובה|מהיר|מהירה|חזק|חזקה)|גביע העולם|אליפות|אלוף העולם|אלופת העולם|world cup|ranking|standings|champion/i
const NO_SOURCE = /סלופסטייל|slopestyle|פריסטייל|freestyle|דרט|דירט|dirt|פאמפ|פמפ|קראנקוורקס|crankworx|רמפייג|rampage|כביש|טור דה|tour de/i
const ISRAEL = /ישראל|בארץ|איגוד|ליגה|ליגת|לאומי/
const REGISTER = /(רוצה|רוצים|אפשר|איך|איפה|בוא|תרשום|תרשמו|לרשום|נרשמים|להירשם|הירשם|הרשמה|להצטרף|תצרף).{0,20}(להירשם|לרשום|הרשמה|נרשמים|להצטרף|אותי|אותנו|את הבן|את הבת|לחוג|לטיול|למחנה|לפעילות)|^(הרשמה|להירשם|לרשום)|תרשום אותי|מה פתוח|אילו פעילויות|איזה פעילויות|מחפש(ת|ים|ות)? .{0,12}(חוג|פעילות|אימון|מחנה|טיול)/
/** Cancelling and refunds are the staff's to settle. The bot promises nothing. */
const CANCEL = /לבטל|ביטול|מבטלים|מבטל|בטלו|תבטל|תחזירו|החזר|להחזיר לי|זיכוי|להפסיק את החוג|לפרוש מהחוג/
const CANCEL_TEXT = `ביטול, שינוי או החזר מסדרים ישירות מול הצוות, לא איתי: ${HELP_CONTACT}. התנאים כתובים בתקנון באתר.`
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

const REGISTER_TEXT = 'בשמחה! לחוג שבועי אני רושם אתכם כאן בצ׳אט, ולפעילות מיוחדת נפתח הטופס שלה. זה מה שפתוח עכשיו:'
const LOST = `לא בטוח שהבנתי. ${NEXT_LINE}`

/** Fills a short follow-up with the subject of the question before it. */
function withContext(q: string, before: string[]): string {
  const last = before[before.length - 1]
  if (!last || q.split(' ').length > 5 || !LEANS.test(q)) return q
  if (BRANCH.test(q) && !/חוג|אימון/.test(q) && TOPIC.test(last)) return `${last.replace(new RegExp(`[בלומ]?(${BRANCH.source})`, 'g'), '')} ${q} חוג`
  if (!BRANCH.test(q) && TOPIC.test(q) && !/חוג|אימון|טיול|מחנה|קורס/.test(q) && !/מבוגר|נשים|גברים/.test(q) && BRANCH.test(last)) return `${q} חוג ${last.match(BRANCH)![0]}`
  return q
}

type Options = { ai: boolean; history?: Turn[]; offer?: Offer; aiAllowed: () => boolean }

export async function answerQuestion(raw: string, o: Options): Promise<BotAnswer> {
  const whole = norm(raw)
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
  if (about) return { ...about, text: hello + about.text, by: 'talk' }
  if (o.offer && isYes(rest)) return offered(o.offer)
  if (isYes(rest)) return { by: 'talk', text: `יאללה! ${NEXT_LINE}` }
  if (isNo(rest)) return { by: 'talk', text: 'אין בעיה. אני כאן אם תרצו משהו אחר.' }

  // The greeting is off; the marks of a question stay.
  const q = kinds.size ? `${rest}${/[?؟]\s*$/.test(whole) ? '?' : ''}` : whole
  const a = await answerSubject(q, o)
  return hello && a.text ? { ...a, text: hello + a.text } : a
}

function offered(offer: Offer): BotAnswer {
  if (offer === 'register') return { by: 'app', go: 'register', text: REGISTER_TEXT }
  if (offer === 'tricks') return { by: 'app', go: 'tricks', text: 'יאללה, בחרו תרגיל:' }
  return { by: 'results', results: SOURCES.slice(0, 4).map((s) => s.id), go: 'results', text: '' }
}

async function answerSubject(asked: string, o: Options): Promise<BotAnswer> {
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

  if (CANCEL.test(q) && !/טיול|דרום|מורזין|קורס/.test(q)) return { by: 'app', text: CANCEL_TEXT }
  if (MAKE.test(q)) return { by: 'talk', text: 'את זה אני לא עושה. אני כאן כדי לענות על שאלות על טבע בייק ועל רכיבה, ולרשום אתכם לפעילות.' }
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
    const a = await askAi(q, info, (o.history ?? []).slice(-6))
    if (a.ok && grounded(a.text, info) && !isPrivateTopic(a.text)) return { by: 'ai', text: a.text }
    // Why there was no answer, never the question itself.
    console.warn('[bot/answer] no AI answer:', a.ok ? 'not grounded' : a.reason)
  }
  const lines = club ? quoteLines(site, q) : []
  if (lines.length) return { by: 'site', text: `זה מה שכתוב באתר:\n${lines.join('\n')}` }
  return best && !club ? { by: 'card', card: best.card.id, text: best.card.short } : { by: 'unsure', text: ASKING.test(q) || club ? UNSURE : LOST }
}
