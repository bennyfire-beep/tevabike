'use client'
import { useState } from 'react'
import type { FeedName } from '@/lib/calendar-feed'

const CHOICES: [FeedName, string][] = [['adults', 'מבוגר/ת שרוכב/ת'], ['kids', 'הורה לילד/ה שרוכב/ת'], ['all', 'גם וגם']]
const btn: React.CSSProperties = { minHeight: 50, padding: '8px 20px', border: '2px solid #7B2CBF', borderRadius: 12, fontSize: 17, fontWeight: 800, fontFamily: 'inherit', cursor: 'pointer' }

export default function ManageUpdates({ secret, audience, active, confirming }: { secret: string; audience: FeedName; active: boolean; confirming: boolean }) {
  const [who, setWho] = useState(audience)
  const [state, setState] = useState<'open' | 'busy' | 'confirmed' | 'stopped'>('open')
  const [error, setError] = useState('')

  async function act(action: 'confirm' | 'stop') {
    setError(''); setState('busy')
    try {
      const r = await fetch('/api/activity-updates', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: secret, action, audience: who }) })
      const d = await r.json()
      if (r.ok && d.ok) { setState(action === 'stop' ? 'stopped' : 'confirmed'); return }
      setError(d.error || 'משהו השתבש. נסו שוב.')
    } catch { setError('אין חיבור. נסו שוב.') }
    setState('open')
  }

  if (state === 'confirmed') return <p role="status" style={{ margin: 0, fontSize: 18, lineHeight: 1.6 }}>מעולה. הפעילויות בדרך ליומן שלכם, וכל שינוי יגיע לשם לבד.</p>
  if (state === 'stopped') return <p role="status" style={{ margin: 0, fontSize: 18, lineHeight: 1.6 }}>הפסקנו. לא יגיעו עוד מיילים. מה שכבר ביומן נשאר שם, ואפשר למחוק.</p>

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <fieldset style={{ margin: 0, padding: 0, border: 0, display: 'grid', gap: 10 }}>
        <legend style={{ padding: 0, marginBottom: 8, fontSize: 18, fontWeight: 800 }}>מי רוכב?</legend>
        {CHOICES.map(([value, label]) => (
          <label key={value} style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, fontSize: 17, cursor: 'pointer' }}>
            <input type="radio" name="who" checked={who === value} onChange={() => setWho(value)} style={{ width: 22, height: 22, accentColor: '#7B2CBF' }} />{label}
          </label>
        ))}
      </fieldset>
      {error && <p role="alert" style={{ margin: 0, color: '#A11212', fontWeight: 700 }}>{error}</p>}
      <button type="button" disabled={state === 'busy'} onClick={() => act('confirm')} style={{ ...btn, background: '#7B2CBF', color: '#fff' }}>
        {active ? 'שמירת הבחירה' : confirming ? 'אישור, שלחו לי את הפעילויות' : 'להתחיל לקבל פעילויות'}
      </button>
      {active && <button type="button" disabled={state === 'busy'} onClick={() => act('stop')} style={{ ...btn, background: '#fff', color: '#7B2CBF' }}>להפסיק לקבל מיילים</button>}
    </div>
  )
}
