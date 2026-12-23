// The notice a form must show when it asks for personal details (חוק הגנת
// הפרטיות, סעיף 11): is it a must, what happens without it, why, who collects,
// who receives and why, and the right to see and correct.
//
// Every sentence describes what the code does today. When a form starts
// sending its data somewhere new, add it here and in app/privacy.

const PAYMENT = {
  icredit: 'חברת הסליקה iCredit של רווחית מקבלת שם, מייל וטלפון, לתשלום ולחשבונית.',
  arbox: 'התשלום נעשה בעמוד של Arbox. מה שתמלאו שם נמסר להם.',
}

export default function PrivacyNotice({ purpose, missing, required, health, payment, also = [], className, style }: {
  /** Completes "הפרטים משמשים ..." */
  purpose: string
  /** Completes "בלעדיהם לא נוכל ..." */
  missing: string
  /** Which fields are a must. Default: the ones marked with a star. */
  required?: string
  /** The form asks about health, allergies or medication. */
  health?: boolean
  payment?: keyof typeof PAYMENT
  /** Form-specific facts: public lists, identity papers, suppliers. */
  also?: string[]
  className?: string
  style?: React.CSSProperties
}) {
  const link: React.CSSProperties = { color: 'inherit', textDecoration: 'underline', fontWeight: 700 }
  const p: React.CSSProperties = { margin: '0 0 6px' }
  return (
    <div
      role="note"
      className={className}
      style={{ fontSize: 13, lineHeight: 1.7, textAlign: 'right', border: '1px solid currentColor', borderRadius: 12, padding: '12px 14px', ...style }}
    >
      <p style={p}><b>מה קורה עם הפרטים שלכם</b></p>
      <p style={p}>
        החוק לא מחייב אתכם למסור את הפרטים. {required ?? 'השדות שמסומנים בכוכבית נחוצים לנו'}, ובלעדיהם לא נוכל {missing}.
        {required ? '' : ' שאר השדות הם רשות.'}
      </p>
      <p style={p}>
        הפרטים משמשים {purpose}. אוספת אותם טבע בייק (בני להט, <a href="tel:0525708084" style={{ ...link, whiteSpace: 'nowrap' }}>052-5708084</a>,{' '}
        <a href="mailto:bennyfire@gmail.com" style={link}>bennyfire@gmail.com</a>).
      </p>
      <p style={p}>
        רואים אותם אנשי הצוות שמטפלים בפנייה. הם נשמרים ונשלחים במייל דרך ספקים שלנו (<bdi>Supabase, Vercel, Resend</bdi>), גם מחוץ לישראל.
        {payment ? ` ${PAYMENT[payment]}` : ''}
      </p>
      {health && (
        <p style={p}>
          פרטי בריאות, אלרגיות ותרופות הם מידע רגיש. אנחנו מבקשים אותם רק כדי לשמור על הבטיחות בפעילות, והם נמסרים לצוות שלה.
        </p>
      )}
      {also.map((t) => <p key={t} style={p}>{t}</p>)}
      <p style={{ margin: 0 }}>
        אפשר לבקש מאיתנו לראות את המידע ולתקן אותו. <a href="/privacy" target="_blank" rel="noopener noreferrer" style={link}>מדיניות הפרטיות המלאה</a>
      </p>
    </div>
  )
}
