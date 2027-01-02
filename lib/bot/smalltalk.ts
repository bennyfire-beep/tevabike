// Ordinary conversation: good morning, how are you, thanks, goodbye. Written
// here and not left to the AI, so it works for children too, costs nothing and
// never says "I don't know" to a hello. Every answer leads on to something the
// bot can really do.

export type Offer = 'register' | 'tricks' | 'results' | 'cancel'
export type SmallTalk = {
  /** Said when the message was only small talk. */
  text: string
  /** What a "yes" to this answer means. */
  offer?: Offer
}

const clean = (s: string) => s
  .replace(/[\u0591-\u05C7\u200b-\u200f\u202a-\u202e]/g, '').replace(/[\p{Extended_Pictographic}\uFE0F]/gu, ' ')
  .replace(/["'׳״`]/g, '').replace(/[.,!?؟;:()…\-–~]+/g, ' ').replace(/([א-תa-z])\1{2,}/gi, '$1').replace(/\s+/g, ' ').trim().toLowerCase()

type Kind = 'morning' | 'noon' | 'evening' | 'night' | 'shabbat' | 'holiday' | 'hi' | 'how' | 'fine' | 'thanks' | 'bye' | 'filler'

// Longest first inside each kind; tried again and again from the start of the message.
const OPENERS: [Kind, RegExp][] = [
  ['morning', /^(בוקר (טוב|אור|מצוין|נפלא)|בוקר|גוד מורנינג|good morning)(?= |$)/],
  ['noon', /^(צהריים טובים|צהרים טובים|אחר הצהריים טובים|אחהצ טוב)(?= |$)/],
  ['evening', /^(ערב (טוב|נעים|מצוין)|good evening)(?= |$)/],
  ['night', /^(לילה (טוב|מנוחה)|good night)(?= |$)/],
  ['shabbat', /^(שבת שלום|שבוע טוב|סופש (נעים|טוב)|סוף שבוע (נעים|טוב))(?= |$)/],
  ['holiday', /^(חג (שמח|חנוכה שמח)|שנה טובה|מועדים לשמחה)(?= |$)/],
  // "מה העננים" is how speech recognition often writes "מה העניינים".
  ['how', /^(מה (הענ[ייי]*נ[ייי]*ם|העניין|עניינים|ענינים|השמע|נשמעה|נשמה|שלומח|שלומך|שלומכם|שלום לך|נשמע|המצב|קורה|העניינים|איתך|אתך|הולך|חדש)( איתך| אתך| היום| אצלך| אצלכם)?|מה מה|איך (אתה|את|אתם|הולך|המצב|היה הבוקר|עובר היום)( היום| מרגיש| מרגישה)?|הכל (טוב|בסדר) (איתך|אתך|אצלך)|how are you|whats up)(?= |$)/],
  ['fine', /^(((אני|אנחנו) )?(הכל |הכול )?(ממש |מאוד )?(טוב|סבבה|מצוין|מצויין|אחלה|בסדר גמור|בסדר|מעולה|יופי|נהדר|מושלם|פצצה)( מאוד| ממש)?|ברוך השם|ברוך ה|בה|תודה לאל)(?= |$)/],
  ['thanks', /^(תודה( רבה)?( לך| לכם)?( על העזרה| על הכל| על הכול)?|תודות|אלופים|אלוף|אתה (מלך|אלוף|תותח|חמוד|גדול)|תותח|כל הכבוד|יישר כוח|thanks|thank you)(?= |$)/],
  ['bye', /^(ביי( ביי)?|להתראות|נתראה|יאללה ביי|יום (טוב|נעים|מקסים)|המשך יום (טוב|נעים|מקסים)|bye)(?= |$)/],
  ['hi', /^(היי|הי|היוש|אהלן( וסהלן)?|הלו|שלום( לך| לכם| וברכה)?|הולה|יו|וואלה|hello|hi|hey)(?= |$)/],
  ['filler', /^(אחי|אחשלי|גבר|חבר|חברים|בוט|נשמה|מותק|נעים מאוד|נעים להכיר|לך|לכם|גם|אז|ו|ואתה|ואת|ומה איתך|ומה אתך|ומה נשמע|ומה שלומך|ומה שלומכם|היום|תגיד|תגידי|תגידו|שומע|תשמע)(?= |$)/],
]

const pick = (list: string[]) => list[Math.floor(Math.random() * list.length)]

const HELLO: Partial<Record<Kind, string>> = {
  morning: 'בוקר טוב', noon: 'צהריים טובים', evening: 'ערב טוב', night: 'לילה טוב', shabbat: 'שבת שלום', holiday: 'חג שמח', hi: 'היי',
}

const HOW = [
  'אצלי מצוין, הגלגלים מסתובבים.',
  'מעולה, בדיוק נחתתי מקפיצה!',
  'הכול טוב, רק רוכב ועונה.',
]
const LEAD: { text: string; offer?: Offer }[] = [
  { text: 'ומה שלומכם? באתם להירשם, ללמוד תרגיל, או סתם לדבר אופניים?' },
  { text: 'ואתם, מה שלומכם? אפשר להירשם לפעילות, ללמוד תרגיל, או לבדוק מי מוביל בעולם.' },
]
const NEXT = 'אז מה בא לכם: להירשם לפעילות, ללמוד תרגיל, או לראות מי מוביל בעולם?'

/** Reads the small talk off the start of a message. `rest` is what is left to answer. */
export function readSmallTalk(raw: string): { kinds: Set<Kind>; rest: string } {
  let left = clean(raw)
  const kinds = new Set<Kind>()
  for (let go = true; go && left;) {
    go = false
    for (const [kind, re] of OPENERS) {
      const m = left.match(re)
      if (!m) continue
      // "טוב, אני רוצה להירשם" - the word is a filler here, not an answer to "how are you".
      kinds.add(kind)
      if (/^ו(אתה|את|מה)/.test(m[0])) kinds.add('how')
      left = left.slice(m[0].length).trim()
      go = true
      break
    }
  }
  return { kinds, rest: left }
}

/** The greeting to put before an answer: "בוקר טוב, כמה עולה חוג?" gets a good morning and a price. */
export function greetingFor(kinds: Set<Kind>): string {
  const hello = (Object.keys(HELLO) as Kind[]).find((k) => k !== 'hi' && kinds.has(k)) ?? (kinds.has('hi') ? 'hi' : null)
  return hello ? `${HELLO[hello]}! ` : ''
}

export function smallTalk(kinds: Set<Kind>): SmallTalk | null {
  const greet = greetingFor(kinds)
  if (kinds.has('bye') || (kinds.has('night') && !kinds.has('how'))) return { text: `${kinds.has('night') ? 'לילה טוב' : 'ביי'}, היה כיף! אני כאן כשתרצו. רכיבה בטוחה` }
  if (kinds.has('how')) return { text: `${greet}${kinds.has('fine') ? 'כיף לשמוע! ' : ''}${pick(HOW)} ${kinds.has('fine') ? NEXT : pick(LEAD.map((l) => l.text))}` }
  if (greet) return { text: `${greet}${kinds.has('fine') ? `כיף לשמוע! ${NEXT}` : pick(['כיף שבאתם. מה שלומכם?', 'איזה כיף. מה שלומכם היום?'])}` }
  if (kinds.has('thanks') && !kinds.has('fine')) return { text: pick(['בכיף! יש עוד משהו? הרשמה, תרגיל או תוצאות?', 'בשמחה, בשביל זה אני כאן. עוד משהו?']) }
  if (kinds.has('fine')) return { text: `כיף לשמוע! ${NEXT}` }
  if (kinds.has('filler')) return { text: `אני כאן. ${NEXT}` }
  return null
}

const ABOUT: [RegExp, SmallTalk][] = [
  [/^((היי|הלו|הלו הלו|אהלן),? )?((אתה |את )?(שומע|שומעת)( אותי| אותנו)?|(אתה |את )?(יכול|יכולה) לשמוע( אותי| אותנו)?|אפשר לדבר (איתך|אליך)( בקול)?|שומעים אותי)$/,
    { text: 'שומע מצוין. לחצו על המיקרופון ליד שורת הכתיבה ודברו. אפשר גם להירשם ככה, שאלה אחרי שאלה. רוצים להתחיל?', offer: 'register' }],
  [/^(מי|מה) (אתה|את|זה|אתם)( בכלל| בעצם)?$|^(איך קוראים לך|מה השם שלך|מה שמך)$|(אתה|את) (בוט|רובוט|אמיתי|בן אדם|בנאדם|אדם|מחשב|ai|בינה מלאכותית)( או .+)?$/,
    { text: 'אני הבוט של טבע בייק. תוכנה, לא בן אדם, אבל משוגע על אופניים. אני רושם לפעילויות, מסביר תרגילים ומראה מי מוביל בעולם. רוצים לראות מה פתוח להרשמה?', offer: 'register' }],
  [/^(מה (אתה|את) (יודע|יכול|יודעת|יכולה|עושה)( לעשות| להגיד| לספר)?|(במה|איך) (אתה|את) (יכול|יכולה) לעזור( לי| לנו)?|עזרה|מה אפשר (לשאול|לעשות)( פה| כאן)?( אותך)?|מה יש (פה|כאן)|מה עושים (פה|כאן)|help)$/,
    { text: 'שלושה דברים אני עושה הכי טוב:\nלרשום אתכם לחוג או לפעילות.\nלהסביר תרגילים וקפיצות, שלב אחרי שלב.\nלהראות מי מוביל בעולם.\nרוצים להתחיל בהרשמה?', offer: 'register' }],
  [/^(אני )?(קצת )?(עייף|עייפה|משועמם|משעמם לי|אין לי כוח|לא משהו|ככה ככה|על הפנים)( היום)?$/,
    { text: 'קורה. לפעמים סיבוב קטן על האופניים מסדר את הראש. רוצים שאראה לכם תרגיל קליל?', offer: 'tricks' }],
  [/^(אני )?(קצת |ממש )?(עצוב|עצובה|לא טוב לי|רע לי|קשה לי|בודד|בודדה)( לי)?( היום)?$/,
    { text: 'מצטער לשמוע. אני רק בוט של אופניים, אז הכי טוב לדבר על זה עם מישהו קרוב שאתם סומכים עליו. ואם בא לכם קצת לחשוב על משהו אחר, אני כאן.' }],
  [/^(ספר|תספר|יש לך)( לי| לנו)? (בדיחה|משהו מצחיק)$/,
    { text: 'למה האופניים לא עומדים לבד? כי הם עייפים על שני גלגלים! רוצים תרגיל אמיתי?', offer: 'tricks' }],
  [/^(שמי|קוראים לי) [א-ת]{2,12}( [א-ת]{2,14})?$/, { text: `נעים מאוד! ${NEXT}` }],
  [/(יום|בוקר|ערב|מזג ה?אוויר|מזג ה?אויר) .{0,6}(יפה|מושלם|מהמם|נהדר|שמשי)|איזה שמש/, { text: `יום מושלם לרכיבה! ${NEXT}` }],
  [/גשם|גשום|סוער|קר (לי|בחוץ|היום)/, { text: `בוץ זה חלק מהכיף, רק בזהירות. ${NEXT}` }],
  [/(יום|שבוע|בוקר) .{0,4}(קשה|ארוך|מעצבן|מתיש|נורא|מבאס)/, { text: 'אוי, מקווה שהמשך היום יהיה קל יותר. סיבוב על האופניים עוזר לפעמים. רוצים לראות איזו פעילות פתוחה?', offer: 'register' }],
  [/^(ח+|לול|lol|haha|קורע|מצחיק)$/, { text: `צחקנו. ${NEXT}` }],
  [/^(אתה|את) (טיפש|מטומטם|גרוע|דפוק|לא מבין כלום|מעצבן)$/, { text: 'אוקיי, אני עוד לומד. נסו אותי בהרשמה, בתרגילים או בתוצאות, שם אני חזק.' }],
]

export function aboutBot(rest: string): SmallTalk | null {
  return ABOUT.find(([re]) => re.test(rest))?.[1] ?? null
}

export const isYes = (rest: string) => /^(כן|כן בטח|כן בבקשה|כן תודה|בטח|ברור|יאללה|קדימה|אשמח|נשמח|רוצה|רוצים|אני רוצה|אנחנו רוצים|בוא|בואו|אוקיי|אוקי|אוקי יאללה|ok|yes|למה לא)$/.test(rest)
export const isNo = (rest: string) => /^(לא|לא תודה|לא עכשיו|עזוב|עזבו|אחר כך|פעם אחרת|no)$/.test(rest)
export const NEXT_LINE = NEXT
