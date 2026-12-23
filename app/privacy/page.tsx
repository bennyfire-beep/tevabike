// app/privacy/page.tsx — מדיניות פרטיות, ציבורי לגמרי (בלי התחברות).
//
// הטקסט מתאר מה שהמערכת עושה בפועל (נבדק בקוד ב-23.12.2026). כשמוסיפים ספק,
// שדה או מחיקה אוטומטית, מעדכנים גם כאן וגם ב-components/PrivacyNotice.
// העיצוב עוקב אחרי /shop: אותם צבעי מותג, אותה
// טיפוגרפיה (Heebo גלובלי מ-app/layout.tsx), רקע כהה.
//
// לא 'use client' בכוונה — התוכן סטטי לגמרי, אין state. Meta דורשת שה-URL
// הזה ייטען בלי חסימת login כדי לאשר את אפליקציית הווטסאפ.

import type { Metadata } from "next";
import Link from "next/link";

const C = {
  brandText: '#F06BB5', // pink text on dark: 4.5:1 and up
  brand: "#D4288A",
  dark: "#0C1814",
  green: "#152A1E",
  greenMid: "#1F3D2A",
  offWhite: "#F5F2EE",
};

export const metadata: Metadata = {
  title: "מדיניות פרטיות — טבע בייק",
  description: "איזה מידע טבע בייק אוספת, איך משתמשים בו, ואיך ליצור קשר בנושא.",
};

const SECTIONS: { title: string; body: React.ReactNode }[] = [
  {
    title: "1. איזה מידע אנחנו אוספים",
    body: (
      <ul className="list-disc pr-5 space-y-2">
        <li>פרטי קשר: שם, טלפון, מייל, יישוב, ובהזמנות גם כתובת.</li>
        <li>פרטי הרוכב: גיל או תאריך לידה, כיתה, קבוצה, רמת רכיבה, ובהשכרת אופניים גם גובה.</li>
        <li>פרטי ההורה, ובחלק מהפעילויות גם איש קשר נוסף לחירום.</li>
        <li>מידע על בריאות: מגבלות, אלרגיות, תרופות ורגישות לאוכל, והצהרות בריאות. זה מידע רגיש, ואנחנו מבקשים אותו רק כדי לשמור על הבטיחות בפעילות.</li>
        <li>מספר תעודת זהות: בקורס המדריכים, בחופשת מורזין ובהשכרת אופניים. בהשכרה אנחנו מבקשים גם צילום של התעודה.</li>
        <li>דרכון: בטיולים לחו&quot;ל אנחנו מבקשים צילום, ובחלק מהם גם מספר ותוקף.</li>
        <li>חתימות ואישורים: חתימה על הסכם ההשכרה, שם ההורה שאישר השתתפות, אישור או סירוב לצילום, והסכמה להודעות.</li>
        <li>הודעות שאתם שולחים לנו בוואטסאפ, במייל ובטפסים.</li>
        <li>פרטי הזמנות ותשלומים: מה הוזמן, כמה שולם ומספר החשבונית. פרטי כרטיס האשראי לא מגיעים אלינו.</li>
        <li>מאיפה הגעתם לאתר, אם נכנסתם מקישור של פרסומת, ומידע טכני שנחוץ לאבטחה.</li>
      </ul>
    ),
  },
  {
    title: "2. וואטסאפ ותשובות אוטומטיות",
    body: (
      <div className="space-y-3 leading-relaxed">
        <p>אנחנו מתכתבים עם לקוחות דרך WhatsApp Business של Meta. ההודעה, מספר הטלפון והשם שמופיע אצלכם נשמרים במערכת שלנו כדי שנוכל לענות ולטפל בפנייה.</p>
        <p><b>חלק מהתשובות בוואטסאפ נכתבות ונשלחות על ידי בינה מלאכותית, בלי שאדם קרא אותן קודם.</b> כדי להכין תשובה, ההודעות האחרונות בשיחה, וגם תמונות והקלטות ששלחתם, נשלחות לשירותים Groq ו-Gemini של Google. רוצים לדבר עם אדם? התקשרו אלינו. בבקשה אל תשלחו בוואטסאפ מידע רפואי או צילומי תעודות.</p>
        <p>הודעות שיווק נשלחות בוואטסאפ רק למי שסימן שהוא רוצה. אפשר לבקש להפסיק בכל רגע.</p>
      </div>
    ),
  },
  {
    title: "3. למה אנחנו משתמשים במידע",
    body: (
      <ul className="list-disc pr-5 space-y-2">
        <li>הרשמה וניהול של חוגים, מחנות, סדנאות, קורסים, טיולים והשכרת אופניים.</li>
        <li>שמירה על הבטיחות של המשתתפים.</li>
        <li>קשר איתכם על הפעילות, על שינויים ועל תשלומים.</li>
        <li>תשלומים וחשבוניות.</li>
        <li>טיפול בהזמנות מהחנות ובבקשות ביטול.</li>
        <li>מילוי חובות לפי החוק ודרישות של ביטוח.</li>
      </ul>
    ),
  },
  {
    title: "4. האם חייבים למסור את המידע",
    body: (
      <div className="space-y-3 leading-relaxed">
        <p>החוק לא מחייב אתכם למסור לנו מידע. בטפסים מסומן מה נחוץ לנו. בלי הפרטים האלה לא נוכל לרשום לפעילות או לטפל בפנייה. שאר הפרטים הם רשות.</p>
      </div>
    ),
  },
  {
    title: "5. מי מקבל את המידע ולמה",
    body: (
      <div className="space-y-3 leading-relaxed">
        <p>איננו מוכרים מידע אישי. אלה מי שמקבלים מידע, וכל אחד מקבל את מה שנחוץ לתפקיד שלו:</p>
        <ul className="list-disc pr-5 space-y-2">
          <li>המדריכים, הרכזים והצוות של טבע בייק, כדי להפעיל את הפעילות.</li>
          <li>Supabase ו-Vercel, ששומרים את המידע ומפעילים את האתר.</li>
          <li>Resend, שדרכה נשלחים המיילים. גם הפרטים מהטפסים מגיעים לצוות במייל.</li>
          <li>Meta, שמפעילה את וואטסאפ.</li>
          <li>iCredit ורווחית, לתשלום בכרטיס אשראי ולהפקת חשבוניות. הן מקבלות שם, מייל וטלפון.</li>
          <li>Arbox, שמפעילה את עמודי התשלום של חלק מהפעילויות ואת ניהול המנויים.</li>
          <li>
            Google (Gemini) ו-Groq, שירותי בינה מלאכותית. הם מקבלים הודעות וואטסאפ כדי להכין תשובות. בחלק
            מהטיולים לחו&quot;ל צילום הדרכון נשלח ל-Gemini, שקורא ממנו שם, מספר ותוקף. בטופס כתוב מתי זה קורה.
          </li>
          <li>פאן רייד, שמספקת את מוצרי החנות: שם, טלפון וכתובת למשלוח.</li>
          <li>ספקי לינה, הסעות וטיולים, כשזה נחוץ להזמנה.</li>
          <li>רשויות, אם החוק מחייב אותנו.</li>
        </ul>
        <p>
          ביום הקפצות מופיעה בעמוד ההרשמה רשימה שפתוחה לכולם: שם פרטי, האות הראשונה של שם המשפחה, קבוצה ואזור.
        </p>
        <p>בדף הבית מוצג סרטון מ-YouTube. כשהוא נטען, Google מקבלת מידע טכני על המכשיר שלכם.</p>
      </div>
    ),
  },
  {
    title: "6. העברת מידע מחוץ לישראל",
    body: (
      <div className="space-y-3 leading-relaxed">
        <p>רוב הספקים האלה פועלים מחוץ לישראל. מאגר המידע שלנו, כולל פרטי בריאות וצילומי דרכון, נשמר בשרתים של Supabase בדרום קוריאה.</p>
      </div>
    ),
  },
  {
    title: "7. כמה זמן המידע נשמר ואיך הוא מוגן",
    body: (
      <div className="space-y-3 leading-relaxed">
        <p>צילום תעודת זהות של מי ששכר אופניים נמחק אוטומטית 90 יום אחרי מועד ההשכרה, אם היא כבר נסגרה.</p>
        <p><b>לשאר המידע אין כרגע מחיקה אוטומטית, וזה כולל צילומי דרכון, פרטי בריאות והודעות וואטסאפ.</b> אפשר לבקש מאיתנו למחוק אותו בכל זמן. נמחק מה שהחוק לא מחייב אותנו לשמור, כמו מסמכי חשבונות.</p>
        <p>צילומי דרכון, תעודות והסכמים נשמרים בתיקיות סגורות, והגישה למערכת היא עם סיסמה ולפי תפקיד. המידע עובר מוצפן בין הדפדפן לאתר.</p>
      </div>
    ),
  },
  {
    title: "8. ילדים ונוער",
    body: (
      <p className="leading-relaxed">
        חלק גדול מהפעילות שלנו מיועד לילדים ולנוער. ההורה או האפוטרופוס רושם את הילד, והוא יכול לראות את המידע על הילד,
        לתקן אותו או לבקש למחוק אותו.
      </p>
    ),
  },
  {
    title: "9. הזכויות שלכם",
    body: (
      <p className="leading-relaxed">
        אתם יכולים לבקש לראות את המידע ששמור עליכם, לתקן אותו, לבקש למחוק אותו ולבקש שלא נשלח לכם הודעות. פנו אלינו בטלפון
        או במייל שכתובים כאן למטה.
      </p>
    ),
  },
  {
    title: "10. מי אחראי על המידע ואיך פונים אליו",
    body: (
      <div className="space-y-1">
        <p>טבע בייק – בני להט</p>
        <p>
          דוא&quot;ל:{" "}
          <a href="mailto:bennyfire@gmail.com" className="underline" style={{ color: C.brandText }}>
            bennyfire@gmail.com
          </a>
        </p>
        <p>
          טלפון:{" "}
          <a href="tel:0525708084" className="underline" style={{ color: C.brandText }}>
            052-570-8084
          </a>
        </p>
      </div>
    ),
  },
  {
    title: "11. שינויים במדיניות",
    body: (
      <p className="leading-relaxed">
        נעדכן מסמך זה מעת לעת. תאריך העדכון האחרון מופיע בראשו.
      </p>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <main dir="rtl" className="min-h-screen" style={{ background: C.dark, color: C.offWhite }}>
      {/* Hero — logo + כותרת, כמו ב/shop */}
      <section className="relative overflow-hidden px-6 pt-16 pb-10 text-center">
        <div
          className="absolute inset-0"
          style={{ background: `radial-gradient(ellipse at top, ${C.brand}26, transparent 60%)` }}
        />
        <div className="relative max-w-2xl mx-auto space-y-4">
          <Link href="/" className="inline-block">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="טבע בייק" style={{ height: 48, borderRadius: 6, margin: "0 auto 8px", display: "block" }} />
          </Link>
          <p className="font-bold tracking-widest text-sm" style={{ color: C.brandText }}>
            טבע בייק
          </p>
          <h1 className="text-4xl sm:text-5xl font-black leading-tight">מדיניות פרטיות</h1>
          <p className="text-sm" style={{ color: "#9FB3A8" }}>עודכן לאחרונה: 23 בדצמבר 2026</p>
          <p className="text-lg leading-relaxed" style={{ color: "#D8E2DC" }}>
            טבע בייק (&quot;אנחנו&quot;) מפעילה את האתר tevabike.com ואת שירותי ההדרכה, המחנות
            והטיולים הנלווים. מדיניות זו מסבירה איזה מידע אנחנו אוספים, כיצד אנו
            משתמשים בו וכיצד ניתן לפנות אלינו בנושא.
          </p>
        </div>
      </section>

      {/* Sections */}
      <section className="px-6 pb-20">
        <div className="max-w-2xl mx-auto space-y-6">
          {SECTIONS.map((s) => (
            <div
              key={s.title}
              className="rounded-2xl p-6 border"
              style={{ background: C.green, borderColor: C.greenMid }}
            >
              <h2 className="text-xl font-black mb-3">{s.title}</h2>
              <div style={{ color: "#D8E2DC" }}>{s.body}</div>
            </div>
          ))}

          <div className="text-center pt-4">
            <Link href="/" className="text-sm underline" style={{ color: "#9FB3A8" }}>
              חזרה לעמוד הבית
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
