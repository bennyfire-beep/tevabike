'use client'
import { useState } from 'react'
import { AGE_GROUPS, type AgeGroup, type Rider, TRICKS, type TrickId, board, riderGroup } from '@/lib/tricks/model'
import type { State } from '@/lib/tricks/store'

export default function Board({ s, me }: { s: State; me: Rider }) {
  const [age, setAge] = useState<AgeGroup>(riderGroup(me))
  const [trick, setTrick] = useState<TrickId | 'all'>('all')
  const rows = board(s.riders, s.clips, me.id, age, trick)
  const top = Math.max(1, rows[0]?.points ?? 1)
  return (
    <section className="tg-board">
      <h1>טבלת הרוכבים</h1>
      <div className="tg-seg" role="group" aria-label="קבוצת גיל">{AGE_GROUPS.map(a => <button key={a} aria-pressed={age === a} onClick={() => setAge(a)}>{a}</button>)}</div>
      <label className="tg-pick"><span>טריק</span>
        <select value={trick} onChange={e => setTrick(e.target.value as TrickId | 'all')}><option value="all">כל הטריקים</option>{TRICKS.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
      </label>
      <ol>{rows.map((r, i) => (
        <li key={r.username + r.demo} className={r.me ? 'me' : ''}>
          <span className="n">{i + 1}</span>
          <span className="u"><b>{r.username}</b>{r.demo ? <small>לדוגמה</small> : r.me && <small>זה אתה</small>}<i style={{ width: `${(r.points / top) * 100}%` }} /></span>
          <strong>{r.points}</strong>
        </li>
      ))}</ol>
      <p className="tg-fine">מוצגים רק שם משתמש, קבוצת גיל ונקודות. שמות שמסומנים ״לדוגמה״ הם לא רוכבים אמיתיים.</p>
    </section>
  )
}
