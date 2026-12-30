// The one mail Benny gets when 80% of the money loaded for the bot is used:
// how much is left, the pace, and when it would run out.

export type Pace = { spent: number; answers: number; days: number; week_usd: number; week_answers: number }

const usd = (n: number) => `$${n.toFixed(2)}`

export function alertText(p: Pace, budget: number, now = new Date()) {
  // The pace of the last week, or of the days there have been if fewer.
  const span = Math.max(1, Math.min(7, p.days))
  const aDay = p.week_answers / span, usdADay = p.week_usd / span
  const left = Math.max(0, budget - p.spent)
  const daysLeft = usdADay > 0 ? left / usdADay : null
  const end = daysLeft === null ? null
    : new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(now.getTime() + daysLeft * 86_400_000))
  const perDay = aDay >= 1 ? `בערך ${Math.round(aDay)} תשובות ביום` : 'פחות מתשובה אחת ביום'
  return {
    subject: `הבוט ניצל ${Math.min(100, Math.floor((p.spent / budget) * 100))}% מהיתרה שהטענת`,
    lines: [
      `נוצלו ${usd(p.spent)} מתוך ${usd(budget)}, ונשארו ${usd(left)}.`,
      `זה הספיק ל-${p.answers} תשובות ב-${Math.max(1, Math.round(p.days))} ימים.`,
      `הקצב בשבוע האחרון: ${perDay}, ${usd(usdADay)} ליום.`,
      end ? `בקצב הזה היתרה תיגמר בערך ב-${end}.` : '',
      'כשהיא תיגמר, הבוט ימשיך לענות ולרשום כמו בלי המוח החכם. שום דבר לא נטען לבד.',
      'רוצה להמשיך? מטעינים עוד, ומעדכנים בהגדרות האתר את הסכום הכולל שהוטען.',
    ].filter(Boolean),
  }
}
