import type { Metadata } from 'next'

// Accessibility statement. Every claim here was checked on the site itself; do
// not add one (AA, "full keyboard access"...) that was not. Update the date and
// the two lists whenever something is fixed or found.

export const metadata: Metadata = {
  title: 'הצהרת נגישות — טבע בייק',
  description: 'מה נגיש באתר טבע בייק, מה עדיין לא, ואיך מבקשים עזרה.',
}

const h2: React.CSSProperties = { fontSize: 22, fontWeight: 800, margin: '32px 0 10px' }
const list: React.CSSProperties = { listStyle: 'disc', paddingRight: 22, margin: 0 }
const link: React.CSSProperties = { color: '#A81E6C', textDecoration: 'underline', fontWeight: 700 }

export default function AccessibilityPage() {
  return (
    <main dir="rtl" style={{ maxWidth: 760, margin: '0 auto', padding: '40px 20px 120px', fontSize: 17, lineHeight: 1.8 }}>
      <h1 style={{ fontSize: 34, fontWeight: 900, margin: '0 0 12px' }}>הצהרת נגישות</h1>
      <p>
        אנחנו רוצים שכל אדם יוכל להשתמש באתר, גם עם מוגבלות. אנחנו עובדים לפי התקן הישראלי 5568, שמבוסס על WCAG ברמה AA.
        האתר עוד לא עומד בכל דרישות התקן. כאן כתוב מה כבר נגיש, מה עדיין לא ואיך מקבלים עזרה.
      </p>

      <h2 style={h2}>צריכים עזרה? אנחנו נעשה את זה איתכם</h2>
      <p>
        אם משהו באתר לא עובד לכם, אפשר להירשם, לשלם או לבטל בעזרתנו בטלפון. רכז הנגישות הוא בני להט, מנהל טבע בייק.
      </p>
      <ul style={list}>
        <li>טלפון: <a href="tel:0525708084" style={link}>052-5708084</a></li>
        <li>מייל: <a href="mailto:bennyfire@gmail.com" style={link}>bennyfire@gmail.com</a></li>
      </ul>
      <p style={{ marginTop: 10 }}>כתבו לנו באיזה עמוד הייתם ומה לא עבד. נטפל בפנייה תוך 5 ימי עסקים.</p>

      <h2 style={h2}>מה נגיש באתר</h2>
      <ul style={list}>
        <li>לשדות בטפסים יש שם שקורא מסך מקריא.</li>
        <li>קישור &quot;דילוג לתוכן&quot; בתחילת כל עמוד, וסימון ברור של המקום שבו נמצאים כשעוברים עם המקלדת.</li>
        <li>צבעי הטקסט נבדקו ותוקנו כדי שיהיה קל לקרוא אותם.</li>
        <li>אפשר לעצור את סרטוני הרקע בדף הבית ובעמוד הטיולים. הם לא מתחילים לבד אצל מי שביקש במכשיר שלו פחות תנועה.</li>
        <li>לתמונות יש תיאור בטקסט.</li>
      </ul>

      <h2 style={h2}>מה עדיין לא נגיש</h2>
      <ul style={list}>
        <li>חלק מהפרטים מופיעים בתוך תמונות של פליירים ולוחות זמנים, והתיאור שלהן קצר. את הפרטים המלאים נשמח לתת בטלפון.</li>
        <li>הקבצים להורדה (PDF) לא הונגשו.</li>
        <li>לסרטונים אין תיאור קולי.</li>
        <li>עמודי התשלום הם של חברות אחרות (iCredit ו-Arbox), ואנחנו לא שולטים בנגישות שלהם.</li>
        <li>האתר נבדק בכלי אוטומטי ובמקלדת. הוא עוד לא נבדק עם אנשים שמשתמשים בקורא מסך, ולכן ייתכן שיש בעיות שלא מצאנו.</li>
      </ul>

      <h2 style={h2}>נגישות המקום עצמו</h2>
      <p>
        עוד לא פרסמנו כאן את פרטי הנגישות של המועדון ושל מקומות הפעילות, כמו חניה, שירותים ודרך הגישה. לפני שמגיעים, התקשרו
        אלינו ונספר מה יש בכל מקום ומה אפשר להתאים.
      </p>

      <p style={{ marginTop: 32, color: '#5C6961', fontSize: 15 }}>עודכן ב-23 בדצמבר 2026</p>
    </main>
  )
}
