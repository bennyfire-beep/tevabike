// WhatsApp group invite shown after a verified payment (thank-you pages).
// Render it ONLY for a registration that is paid and has an invoice — see
// registrationStateByToken in lib/paid-events.ts. Same text as the email.

export default function WhatsappGroupInvite({ title, url }: { title: string; url: string }) {
  return (
    <div className="rounded-2xl border-2 p-5 text-center" style={{ borderColor: '#25D366', background: '#25D36614' }}>
      <p className="mb-4 text-lg font-bold leading-relaxed">
        אנא הצטרפו לקבוצת הוואטסאפ של {title}, כדי לקבל את העדכונים האחרונים לפני הנסיעה עם כל הפרטים המדויקים.
      </p>
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-block rounded-xl px-6 py-3 text-lg font-bold"
        style={{ background: '#1FA855', color: '#fff' }}
      >
        להצטרפות לקבוצת הוואטסאפ
      </a>
    </div>
  )
}
