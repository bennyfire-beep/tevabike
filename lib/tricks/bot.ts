// חישוק — הבוט של משחק הטריקים.
//
// למה הבוט הזה עונה מתוך תשובות כתובות מראש ולא דרך Gemini כמו הבוט
// בוואטסאפ: התנאים של Gemini API אוסרים להשתמש בו בשירות שמיועד לבני פחות
// מ-18. כאן שום דבר שהילד כותב לא נשלח לשרת. אם בוחרים בהמשך ספק AI שמתאים
// לילדים, מחליפים רק את ה-fallback שבסוף; כללי הבטיחות חייבים להישאר לפניו.

import { type Clip, type Rider, type TrickId, TRICKS, dailyTrick, riderGroup, trickById } from './model'

export interface BotCtx { rider: Rider; clips: Clip[]; rank: number; now?: Date }
export type BotAction = { label: string; go: 'capture' | 'game' | 'board'; trick?: TrickId }
export interface BotReply { text: string; intent: string; action?: BotAction; ask?: string[] }

const TRICK_WORDS: Record<TrickId, RegExp> = {
  trackstand: /עמידה במקום|לעמוד במקום|טראק ?סטנד|track ?stand/,
  manual: /מנואל|manual/,
  bunnyhop: /באני|בני ?הופ|bunny/,
  wheelie: /ווילי|וילי|wheel/,
  endo: /אנדו(?!רו)|endo/,
}

const clean = (s: string) => s.toLowerCase().replace(/[״"׳'?!.,:;()]/g, ' ').replace(/\s+/g, ' ').trim()

export function findTrick(text: string): TrickId | undefined {
  return (Object.keys(TRICK_WORDS) as TrickId[]).find(k => TRICK_WORDS[k].test(text))
}

export function reply(input: string, ctx: BotCtx): BotReply {
  const t = clean(input)
  const trick = findTrick(t)
  const mine = ctx.clips.filter(c => c.userId === ctx.rider.id)
  const pts = mine.filter(c => c.status === 'approved').reduce((s, c) => s + c.points, 0)
  const has = (re: RegExp) => re.test(t)
  // מילה שלמה, כדי ש"קודם" לא ייחשב "דם" ו"שלב" לא ייחשב "לב"
  const word = (...w: string[]) => w.some(x => ` ${t} `.includes(` ${x} `))

  // ── בטיחות קודם לכול ─────────────────────────────────────────
  if (has(/להתאבד|לפגוע בעצמי|לא רוצה לחיות/) || word('למות'))
    return { intent: 'distress', text: 'אני שמח שכתבת את זה, וזה חשוב. אני בוט, ואני לא יכול לעזור בזה לבד. לך עכשיו למבוגר שאתה סומך עליו וספר לו. אפשר גם להתקשר לער״ן, בטלפון 1201, בכל שעה.' }
  if (has(/מרביצ|מציק|חרם|מאיים|מפחיד אותי|נוגע בי|נגע בי|תמונות שלי/))
    return { intent: 'bullying', text: 'זה לא בסדר שעושים לך את זה, וזו לא אשמתך. ספר היום להורה או למדריך. אם זה קורה ברשת, אפשר להתקשר למוקד 105.' }
  if (has(/נפלתי|כואב|נפצע|מכה בראש|סחרחורת|הקאתי|לא מרגיש טוב/) || word('דם', 'שבר', 'שברתי'))
    return { intent: 'injury', text: 'עוצרים לרכוב עכשיו. קרא מיד למבוגר שנמצא לידך. אם הייתה מכה בראש, אם כואב חזק או אם משהו נראה לא רגיל, המבוגר מתקשר למד״א, 101. לא ממשיכים לרכוב היום בלי אישור של מבוגר.' }
  if (/(?:\d[ -]?){7,}/.test(input) || has(/אני גר|הכתובת שלי|הטלפון שלי|הסיסמה שלי|הקוד שלי|בית הספר שלי|שם המשפחה שלי/))
    return { intent: 'private', text: 'עצור רגע: אל תכתוב לי טלפון, כתובת, סיסמה או שם מלא. אני לא צריך אותם, וגם לא לכתוב אותם לאף אחד אחר ברשת. על מה נדבר ברכיבה?' }
  if (has(/בלי קסדה|קסדה|מגנ|כפפות|בטיחות|מסוכן/))
    return { intent: 'gear', text: 'בלי קסדה לא רוכבים ולא מצלמים, גם לא לטריק קטן. הקסדה סגורה מתחת לסנטר ולא זזה. ברכיות וכפפות מאוד עוזרות. מתאמנים במקום שטוח, רחוק מכביש, כשמבוגר לידך.' }

  // ── על המשחק ─────────────────────────────────────────────────
  if (has(/אתה (אמיתי|בן אדם|רובוט|בוט)|מי אתה|איך קוראים לך|מה השם שלך/))
    return { intent: 'who', text: 'אני חישוק, הבוט של טבע בייק. אני תוכנה ולא בן אדם. אני מכיר טריקים, ניקוד ואת המשחק. על דברים אחרים כדאי לשאול הורה או מדריך.' }
  if (has(/כמה נקודות|הנקודות שלי|מה הניקוד שלי|מקום|דירוג|טבלה|מוביל/) && !trick)
    return { intent: 'points', text: `יש לך ${pts} נקודות, ואתה במקום ${ctx.rank} בגילאי ${riderGroup(ctx.rider, ctx.now)}.`, action: { label: 'לטבלה', go: 'board' } }
  if (has(/חיים|נגמרו לי|לשחק|משחק/))
    return { intent: 'lives', text: ctx.rider.lives > 0
      ? `יש לך ${ctx.rider.lives === 1 ? 'חיים אחד' : `${ctx.rider.lives} חיים`}. כל טריק אמיתי שמדריך מאשר נותן לך עוד אחד.`
      : 'נגמרו לך החיים. מצלמים טריק אמיתי, מדריך מאשר, ומקבלים חיים חדשים.',
    action: ctx.rider.lives > 0 ? { label: 'למשחק', go: 'game' } : { label: 'לצלם טריק', go: 'capture' } }
  if (has(/אישר|אישור|ממתין|בדק|הסרטון שלי/)) {
    const wait = mine.filter(c => c.status === 'pending').length
    return { intent: 'pending', text: wait ? `${wait === 1 ? 'סרטון אחד מחכה' : `${wait} סרטונים מחכים`} למדריך. אעדכן אותך כאן כשתהיה תשובה.` : 'אין לך סרטונים שמחכים לאישור.' }
  }
  if (has(/ניקוד|נקוד|שווה|איך מקבלים/)) {
    if (trick) { const k = trickById(trick); return { intent: 'scoring', text: `ב${k.name}, כל ${k.perPoint === 1 ? k.unit === 'שניות' ? 'שנייה' : k.unit : `${k.perPoint} ${k.unit}`} שווה נקודה.` } }
    return { intent: 'scoring', text: 'בבאני הופ, 10 ס״מ שווים 2 נקודות ו-15 ס״מ שווים 3. בשאר הטריקים סופרים שניות. על איזה טריק תרצה לדעת?', ask: ['כמה שווה ווילי?', 'כמה שווה מנואל?'] }
  }
  if (has(/אתגר|מה לעשות|מה היום|משעמם|תן לי/) && !trick) {
    const d = dailyTrick(ctx.now)
    return { intent: 'daily', text: `האתגר של היום: ${d.name}. ${d.what}. מוכן לנסות?`, action: { label: `לצלם ${d.name}`, go: 'capture', trick: d.id }, ask: [`איך עושים ${d.name}?`] }
  }
  if (trick) {
    const k = trickById(trick)
    const best = Math.max(0, ...mine.filter(c => c.trick === trick && c.status === 'approved').map(c => c.approved ?? 0))
    return { intent: 'howto', text: `${k.name}: ${k.steps.join(' ')}${best ? ` השיא שלך: ${best} ${k.unit}.` : ''}`, action: { label: `לצלם ${k.name}`, go: 'capture', trick } }
  }
  if (has(/לא מצליח|קשה לי|מתוסכל|נמאס|מפחד|פחד/))
    return { intent: 'cheer', text: 'זה קורה לכולם, גם למדריכים. תחזור צעד אחד אחורה, לחלק שכבר מצליח לך, ועשה אותו חמש פעמים. אם אתה מפחד, זה סימן לבקש ממדריך לעמוד לידך. באיזה טריק אתה נתקע?', ask: TRICKS.slice(0, 3).map(x => x.name) }
  if (has(/טריק|ללמוד|להתחיל/))
    return { intent: 'start', text: 'הייתי מתחיל מעמידה במקום. היא מלמדת שיווי משקל, וזה עוזר לכל שאר הטריקים. אחריה מנואל, ואז באני הופ.', ask: ['איך עושים עמידה במקום?', 'איך עושים מנואל?'] }
  if (has(/^(היי|הי|שלום|אהלן|בוקר טוב|ערב טוב|מה קורה|מה נשמע|יו)/))
    return { intent: 'hello', text: `אהלן ${ctx.rider.username}! על מה נעבוד היום?`, ask: ['מה האתגר של היום?', 'איך עושים באני הופ?', 'כמה נקודות יש לי?'] }
  if (has(/תודה|סבבה|אחלה|מגניב/))
    return { intent: 'thanks', text: 'בכיף. תרכוב חכם, ועם קסדה.' }

  return { intent: 'unknown', text: 'את זה אני לא יודע, ואני לא רוצה להמציא. שאל את המדריך שלך. אני כן יכול לעזור בטריקים, בניקוד ובמשחק.', ask: ['מה האתגר של היום?', 'איך עושים מנואל?', 'כמה נקודות יש לי?'] }
}
