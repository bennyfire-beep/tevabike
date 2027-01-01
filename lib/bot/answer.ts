// The bot's answer to one free question. Deterministic first: fences, results,
// registration and the riding cards need no AI. Only what is left goes to the
// AI, with public text alone, and an answer whose numbers are not in that text
// is thrown away.
import { askAi } from '@/lib/bot/ai'
import { UNSURE, blockedAnswer, grounded } from '@/lib/bot/guard'
import { classLines, pickInfo, quoteLines, readPublicInfo } from '@/lib/bot/public-info'
import { SOURCES } from '@/lib/bot/results'
import { cardText, findCards } from '@/lib/bot/tricks'
import { isPrivateTopic } from '@/lib/not-public'

export type BotAnswer = {
  text: string
  /** A riding card to show under the text. */
  card?: string
  /** Results to show, by source id. */
  results?: string[]
  /** Opens a part of the app. */
  go?: 'register' | 'results' | 'game'
  by: 'fence' | 'results' | 'app' | 'card' | 'site' | 'ai' | 'unsure'
}

const RESULTS = /(מי|מה).{0,14}(ראשון|ראשונה|שני|שנייה|שלישי|שלישית|מוביל|מובילה|זכה|זכתה|ניצח|ניצחה|אלוף|אלופת|אלופה|במקום)|דירוג|דירוגים|תוצאות|(מי|מיהו|מיהי).{0,10}הכי (טוב|טובה|מהיר|מהירה|חזק|חזקה)|גביע העולם|אליפות|אלוף העולם|אלופת העולם|world cup|ranking|standings|champion/i
const NO_SOURCE = /סלופסטייל|slopestyle|פריסטייל|freestyle|דרט|דירט|dirt|פאמפ|פמפ|קראנקוורקס|crankworx|רמפייג|rampage|כביש|טור דה|tour de/i
const ISRAEL = /ישראל|בארץ|איגוד|ליגה|ליגת|לאומי/
const REGISTER = /(רוצה|רוצים|אפשר|איך|איפה|בוא|תרשום|תרשמו|לרשום|נרשמים|להירשם|הירשם|הרשמה|להצטרף|תצרף).{0,20}(להירשם|לרשום|הרשמה|נרשמים|להצטרף|אותי|אותנו|את הבן|את הבת|לחוג|לטיול|למחנה|לפעילות)|^(הרשמה|להירשם|לרשום)|תרשום אותי|מה פתוח|אילו פעילויות|איזה פעילויות/
const GAME = /(ה)?משחק|לשחק/
/** Questions about the club and not about technique: never answered with a riding card. */
const CLUB = /כמה עולה|מחיר|עלות|חוג|חוגים|סניף|מתי|שעות|איזה יום|טלפון|תשלום|השכר|להשכיר|טיול|מחנה|קורס|מורזין|ביטול|כתובת|איפה אתם|מדריכים/

const norm = (s: string) => s.replace(/[\u0591-\u05C7\u200e\u200f]/g, '').trim()

export async function answerQuestion(raw: string, o: { ai: boolean; before?: string[]; aiAllowed: () => boolean }): Promise<BotAnswer> {
  const q = norm(raw)
  const fence = blockedAnswer(q)
  if (fence) return { text: fence.text, by: 'fence' }
  if (isPrivateTopic(q)) return { text: UNSURE, by: 'unsure' }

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

  if (REGISTER.test(q)) return { by: 'app', go: 'register', text: 'בשמחה. בחרו למה נרשמים:' }

  const best = findCards(q)[0]
  if (best && best.score >= 2 && !CLUB.test(q)) return { by: 'card', card: best.card.id, text: best.card.short }
  if (GAME.test(q)) return { by: 'app', go: 'game', text: 'המשחק עוד בבנייה. הוא ייפתח אחרי שיהיה אישור הורים מסודר.' }

  const club = CLUB.test(q)
  const site = club || o.ai ? await readPublicInfo() : ''
  if (/חוג|סניף|אימון/.test(q) && /כמה|מחיר|עלות|עולה|מתי|יום|ימים|שעה|שעות|איפה|אילו|איזה|יש/.test(q)) {
    const lines = classLines(site, q)
    if (lines.length) return { by: 'site', text: `${lines.length > 1 ? 'אלה החוגים:' : 'החוג:'}\n${lines.join('\n')}` }
  }

  if (o.ai) {
    if (!o.aiAllowed()) return { by: 'unsure', text: 'שאלתם הרבה בזמן קצר 🙂 חכו כמה דקות, או בחרו תרגיל מהרשימה.' }
    const cards = club ? [] : findCards(q).slice(0, 2).map((x) => cardText(x.card))
    const info = [...cards, pickInfo(site, q)].filter(Boolean).join('\n\n')
    if (info) {
      const a = await askAi(q, info, (o.before ?? []).slice(-2))
      if (a.ok && grounded(a.text, info) && !isPrivateTopic(a.text)) return { by: 'ai', text: a.text }
    }
  }
  const lines = club ? quoteLines(site, q) : []
  if (lines.length) return { by: 'site', text: `זה מה שכתוב באתר:\n${lines.join('\n')}` }
  return best && !club ? { by: 'card', card: best.card.id, text: best.card.short } : { by: 'unsure', text: UNSURE }
}
