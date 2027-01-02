// app/ai/page.tsx — how a customer connects Teva Bike to their own AI assistant
// (the open connection, app/api/mcp). Reached from the popup on the home page and
// the shop (components/AiPopup.tsx), the shop and the home page footer.
// The menus of these apps change: check the steps now and then.
import type { Metadata } from 'next'
import { HELP_CONTACT } from '@/lib/register-bot'
import { MCP_URL } from '@/lib/site-public'
import CopyAddress from './CopyAddress'

const title = 'טבע בייק בעוזר ה-AI שלכם'
const description = 'מחברים את טבע בייק ל-Claude, ל-ChatGPT או ל-Grok, ונרשמים לחוג או קונים בחנות בשיחה.'

export const metadata: Metadata = {
  title: `${title} | טבע בייק`,
  description,
  alternates: { canonical: '/ai' },
  openGraph: { title, description },
}

const EXAMPLES = [
  'אילו חוגים יש לילד בן 9 באזור משגב?',
  'תרשום את הבת שלי לחוג פעם בשבוע',
  'תזמין לי חולצה קצרה במידה M, באיסוף עצמי',
]

const APPS: { name: string; steps: string[]; note: string }[] = [
  {
    name: 'Claude',
    steps: ['נכנסים ל-claude.ai במחשב.', 'פותחים Customize ואז Connectors.', 'לוחצים Add ואז Add custom connector.', 'מדביקים את הכתובת ולוחצים Add.'],
    note: 'עובד גם בחשבון החינמי, עם חיבור אחד כזה. אחרי שמחברים במחשב, זה עובד גם בטלפון.',
  },
  {
    name: 'ChatGPT',
    steps: ['נכנסים ל-chatgpt.com במחשב ופותחים Plugins.', 'לוחצים על הפלוס כדי להוסיף חיבור.', 'מדביקים את הכתובת ב-Server URL, ובוחרים No authentication.', 'מאשרים. בשיחה מקלידים @ ובוחרים את טבע בייק.'],
    note: 'תלוי בסוג החשבון. אם האפשרות לא מופיעה אצלכם, היא עוד לא פתוחה בחשבון שלכם.',
  },
  {
    name: 'Grok',
    steps: ['נכנסים ל-grok.com/connectors.', 'לוחצים New Connector ואז Custom.', 'מדביקים את הכתובת ושומרים.'],
    note: 'תלוי בסוג החשבון. אם Custom לא מופיע, האפשרות לא פתוחה בחשבון שלכם.',
  },
]

export default function AiPage() {
  return (
    <main className="bg-[#F5F2EE] text-[#111C16]">
      <header className="bg-[#152A1E] px-6 pb-10 pt-12 text-white">
        <div className="mx-auto max-w-4xl">
          <h1 className="text-4xl font-black leading-tight sm:text-5xl">{title}</h1>
          <p className="mt-3 max-w-2xl text-lg leading-relaxed">מחברים פעם אחת, ואז נרשמים לחוג או קונים בחנות פשוט בשיחה. העוזר ממלא את הפרטים, ואתם מאשרים ומשלמים.</p>
        </div>
      </header>

      <div className="mx-auto max-w-4xl space-y-10 px-6 pb-28 pt-8">
        <section>
          <h2 className="mb-3 text-2xl font-black">הכתובת להעתקה</h2>
          <CopyAddress url={MCP_URL} />
        </section>

        <section>
          <h2 className="mb-4 text-2xl font-black">איך מחברים</h2>
          <div className="grid items-start gap-5 md:grid-cols-3">
            {APPS.map((a) => (
              <div key={a.name} className="rounded-xl bg-white p-5">
                <h3 dir="ltr" className="text-right text-xl font-black">{a.name}</h3>
                <ol className="mt-2 list-decimal space-y-2 pr-5 leading-relaxed">{a.steps.map((s) => <li key={s}>{s}</li>)}</ol>
                <p className="mt-3 text-sm leading-relaxed text-[#40504A]">{a.note}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 leading-relaxed">ב-Gemini החיבור הזה עוד לא פתוח בישראל.</p>
        </section>

        <section>
          <h2 className="mb-3 text-2xl font-black">מה אפשר לבקש</h2>
          <ul className="space-y-2 text-lg">{EXAMPLES.map((e) => <li key={e}>&quot;{e}&quot;</li>)}</ul>
        </section>

        <section>
          <h2 className="mb-3 text-2xl font-black">תשלום ופרטיות</h2>
          <ul className="list-disc space-y-2 pr-5 leading-relaxed">
            <li>משלמים לבד, באשראי, בעמוד מאובטח שהעוזר שולח אליו קישור. לא כותבים פרטי אשראי בשיחה.</li>
            <li>הפרטים שתכתבו בשיחה עוברים דרך חברת ה-AI שבחרתם, לפי תנאי הפרטיות שלה.</li>
            <li>העוזר יכול לטעות. בדקו את הפרטים והמחיר לפני שמאשרים.</li>
          </ul>
        </section>

        <p className="leading-relaxed">
          לא רוצים לחבר? <a href="/register" className="font-bold underline underline-offset-4">נרשמים כאן</a> או <a href="/shop" className="font-bold underline underline-offset-4">קונים בחנות</a>. לעזרה: {HELP_CONTACT}
        </p>
      </div>
    </main>
  )
}
