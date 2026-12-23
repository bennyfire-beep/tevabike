import {
  CANCEL_EMAIL, CANCEL_PATH, CANCEL_PHONE, EXTRA_NOTE, EXTRA_TITLE, LEGAL_BASIS, cancellationTerms, type ActivityKind,
} from '@/lib/cancellation'

// Cancellation terms box. Text and links inherit the page's colour, so it
// fits both the dark and the light pages; the caller styles the frame.
export default function CancellationTerms({ kind, until, extra = [], note, className, style }: {
  kind: ActivityKind; until: string; extra?: string[]; note?: string
  className?: string; style?: React.CSSProperties
}) {
  const link: React.CSSProperties = { color: 'inherit', textDecoration: 'underline', fontWeight: 700 }
  return (
    <section aria-label="תנאי ביטול" className={className} style={{ fontSize: 14, lineHeight: 1.8, textAlign: 'right', ...style }}>
      <h2 style={{ fontSize: 16, fontWeight: 800, margin: '0 0 8px' }}>תנאי ביטול</h2>
      {cancellationTerms(kind, until).map((t) => <p key={t} style={{ margin: '0 0 8px' }}>{t}</p>)}
      {extra.length > 0 && (
        <>
          <p style={{ margin: '0 0 4px', fontWeight: 700 }}>{EXTRA_TITLE}</p>
          <ul style={{ margin: '0 0 8px', paddingRight: 20, listStyle: 'disc' }}>
            {extra.map((t) => <li key={t}>{t}</li>)}
          </ul>
          <p style={{ margin: '0 0 8px' }}>{EXTRA_NOTE}</p>
        </>
      )}
      <p style={{ margin: '0 0 8px' }}>
        לביטול: <a href={CANCEL_PATH} style={link}>טופס ביטול עסקה</a>, טלפון{' '}
        <a href="tel:0525708084" style={{ ...link, whiteSpace: 'nowrap' }}>{CANCEL_PHONE}</a> או מייל{' '}
        <a href={`mailto:${CANCEL_EMAIL}`} style={link}>{CANCEL_EMAIL}</a>.
      </p>
      <p style={{ margin: note ? '0 0 8px' : 0 }}>{LEGAL_BASIS}</p>
      {note && <p style={{ margin: 0 }}>{note}</p>}
    </section>
  )
}
