// First names that are common in Israel, as anyone would list them. They help
// speech recognition, and tell the bot when a name it heard is worth asking
// about ("שמעתי עמיון. נכון?"). Nobody's real registration is in here.
import { apart, sound } from '@/lib/bot/lexicon'

/** Said most often to this bot: children's names first. Under a hundred, so a short recording is billed as short. */
const COMMON = 'אמיר נועם דוד אורי איתי יונתן אריאל עומר דניאל רועי יובל עידו אלון גיא ליאם רפאל אייל תומר שחר אסף עמית ניר רון אדם יהודה משה יוסף אברהם אלעד אביב נדב עילי לביא ארי איתמר הראל יואב עמרי ינאי דור גל ים טל שי רז נבו כפיר אביתר מאור אופיר בן עידן רום ניתאי יאיר נועה תמר מאיה אביגיל איילה יעל שירה אדל טליה מיכל אלה רוני ליה עדי הילה דנה אורי לירון שיר הדס רות שרה מיה גאיה עלמה נגה אלמה מעיין גילי ענבר ליאור בר איילת'.split(' ')
const MORE = 'בני בנימין נתי נתן אבי אבנר אבשלום אהוד אהרון אופק אור אורן אושר אילן איל אלי אליה אליהו אלכס אלמוג אלישע אמנון ארז אריק אשר בועז ברק גבריאל גדי גיל גלעד גדעון גרשון דביר דוראל דורון דן דני דקל דרור הלל זיו זאב חגי חיים חן חנן יגאל ידידיה יהונתן יהל יואל יובב יוחאי יוני יותם ינון יעקב יפתח יצחק ירדן ירון ישי ישראל כרמל לאו לוטם לי ליאב ליבי לידור מאיר מוטי מיכאל מיקי מישל מתן מתניה נבות נוי נחום ניצן נמרוד נעם נריה סהר עדן עודד עוז עופר עופרי עזרא עמוס עמיחי עמיר ערן פלג צבי צור צחי קובי קורן ראובן רותם רם רן רענן רפי שאול שגיא שגב שלו שלום שלומי שלמה שמואל שמעון שקד תאיר תום אביה אביטל אבישג אגם אופירה אורית אורלי אורנה אילנה איריס אירית אלינור אסתר אפרת אריאלה בת-אל ברכה גאולה גליה גלי גפן דבורה דורית דליה דפנה דקלה הגר הדר הודיה הילי הילית ורד זוהר חגית חוה חנה טובה טלי יהודית יוכבד יולי יסמין יפעת ירדנה כנרת כרמית לאה לי-ים ליאת לילך לימור לינוי ליסה מאי מגי מור מורן מזל מיטל מירב מירי מרים נאוה נוגה נופר נורית נטע נטלי נילי נעה נעמה נעמי סיגל סיון סתיו עדינה עדית עידית ענת עפרה פנינה קרן רבקה רונית רונה רחל רינת רעות שולמית שושנה שי-לי שיראל שלומית שני תהילה מוחמד אחמד עלי חסן חוסיין יוסוף איברהים עומאר כרים סאמר מחמוד אמין ראמי סמי נור לין לילא מרים סארה ריאן ג׳וד אלכסנדר מקסים מיכאלה אנה אנסטסיה סופי סופיה אמה אמילי נינה רומי רומא'.split(' ')

const bare = (w: string) => w.replace(/["'׳״.,!?\u0591-\u05C7]/g, '')
const KNOWN = new Set([...COMMON, ...MORE].map(bare))

/** For the speech service: what to expect when a name is asked for. */
export const NAME_TERMS = [...new Set(COMMON)].slice(0, 95)
export const NAMES_LINE = [...new Set(COMMON)].slice(0, 64).join(', ')

/** Takes the whole name: "בת שבע כהן" has two words in its first name. */
export const knownName = (name: string) => KNOWN.has(bare(name.split(' ')[0])) || /^(בת שבע|בת אל|שי לי|לי ים|אבו|אום) /.test(`${name} `)

/** Up to three known names that sound like the one that was heard. */
export function nearNames(first: string): string[] {
  const h = bare(first), s = sound(h)
  return [...KNOWN].filter((n) => n.length > 1 && n !== h)
    .map((n) => { const x = sound(n); return { n, far: apart(s, x) / Math.max(s.length, x.length) * 0.6 + apart(h, n) / Math.max(h.length, n.length) * 0.4 + (h[0] === n[0] ? 0 : 0.08) + (COMMON.includes(n) ? 0 : 0.12) } })
    .filter((x) => x.far < 0.5).sort((a, b) => a.far - b.far).slice(0, 3).map((x) => x.n)
}
