// The words of Teva Bike and of riding, and how speech recognition misspells
// them. Words that were heard badly are completed here, before anything reads
// them, with no AI. Only names that the site shows everyone: no riders, no
// parents. Pure code.

/** A letter that joins a word, kept as it is: "במישגב" is "במשגב". */
const J = '(?<![א-ת])([ולבהמשכ]{0,2})'
const END = '(?![א-ת])'
/** What it was written as, and what it is. Nothing here is an ordinary Hebrew word by itself. */
const HEARD: [string, string][] = [
  // the club
  ['ט[יב]?בע ?ב(?:י|יי|אי)ק|תבע ב[אי]?י+ק|טבעבייק|טבע באייק', 'טבע בייק'],
  ['מי+ש?ש?גב|מי?סגב|מיש גב|משגאב|משגב', 'משגב'], ['בי?רי+ה ?יער|בירי+ה|ביר[יע]יה', 'ביריה'],
  ['מ[טת]ה אשר|מטע אשר|מטה השר|מת אשר|מטאשר', 'מטה אשר'],
  ['מור[זסצ](?:ן|ים|יין|ין|ם)|מו?רזין|מור זין', 'מורזין'],
  ['[העא]מ?בורג[יא]?ר', 'המבורגר'], ['[העא]מבורג[יא]?רים', 'המבורגרים'],
  ['[אע]ו[פב](?:ן|ל|ם|ין) ?ס[אייש]*[שק]+[יא]*ן|או פן סשן', 'אופן סשן'],
  ['סלי+[פב] ?[אע]?[ןנ]?ד? ?ר[אי]*[דט]', 'סליפ אנד רייד'],
  ['גר[בפו]+יט?ט[יה]|גרביט|גראביטי|גרבי?תי', 'גרביטי'], ['מיני גר[א-ת]{3,7}', 'מיני גרביטי'],
  // asking and signing up
  ['ל[הא]?י?רש[םן]|להירשים|לירשם', 'להירשם'], ['[הא]רשמ[עא]|ההשרמה', 'הרשמה'],
  // tricks and jumps
  ['ב[אי]?נ[יה]* ?[הא]?ו[פףב]|בניהופ|באניהוף', 'באני הופ'], ['מנו ?אלה?|מאנואל|מנועל', 'מנואל'], ['ו+י+לי+|ווי ?לי', 'ווילי'],
  ['ד[אי]?י?רט|דארט', 'דרט'], ['ט[אי]?יי?בו?ל|טאבל', 'טייבל'], ['דרו[ףב]', 'דרופ'], ['(?:וו+י?|וי)[פף]', 'וויפ'], ['גא[ףב]|גאפ', 'גאפ'],
  ['ט[אי]?יי?ל ?ו+י?[פףב]', 'טיילוויפ'], ['ב[אע]?ר ?ספי[ןם]|בארס ?פין|ברספין', 'בארספין'], ['ב[אע]?ק ?[פב]לי[פףב]', 'בקפליפ'], ['איקס ?א[פףב]', 'איקס אפ'],
  ['פ[אע]?[מן][פב]? ?ט?ר[אע]?ק|באמפ ?טרק', 'פאמפטרק'], ['ט[רע]+[אע]?ק ?ס[טת][אע]?נד', 'טרקסטנד'], ['פ[אי]?יי?קי', 'פייקי'], ['גר[אי]*ינד|גריינד', 'גריינד'],
  ['נו ?ה[אע]?נדר', 'נו הנדר'], ['ט[אע]?ר?נ?דאון', 'טרנדאון'], ['ד?קוו?ורטר|קוורתר', 'קוורטר'], ['ס[טת]רי+[טת]', 'סטריט'], ['סלופ ?ס[טת][אי]*ל', 'סלופסטייל'],
  ['ד[אע]?ון ?[הא]י+ל|דאוניל', 'דאונהיל'], ['[אע]נדו+[או]?רו', 'אנדורו'], ['פר[אי]?י ?ר[אי]+[דט]', 'פרירייד'], ['ב[אי]+ק ?פ[אע]?רק', 'בייקפארק'],
  ['ה[אע]רד ?ט[אי]+ל', 'הארדטייל'], ['פול ?פ[אי]+ס', 'פול פייס'],
]
const REPAIR = HEARD.map(([a, b]) => [new RegExp(`${J}(?:${a})${END}`, 'g'), b] as const)
// A word that only the words around it explain.
const AROUND: [RegExp, string][] = [
  [/(?<![א-ת])(ל|ה|ב)?(?:הוג|כוג|חוק|חוד)(?=\s+(?:ב?משגב|ב?ביריה|ל?ילדים|לילדים|שבועי|רכיבה|אופניים|למבוגרים|לנוער|בשבוע|פעם|של))/g, '$1חוג'],
  [/כמה\s+(?:הולה|אולה|עולא|עולח|הולך|עולם)(?![א-ת])/g, 'כמה עולה'],
  [/מה\s+ה?ענ(?:נ|ינ|י)י?ים(?![א-ת])/g, 'מה העניינים'],
  [/(תרגיל|לעשות|ללמוד|עושים|לומדים)\s+מנהל(?![א-ת])/g, '$1 מנואל'],
  [/(תרגיל|לעשות|ללמוד|עושים|לומדים)\s+דרוב(?![א-ת])/g, '$1 דרופ'],
  [/(?<![א-ת])(ב|ל)מתאשר(?![א-ת])/g, '$1מטה אשר'],
  [/(?<![א-ת])ב?משגה(?=\s*(?:$|[.,?!]))/g, 'במשגב'],
  [/(חוג|סניף|קבוצה)\s+ב?(?:בירה|בריאה|ביריע)(?![א-ת])/g, '$1 ביריה'],
]

/** "Which activities are there?", also half heard: always answered with the list. */
const ACTIVITY = '(?:פ[עא]?[יו]?ל[יוא]*ת|פעולות|פעליות|חוגים|אירועים|טיולים|מחנות|סדנאות)'
const WHICH = new RegExp(`(?:^|\\s)(?:איזה|איזו|אילו|איזשהן|מה|מהן|יש|ספרו?|תגידו?|תספרו?|רשימת|אפשר לשמוע|בא לי לדעת|רוצה לדעת|רוצה לשמוע)\\s(?:\\S+\\s){0,4}?[הבל]?${ACTIVITY}${END}`)
const OFFERED = /(?:^|\s)מה (?:(?:עוד )?יש|(?:אתם |טבע \S+ )(?:מציעים|מציע|עושים|עושה)|אפשר לעשות|מציעים|קורה|פתוח)(?:\s(?:לכם|אצלכם|עכשיו|היום|החודש|בקרוב|להציע|לעשות|פתוח))*\s?(?:ב?טבע (?:בייק|בית|ביט|בק)|במועדון|אצלכם|לכם להציע)?\s*[?.!]*$/
export const asksActivities = (raw: string) => {
  const q = complete(raw).replace(/[.,!]/g, ' ').replace(/\s+/g, ' ').trim()
  // A question about one of them (when, how much, for whom) is not a question about the list.
  if (/כמה|עולה|מחיר|מתי|שעה|ביטול|לבטל|ב?איזה (?:יום|תאריך)|מתאימה|מתאים|מורזין|המבורגר|משגב|ביריה|מטה אשר|תרגיל/.test(q)) return false
  if (new RegExp(`^(?:ה)?${ACTIVITY}$`).test(q)) return true
  return WHICH.test(q) || (OFFERED.test(q) && /טבע|מועדון|אצלכם|לכם|אתם|מציע|פתוח/.test(q))
}

/** What was said, with the club's and the riders' words completed. Other words stay as they were heard. */
export function complete(raw: string): string {
  let t = raw
  for (const [r, b] of REPAIR) t = t.replace(r, (_, p: string) => (p ?? '') + b)
  for (const [r, b] of AROUND) t = t.replace(r, b)
  return t
}

const LETTERS: Record<string, string> = { ט: 'ת', ק: 'כ', ח: 'כ', ך: 'כ', ש: 'ס', צ: 'ס', ץ: 'ס', ם: 'מ', ן: 'נ', ף: 'פ', ע: 'א', ה: 'א', ב: 'ו' }
/** The way a word sounds: letters that are heard alike are one letter, and doubled ones are single. */
export const sound = (s: string) => [...s.replace(/["'׳״\u0591-\u05C7]/g, '')].map((c) => LETTERS[c] ?? c).join('').replace(/(.)\1+/g, '$1').replace(/(?<=.)[אוי](?=.)/g, '')
export function apart(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    row = next
  }
  return row[b.length]
}
const words = (s: string) => s.toLowerCase().replace(/\/(ה|ת|י)(?![א-ת])/g, '').split(/[^\p{L}\p{N}'׳״"]+/u).filter((w) => w.length > 1)

/**
 * None of the choices was heard clearly. Which one sounds closest? It is only
 * asked about ("התכוונתם ל...?"), never taken. null when nothing is close, or two are.
 */
export function closest(labels: string[], raw: string): number | null {
  const said = words(raw).flatMap((w) => [w, ...(w.length > 3 && /^[ולבהמש]/.test(w) ? [w.slice(1)] : [])]).map(sound).filter((w) => w.length > 1)
  if (!said.length || words(raw).length > 6) return null
  const score = labels.map((l, i) => Math.max(0, ...words(l)
    // A word that other choices have too tells nothing.
    .filter((w) => !labels.some((m, j) => j !== i && words(m).includes(w))).map(sound).filter((w) => w.length > 1)
    .flatMap((w) => said.map((s) => 1 - apart(s, w) / Math.max(s.length, w.length)))))
  const top = Math.max(...score), at = score.indexOf(top)
  const next = Math.max(0, ...score.filter((_, i) => i !== at))
  return top >= 0.5 && top - next >= 0.16 ? at : null
}

/** For a speech service that can be told which words to expect. */
export const KEYTERMS = ['טבע בייק', 'משגב', 'ביריה', 'מטה אשר', 'פרוד', 'אמירים', 'צורית', 'גילון', 'מורזין', 'מיני גרביטי', 'גרביטי', 'חוג שבועי', 'אופן סשן', 'המבורגר', 'סליפ אנד רייד', 'הקפצות',
  'באני הופ', 'מנואל', 'ווילי', 'טרקסטנד', 'דרט', 'סטריט', 'פאמפטרק', 'טייבל', 'דרופ', 'גאפ', 'דאבל', 'וויפ', 'טיילוויפ', 'בארספין', 'בקפליפ', 'איקס אפ', 'פייקי', 'גריינד', 'קוורטר', 'קיקר', 'ליפ', 'נחיתה',
  'דאונהיל', 'אנדורו', 'סלופסטייל', 'בייקפארק', 'הארדטייל', 'פול פייס', 'שיכוך', 'טיובלס', 'להירשם', 'פעם בשבוע', 'פעמיים בשבוע']
