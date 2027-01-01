// What the studio voice reads, and only that: numbers, dates and hours in
// Hebrew words, English names in Hebrew letters, and vowel marks where a word
// has two readings. The text on the screen never passes here. Pure code.

type G = 'm' | 'f'
const F = ['אפס', 'אחת', 'שתיים', 'שלוש', 'ארבע', 'חמש', 'שש', 'שבע', 'שמונה', 'תשע', 'עשר']
const M = ['אפס', 'אחד', 'שניים', 'שלושה', 'ארבעה', 'חמישה', 'שישה', 'שבעה', 'שמונה', 'תשעה', 'עשרה']
const TENS = ['', '', 'עשרים', 'שלושים', 'ארבעים', 'חמישים', 'שישים', 'שבעים', 'שמונים', 'תשעים']
const HUNDREDS = ['', 'מאה', 'מאתיים', ...F.slice(3, 10).map((x) => `${x} מאות`)]
const THOUSANDS = ['', 'אלף', 'אלפיים', 'שלושת אלפים', 'ארבעת אלפים', 'חמשת אלפים', 'ששת אלפים', 'שבעת אלפים', 'שמונת אלפים', 'תשעת אלפים', 'עשרת אלפים']
const ORDINAL = ['', 'ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שביעי', 'שמיני', 'תשיעי', 'עשירי']
const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר']

/** 148 → "מאה ארבעים ושמונה". `noun`: a counted word follows, so 2 is "שני" or "שתי". */
export function inWords(n: number, g: G = 'f', noun = false): string {
  const u = g === 'm' ? M : F
  if (n === 2 && noun) return g === 'm' ? 'שני' : 'שתי'
  if (n <= 10) return u[n]
  if (n < 20) return n === 12 ? (g === 'm' ? 'שנים עשר' : 'שתים עשרה') : `${u[n - 10]} ${g === 'm' ? 'עשר' : 'עשרה'}`
  if (n < 100) return n % 10 ? `${TENS[Math.floor(n / 10)]} ו${u[n % 10]}` : TENS[n / 10]
  if (n >= 1_000_000) return String(n)
  const k = Math.floor(n / 1000), h = Math.floor((n % 1000) / 100), r = n % 100
  const parts = [k > 10 ? `${inWords(k, 'm')} אלף` : THOUSANDS[k], HUNDREDS[h]].filter(Boolean)
  if (r) parts.push(r <= 20 || r % 10 === 0 ? `ו${inWords(r, g)}` : inWords(r, g))
  else if (parts.length > 1) parts[1] = `ו${parts[1]}`
  return parts.join(' ')
}

/** 15:30 → "שלוש וחצי". */
function hour(h: number, m: number): string {
  const at = (x: number) => F[x % 12] && x % 12 ? inWords(x % 12) : 'שתים עשרה'
  if (m === 0) return at(h)
  if (m === 15) return `${at(h)} ורבע`
  if (m === 30) return `${at(h)} וחצי`
  if (m === 45) return `רבע ל${at(h + 1)}`
  return `${at(h)} ${m < 20 || m % 10 === 0 ? 'ו' : ''}${inWords(m)}${m < 20 ? ' דקות' : ''}`
}

const year = (y: string) => inWords(Number(y.length === 2 ? `20${y}` : y))
const date = (d: string, mo: string, y?: string) => `${inWords(Number(d), 'm')} ב${MONTHS[Number(mo) - 1]}${y ? ` ${year(y)}` : ''}`

// Names that are written in English, or shortened, and how an Israeli says them.
const NAMES: [RegExp, string][] = [
  [/open\s*session\s*(&|and|ו-?)\s*burger/gi, 'אופן סֶשֶן אֶנד בּוּרגֶר'], [/open\s*session/gi, 'אופן סֶשֶן'],
  [/sleep\s*(&|and)\s*ride/gi, 'סְלִיפּ אֶנד רַייד'], [/teva\s*bike/gi, 'טבע בַּייק'], [/morzine/gi, 'מוֹרזִין'], [/whistler/gi, 'וִויסטלֶר'],
  [/mountain\s*bike/gi, 'מאונטן בייק'], [/\bXCO\b/gi, 'איקס סי או'], [/\bXCC\b/gi, 'איקס סי סי'], [/(?<=האות )L\b/g, 'אל'], [/\bMTB\b/gi, 'אם טי בי'], [/\bBMX\b/gi, 'בי אם אקס'], [/\bUCI\b/gi, 'יו סי איי'], [/\bPSI\b/gi, 'פי אס איי'],
  [/\bVIP\b/gi, 'וי איי פי'], [/\bPremium\b/gi, 'פרימיום'], [/\bEnduro\b/gi, 'אנדוּרוֹ'], [/\bDownhill\b/gi, 'דאונהיל'], [/\bWhatsApp\b/gi, 'ווטסאפ'],
  [/\bRed\s*Bull\b/gi, 'רד בול'], [/\bkg\b/gi, 'קילו'], [/\bkm\b/gi, 'קילומטר'],
  [/ק["״'׳]{1,2}מ/g, 'קילומטר'], [/ס["״'׳]{1,2}מ/g, 'סנטימטר'], [/מ["״'׳]{1,2}מ/g, 'מילימטר'], [/ק["״'׳]{1,2}ג/g, 'קילו'], [/מתנ["״'׳]{1,2}ס/g, 'מתנס'],
  [/ת["״'׳]{1,2}ז(?![א-ת])/g, 'תעודת זהות'], [/סה["״'׳]{1,2}כ/g, 'סך הכול'], [/בע["״'׳]{1,2}מ/g, 'בעם'], [/דק["'׳](?![א-ת])/g, 'דקות'], [/צ["'׳]אט/g, 'צ׳אט'],
]

// Words with two readings, or that come from English: marked the way they are said here.
// Only whole words, also after one letter that joins them (ב, ל, מ, ה, ו, ש, כ).
const MARKED: [string, string][] = [
  ['משגב', 'מִשׂגָב'], ['ביריה', 'בִּירִיָה'], ['מטה אשר', 'מַטֶה אָשֵׁר'], ['מצפה', 'מִצפֵּה'], ['מורזין', 'מוֹרזִין'], ['שכניה', 'שְׁכַניָה'],
  ['עברו', 'עִברוּ'], ['כתבו', 'כִּתבוּ'], ['קראו', 'קִראוּ'], ['סמנו', 'סַמנוּ'], ['דברו', 'דַבּרוּ'], ['נסו', 'נַסוּ'], ['ספרו', 'סַפּרוּ'], ['אמרו', 'אִמרוּ'], 
  ['דרט', 'דֶרט'], ['ברם', 'בֶּרם'], ['ברמים', 'בֶּרמים'], ['בלם', 'בֶּלֶם'], ['בולם', 'בּוֹלֵם'], ['טייבל', 'טֵייבּל'], ['גאפ', 'גֶאפּ'], ['דאבל', 'דַאבּל'], ['דרופ', 'דרוֹפּ'],
  ['וויפ', 'וִויפּ'], ['טיילוויפ', 'טֵיילוִויפּ'], ['בקפליפ', 'בֶּקפלִיפּ'], ['פאמפטרק', 'פַּאמפּטרֶק'], ['פאמפ', 'פַּאמפּ'], ['באני הופ', 'בַּאנִי הוֹפּ'], ['מנואל', 'מֶנוּאֶל'],
  ['ווילי', 'וִוילִי'], ['גרביטי', 'גרֶבִיטִי'], ['אנדורו', 'אֶנדוּרוֹ'], ['אופני הרים', 'אופני הָרים'], ['רכיבת הרים', 'רכיבת הָרים'],
]
const marked = (s: string) => MARKED.reduce((t, [a, b]) => t.replace(new RegExp(`(?<![א-ת\u0591-\u05C7])([ובלמהשכ]{0,2})${a}(?![א-ת\u0591-\u05C7'׳"״])`, 'g'), (_, p: string) => p + b), s)

// What is counted decides between "שלושה" and "שלוש".
const MEN = /^\s?(ימים|יום|חודשים|חודש|שבועות|שבוע|ילדים|ילד|רוכבים|אנשים|משתתפים|נרשמים|מקומות|מפגשים|מפגש|אימונים|אימון|טיולים|גלגלים|מטר|מטרים|סנטימטר|מילימטר|קילו|קילומטר|אחוז|אחוזים|שקל|שקלים|יורו|דולר|לילות|לילה|מדריכים|סניפים|תרגילים|שלבים|דברים|סוגים|אופניים|ליטר|צעדים)(?![א-ת])/
const WOMEN = /^\s?(שנים|שעות|דקות|שניות|פעמים|שאלות|נקודות|קבוצות|מעלות|קפיצות|תשובות|ירידות|דרכים|בנות|רמות|פעילויות|מידות|אצבעות)(?![א-ת])/

/** Everything with digits in it, the longest shapes first. */
function digits(s: string): string {
  // A joining letter keeps no dash before a word: "ב-12.2" is "בשנים עשר".
  let t = s.replace(/(?<![א-ת])([ובלמהשכ]{1,2})[-־–](?=\d)/g, '$1').replace(/(?<![\d.])360(?!\d)/g, 'שלוש מאות שישים')
  // The start of a phone number, "052", digit by digit.
  t = t.replace(/(?<![\d:.,/])0\d{1,3}(?![\d:]|[./,]\d)/g, (d) => [...d].map((c) => F[Number(c)]).join(' '))
  const D = '(\\d{1,2})', MO = '(0?[1-9]|1[0-2])', Y = '(?:[./](20\\d{2}|\\d{2}))?', TO = '\\s?[–־-]\\s?', NOT = '(?![\\d:]|[./]\\d)'
  const before = '(?<![\\d:.,/])'
  // 24/7/2027 – 1/8/2027, then 11–12.3, then 12.2 and 12.2.2027.
  t = t.replace(new RegExp(`${before}${D}[./]${MO}${Y}${TO}${D}[./]${MO}${Y}${NOT}`, 'g'), (_, a, b, y1, c, d, y2) => `${date(a, b, y1 === y2 ? undefined : y1)} עד ${date(c, d, y2)}`)
  t = t.replace(new RegExp(`${before}${D}${TO}${D}[./]${MO}${Y}${NOT}`, 'g'), (_, a, b, c, y) => `${inWords(Number(a), 'm')} עד ${date(b, c, y)}`)
  t = t.replace(new RegExp(`${before}${D}[./]${MO}${Y}${NOT}(?!\\s?(?:אינץ|פי אס|בר(?![א-ת])|סנטימטר|מילימטר|מטר|קילו|שניות|שעות|אחוז|%|שקל))`, 'g'), (all, a, b, y) => (Number(a) >= 1 && Number(a) <= 31 ? date(a, b, y) : all))
  // 21–22 בינואר 2027
  const names = MONTHS.join('|')
  t = t.replace(new RegExp(`${before}${D}(?:${TO}${D})?(?= ב(?:${names}))`, 'g'), (_, a, b) => `${inWords(Number(a), 'm')}${b ? ` עד ${inWords(Number(b), 'm')}` : ''}`)
  // 10:00–13:30
  const H = '([01]?\\d|2[0-4]):([0-5]\\d)'
  t = t.replace(new RegExp(`${before}${H}${TO}${H}(?!\\d)`, 'g'), (_, a, b, c, d) => `${hour(Number(a), Number(b))} עד ${hour(Number(c), Number(d))}`)
  t = t.replace(new RegExp(`${before}${H}(?!\\d)`, 'g'), (_, a, b) => hour(Number(a), Number(b)))
  t = t.replace(/מקום (10|[1-9])(?!\d)/g, (_, n) => `מקום ${ORDINAL[Number(n)]}`)
  t = t.replace(/(\d)\s?%/g, '$1 אחוז').replace(/(\d)\+/g, '$1 ומעלה').replace(/(\d),(?=\d{3}(?!\d))/g, '$1')
  // 6–12: the word after it counts both.
  t = t.replace(/(?<![\d.])(\d{1,6})\s?[–־-]\s?(?=\d)/g, '$1 עד ')
  return t.replace(/(?<![\d.])(\d{1,6})(?:\.(\d{1,2}))?(?!\d)(\s?[א-ת]+)?/g, (all, a: string, frac: string | undefined, next: string | undefined, at: number, src: string) => {
    const n = Number(a), rest = src.slice(at + a.length + (frac ? frac.length + 1 : 0))
    // "6 עד 12 שנים": look past the "עד".
    const seen = rest.replace(/^ עד \d{1,6}/, '')
    const g: G = MEN.test(seen) ? 'm' : 'f'
    const counted = MEN.test(rest) || WOMEN.test(rest)
    if (frac) return `${inWords(n, g)}${Number(frac) * (frac.length === 1 ? 10 : 1) === 50 ? ' וחצי' : ` נקודה ${inWords(Number(frac))}`}${next ?? ''}`
    if (n === 1 && counted) return `${(next ?? '').trim()} ${g === 'm' ? 'אחד' : 'אחת'}`
    return `${inWords(n, g, counted)}${next ?? ''}`
  })
}

/** The bot's words as the studio voice should read them. */
export function pronounce(s: string): string {
  let t = s
    // Each line of a list is a sentence of its own.
    .replace(/([^.!?:,\n])[ \t]*\n+/g, '$1. ').replace(/\n+/g, ' ')
  for (const [a, b] of NAMES) t = t.replace(a, b)
  t = t
    // Classes: "ג–ו"
    .replace(/(?<![א-ת])([א-ט])['׳]?\s?[–־-]\s?([א-ט])['׳]?(?![א-ת"״])/g, '$1׳ עד $2׳')
    .replace(/₪\s?([\d,.]*\d)|([\d,.]*\d)\s?₪/g, (_, x, y) => `${x ?? y} שקל`).replace(/ש["״'׳]{1,2}ח/g, 'שקל')
    // "רוכב/ת", "מאשר/ת", "בן/בת"
    .replace(/(?<![א-ת])בן\/(ה?)בת/g, 'בן או $1בת').replace(/([א-ת])\/(ת|ה|י|ים|ות|ית)(?![א-ת])/g, '$1').replace(/([א-ת])\s?\/\s?(?=[א-ת])/g, '$1 או ')
  t = digits(t)
  t = t.replace(/(?<![א-ת])([ובלמהשכ]{1,2})[-־](?=[א-ת])/g, '$1')
  return marked(t)
    .replace(/(?<=כמה |קוראים לך |תודה |היי )בני(?=[?!.,]|$)|בני(?= להט)/g, 'בֶּנִי')
    .replace(/\s?·\s?/g, ', ').replace(/\s[–-]\s/g, ', ').replace(/\s?\(([^)]*)\)/g, ', $1,').replace(/\s?&\s?/g, ' וגם ')
    .replace(/["“”״«»]/g, '').replace(/,\s*([,.?!:])/g, '$1').replace(/\s+/g, ' ').trim()
}
