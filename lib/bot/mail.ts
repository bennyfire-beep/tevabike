// A mail address that was said aloud. People mix English words, single letters
// and Hebrew words for the signs: "דנה נקודה לוי שטרודל ג'ימייל נקודה קום".
// What comes out is always shown and asked about before it is written, because
// a wrong address sends the payment mail to someone else. Pure code, runs on
// the visitor's phone; no model ever sees the address.
import { numbers } from '@/lib/bot/spoken'

export type Part = { user?: string; host?: string }
export type Heard = { mail: string } | { have: Part; say: string }

/** English letters as speech recognition writes them in Hebrew. "איי" is A or I: the eye decides, on the screen. */
const LETTERS: Record<string, string> = {
  איי: 'a', אי: 'e', אה: 'a', ביי: 'b', בי: 'b', סי: 'c', די: 'd', דיי: 'd', אף: 'f', 'ג\'י': 'g', גי: 'g', אייץ: 'h', 'אייצ\'': 'h', 'אייץ\'': 'h', 'איצ\'': 'h', אייצ: 'h', 'איץ\'': 'h',
  'ג\'יי': 'j', גיי: 'j', קיי: 'k', קי: 'k', אל: 'l', אם: 'm', אן: 'n', או: 'o', פי: 'p', קיו: 'q', אר: 'r', אס: 's', טי: 't', יו: 'u', וי: 'v', ויי: 'v', אקס: 'x', וואי: 'y', ווי: 'y', וויי: 'y', זי: 'z', זד: 'z',
}
/** Hebrew names and words that are common in addresses, in their usual English spelling. */
const WORDS: Record<string, string> = Object.fromEntries(`
דנה dana|לוי levi|כהן cohen|יוסי yossi|משה moshe|דוד david|דויד david|מיכל michal|נועה noa|נעה noa|רון ron|רונית ronit|גל gal|טל tal|שיר shir|שירי shiri|עדי adi|עידו ido|עדו ido|ליאור lior|אורי ori|אור or|בן ben|בני benny|דני danny|דניאל daniel|יעל yael
מאיה maya|מיה mia|תמר tamar|רותם rotem|עומר omer|עמרי omri|עומרי omri|אמיר amir|איתי itay|איתמר itamar|יונתן yonatan|יואב yoav|נדב nadav|גיא guy|אייל eyal|אלון alon|אסף asaf|ארז erez|אבי avi|חן chen|הדר hadar|ענת anat|אורית orit|ורד vered|סיון sivan|לימור limor
שרון sharon|קרן keren|אלי eli|יובל yuval|ניר nir|עמית amit|רועי roy|שי shai|שחר shahar|נטע neta|הילה hila|רן ran|אופיר ofir|סתיו stav|ברק barak|מזרחי mizrahi|פרץ peretz|ביטון biton|אזולאי azulay|פרידמן friedman|אברהם avraham|גולן golan|רוזן rosen|שגב segev
אינפו info|אופיס office|בייק bike|בייקס bikes|רייד ride|ריידר rider|פייר fire|סקיי sky|סטודיו studio|דיזיין design|פמילי family|משפחת mishpachat|טבע teva|פרו pro|מיי my|מאונטן mountain|גליל galil
`.trim().split(/[|\n]/).map((x) => x.trim().split(' ') as [string, string]))

const AT = /(?:^|\s)[בו]?(?:שטרודל|סטרודל|שטרודול|שטרודר|שטורדל|שטרודעל|כרוכית|קרוכית|אט|at|shtrudel|strudel)(?=\s|$)/g
const SIGNS: [RegExp, string][] = [
  [/(?:^|\s)(?:קו תחתון|קו תחתי|קו למטה|אנדרסקור|אנדר סקור|under ?score)(?=\s|$)/g, ' _ '],
  [/(?:^|\s)(?:מקף|מינוס|קו מפריד|קו אמצעי|קו רגיל|hyphen|dash|minus)(?=\s|$)/g, ' - '],
  [/(?:^|\s)(?:פלוס|plus)(?=\s|$)/g, ' + '],
  [/(?:^|\s)(?:נקודה|נקודת|הנקודה|דוט|dot|point)(?=\s|$)/g, ' . '],
]
const GMAIL = '(?:ג\'?[יי]?\\s?-?[מי]+יי?ל|ג\'יי? מייל|גי מייל|ג\'מייל|g ?-?mail|gimail|jimail|jmail|gmeil)'
const HOSTS: [RegExp, string, string][] = [
  [new RegExp(`(?:^|\\s)${GMAIL}(?=[\\s.]|$)`), 'gmail', 'com'],
  [/(?:^|\s)(?:וואלה|ואלה|וולה|walla|wala|voila)(?=[\s.]|$)/, 'walla', 'co.il'],
  [/(?:^|\s)(?:הוטמייל|הוט מייל|חוטמייל|הוטמיל|hot ?mail)(?=[\s.]|$)/, 'hotmail', 'com'],
  [/(?:^|\s)(?:אאוטלוק|אווטלוק|אוטלוק|אאוט לוק|outlook|out look)(?=[\s.]|$)/, 'outlook', 'com'],
  [/(?:^|\s)(?:יאהו|יהו|yahoo)(?=[\s.]|$)/, 'yahoo', 'com'],
  [/(?:^|\s)(?:אייקלאוד|איי קלאוד|אייקלוד|i ?cloud)(?=[\s.]|$)/, 'icloud', 'com'],
  [/(?:^|\s)(?:נטוויז'ן|נטויזן|נטוויזן|netvision)(?=[\s.]|$)/, 'netvision', 'net.il'],
  [/(?:^|\s)(?:לייב|live)(?=[\s.]|$)/, 'live', 'com'],
]
const ENDS: [RegExp, string][] = [
  [/(?:^|\s)(?:קו|קוו|co|סי או)[\s.]*(?:איי? ?אל|איל|il|אייאל)(?=\s|$)/g, ' co.il '],
  [/(?:^|\s)(?:נט|net)[\s.]*(?:איי? ?אל|איל|il)(?=\s|$)/g, ' net.il '],
  [/(?:^|\s)(?:קום|קומ|com|calm|come)(?=\s|$)/g, ' com '], [/(?:^|\s)(?:נט|net)(?=\s|$)/g, ' net '], [/(?:^|\s)(?:אורג|org)(?=\s|$)/g, ' org '],
]

/** One line, small letters, signs as signs. */
function signs(raw: string): string {
  let v = ` ${raw.replace(/[\u0591-\u05C7]/g, '').replace(/[׳`’‘]/g, '\'').replace(/[״"“”]/g, '').toLowerCase()} `
    .replace(/[.!?,;:\s]+$/, ' ').replace(/[,;:!?]/g, ' ').replace(/\.(?=\s)/g, ' ')
  // B-E-N-N-Y, spelled.
  v = v.replace(/(?:^|(?<=\s))(?:[a-z]-){2,}[a-z](?=\s|$|@)/g, (x) => x.replace(/-/g, ''))
  // "tom.ridershtrudel@yahoo.com": the sign was written twice, once as a word.
  v = v.replace(/[\s.]*s(?:c?h)?tr[uo]+d[e]?l[\s.]*@/g, '@')
  v = v.replace(/@/g, ' @ ').replace(/\s+/g, ' ')
  for (const [re, s] of SIGNS) v = v.replace(re, s)
  return v.replace(AT, ' @ ').replace(/\s+/g, ' ').trim()
}

const LEAD = /^(?:(?:אז|אוקיי|אוקי|טוב|כן|לא|בעצם|סליחה|כתובת|כתובת המייל|המייל|מייל|האימייל|אימייל|המייל שלי|שלי|זה|זו|הוא|היא|אמרתי|נכון|email|my|is)\s+)+/

/** What comes before the @. `odd`: a Hebrew word that cannot be written in English for sure. */
function userOf(v: string): { user: string; odd?: string } {
  let out = ''
  for (const w of numbers(v.replace(LEAD, '').replace(/([a-z\d])\.(?=[a-z\d])/g, '$1 . ')).split(/\s+/).filter(Boolean)) {
    if (/^[a-z\d._+-]+$/.test(w)) { out += w; continue }
    const k = w.replace(/[^א-ת']/g, '')
    if (!k) continue
    const as = LETTERS[k] ?? WORDS[k.replace(/'/g, '')]
    if (!as) return { user: out, odd: w }
    out += as
  }
  return { user: out.replace(/^[._+-]+|[._+-]+$/g, '').replace(/\.{2,}/g, '.') }
}

/** What comes after the @. */
function hostOf(v: string): string {
  let t = ` ${v} `.replace(/ \. /g, ' ').replace(/\s+/g, ' ')
  for (const [re, name, end] of HOSTS) {
    if (!re.test(t)) continue
    const after = t.replace(re, ' ').replace(/\./g, ' ')
    if (name === 'walla') return /קום|com/.test(after) ? 'walla.com' : 'walla.co.il'
    if (name === 'yahoo' || name === 'hotmail' || name === 'outlook') return /(?:קו|co)\s*(?:איי? ?אל|איל|il)/.test(after) ? `${name}.co.il` : `${name}.${end}`
    return `${name}.${end}`
  }
  t = ` ${v} `
  for (const [re, s] of ENDS) t = t.replace(re, s)
  const all = t.replace(/\s*\.\s*/g, '.').trim().split(/\s+/)
  const end = all.length > 1 && /^(com|co\.il|net|net\.il|org)$/.test(all[all.length - 1]) ? `.${all.pop()}` : ''
  const { user, odd } = userOf(all.join(' '))
  const host = `${user}${end}`.replace(/\.{2,}/g, '.')
  return !odd && /^[a-z\d][a-z\d-]*(\.[a-z\d-]+)*\.[a-z]{2,}$/.test(host) ? host : ''
}
const knownHost = (v: string) => HOSTS.map(([re]) => re.exec(` ${v} `)).filter((m) => m !== null).sort((a, b) => a.index - b.index)[0]

const SPELL = 'אמרו רק את מה שלפני השטרודל, אות אחרי אות באנגלית, או כתבו כאן למטה.'
/**
 * An address said whole or in parts. `have` is what is already known of it.
 * null: nothing in it sounds like an address.
 */
export function mailHeard(raw: string, have: Part = {}): Heard | null {
  const v = signs(raw)
  if (!v) return null
  const at = v.split('@').map((x) => x.trim())
  let left = '', right = ''
  if (at.length > 2) return { have: {}, say: 'שמעתי שתי כתובות. אמרו את המייל פעם אחת, לאט, או כתבו כאן למטה.' }
  if (at.length === 2) [left, right] = at
  else {
    const k = knownHost(v)
    if (k) { left = ` ${v} `.slice(0, k.index).trim(); right = ` ${v} `.slice(k.index).trim() }
    else if (have.user && !have.host) right = v
    else if ((have.host && v.split(' ').length <= 6) || /[a-z]{3,}|\d/.test(v) || v.split(' ').every((w) => LETTERS[w] || /^[a-z\d._-]$/.test(w))) left = v
    else return null
  }
  const u = left ? userOf(left) : { user: have.user ?? '' }
  const host = right ? hostOf(right) : have.host ?? ''
  if (left && (u.odd || !u.user)) return { have: { host }, say: `${u.odd ? `לא הצלחתי לכתוב ״${u.odd.replace(/[^א-ת' ]/g, '')}״ באנגלית` : 'לא קלטתי את ההתחלה'}. ${SPELL}` }
  if (!u.user) return { have: { host }, say: host ? `יש לי ${host}. ${SPELL}` : 'לא קלטתי את המייל. אמרו אותו לאט, או כתבו כאן למטה.' }
  if (!host) return { have: { user: u.user }, say: right ? 'לא קלטתי מה בא אחרי השטרודל. למשל, ג\'ימייל נקודה קום.' : 'ומה בא אחרי השטרודל? למשל, ג\'ימייל נקודה קום.' }
  const mail = `${u.user}@${host}`
  return /^[a-z\d][a-z\d._+-]{0,63}@[a-z\d.-]+\.[a-z]{2,}$/.test(mail) ? { mail } : { have: { host }, say: `לא קלטתי טוב. ${SPELL}` }
}

const HOST_ALOUD: Record<string, string> = { gmail: 'ג\'ימייל', walla: 'וואלה', hotmail: 'הוטמייל', outlook: 'אאוטלוק', yahoo: 'יאהו', icloud: 'אייקלאוד' }
/** The address as it is read back. Without an @ on purpose: the voice never gets an address in any other sentence. */
export function mailAloud(mail: string): string {
  const [user, host] = mail.split('@')
  const signsOf = (s: string) => s.replace(/\./g, ' נקודה ').replace(/_/g, ' קו תחתון ').replace(/-/g, ' מקף ').replace(/\+/g, ' פלוס ').replace(/([a-z])(?=\d)|(\d)(?=[a-z])/g, '$& ')
  // A bundle with no vowels is read letter by letter.
  const word = (w: string) => (/^[a-z]+$/.test(w) && !/[aeiouy]/.test(w) ? w.split('').join(' ') : w)
  const name = host.split('.')[0]
  return `${signsOf(user).split(/\s+/).map(word).join(' ')} שטרודל ${HOST_ALOUD[name] ?? name} ${signsOf(host.slice(name.length)).replace(/\bcom\b/g, 'קום').replace(/\bco\b/g, 'קו').replace(/\bil\b/g, 'איי אל').replace(/\bnet\b/g, 'נט').trim()}`.replace(/\s+/g, ' ').trim()
}
