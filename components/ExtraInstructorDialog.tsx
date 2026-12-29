'use client'
import { useEffect, useRef, useState } from 'react'
import { RIDERS_PER_INSTRUCTOR } from '@/lib/lesson-pay'

export type InstructorAnswer = { extraIds: string[]; combined: boolean }

/**
 * Asked when a lesson has more riders than its instructors normally take, or
 * nobody credited (lib/lesson-pay.ts, needsMoreInstructors). Whoever is missing
 * from the lesson is also missing from the payroll.
 */
export default function ExtraInstructorDialog({ present, lesson, credited, options, busy, error, onAnswer, onClose }: {
  present: number
  lesson: string
  credited: string[]
  options: { id: string; name: string }[]
  busy: boolean
  error?: string
  onAnswer: (a: InstructorAnswer) => void
  onClose: () => void
}) {
  const [picked, setPicked] = useState<string[]>([])
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { box.current?.focus() }, [])

  const btn: React.CSSProperties = {
    width: '100%', minHeight: 50, borderRadius: 14, fontFamily: 'inherit', fontWeight: 800, fontSize: 16,
    cursor: busy ? 'default' : 'pointer', marginTop: 10, padding: '10px 14px',
  }
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 10000, background: 'rgba(0,0,0,.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 14 }}>
      <div
        ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="extra-instructor-title" dir="rtl"
        onKeyDown={e => { if (e.key === 'Escape' && !busy) onClose() }}
        style={{ background: '#171c18', border: '1px solid #33413a', borderRadius: 18, padding: 20, width: '100%', maxWidth: 460, maxHeight: '92vh', overflowY: 'auto', color: '#eef4ee', outline: 'none', textAlign: 'right' }}
      >
        <h2 id="extra-instructor-title" style={{ margin: 0, fontSize: 21, fontWeight: 900, lineHeight: 1.35 }}>
          {credited.length ? 'מי עוד הדריך את האימון?' : 'מי הדריך את האימון?'}
        </h2>
        <p style={{ margin: '8px 0 14px', fontSize: 15, lineHeight: 1.7, color: '#a9b8ac' }}>
          {lesson}: {present} ילדים, {credited.length ? `ורשום רק ${credited.join(', ')}.` : 'ולא רשום אף מדריך.'}{' '}
          {credited.length > 0 && `בדרך כלל יש 8–${RIDERS_PER_INSTRUCTOR} ילדים למדריך.`} מי שלא רשום לא יקבל שכר על האימון.
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {options.map(o => {
            const on = picked.includes(o.id)
            return (
              <button
                key={o.id} type="button" aria-pressed={on} disabled={busy}
                onClick={() => setPicked(p => (on ? p.filter(x => x !== o.id) : [...p, o.id]))}
                style={{ minHeight: 44, borderRadius: 22, padding: '8px 16px', fontFamily: 'inherit', fontWeight: 700, fontSize: 15, cursor: 'pointer', border: `1px solid ${on ? '#b5e853' : '#3a483f'}`, background: on ? '#b5e853' : 'transparent', color: on ? '#10150f' : '#eef4ee' }}
              >{on ? '✓ ' : ''}{o.name}</button>
            )
          })}
        </div>
        {error && <p role="alert" style={{ color: '#ff8f6b', margin: '12px 0 0', fontSize: 14 }}>{error}</p>}
        <button type="button" disabled={busy || !picked.length} onClick={() => onAnswer({ extraIds: picked, combined: false })}
          style={{ ...btn, marginTop: 18, border: 'none', background: picked.length ? '#b5e853' : '#2a332c', color: picked.length ? '#10150f' : '#8b9a8f' }}>
          {busy ? 'שומר...' : 'שמירה'}
        </button>
        {credited.length > 0 && (
          <button type="button" disabled={busy} onClick={() => onAnswer({ extraIds: [], combined: true })}
            style={{ ...btn, border: '1px solid #3a483f', background: 'transparent', color: '#eef4ee' }}>
            מדריך לא הגיע, היה אימון משולב
          </button>
        )}
        <button type="button" disabled={busy} onClick={onClose} style={{ ...btn, border: 'none', background: 'transparent', color: '#a9b8ac', minHeight: 44 }}>חזרה בלי לשמור</button>
      </div>
    </div>
  )
}
