'use client'
import { type Rider, TRICKS, dailyTrick, riderGroup } from '@/lib/tricks/model'
import { type State, logout, removeRider } from '@/lib/tricks/store'
import { Hills, Lives, RiderG, TrickIcon } from './Art'
import { type Go, rankOf } from './TricksApp'

const NODES = [[300, 494], [92, 428], [282, 344], [110, 264], [268, 186]] as const

export default function Home({ s, me, go }: { s: State; me: Rider; go: Go }) {
  const mine = s.clips.filter(c => c.userId === me.id)
  const ok = mine.filter(c => c.status === 'approved')
  const pts = ok.reduce((a, c) => a + c.points, 0)
  const wait = mine.filter(c => c.status === 'pending').length
  const best = (id: string) => Math.max(0, ...ok.filter(c => c.trick === id).map(c => c.approved ?? 0))
  const day = dailyTrick()
  const rank = rankOf(s, me.id)

  return (
    <div className="tg-home">
      {s.style === 'trail' ? (
        <section className="tg-map">
          <Hills height={612}>
            <path d="M330 612C330 540 300 520 300 494S92 470 92 428 282 390 282 344 110 306 110 264 268 226 268 186 230 150 236 130" fill="none" stroke="#0c1814" strokeWidth="26" strokeLinecap="round" opacity=".35" />
            <path d="M330 612C330 540 300 520 300 494S92 470 92 428 282 390 282 344 110 306 110 264 268 226 268 186 230 150 236 130" fill="none" stroke="#c79a63" strokeWidth="17" strokeLinecap="round" />
          </Hills>
          <header><h1>{me.username}</h1><p><b>{pts}</b> נקודות, מקום {rank}</p><Lives n={me.lives} /></header>
          {TRICKS.map((t, i) => {
            const b = best(t.id)
            return (
              <button key={t.id} className={`tg-node${b ? ' done' : ''}${day.id === t.id ? ' day' : ''}`} style={{ left: `${NODES[i][0] / 3.9}%`, top: `${NODES[i][1] / 6.12}%` }} onClick={() => go('capture', t.id)}>
                <i><TrickIcon trick={t.id} size={50} ink={b ? '#fff' : '#f5f2ee'} accent={b ? '#0c1814' : '#ff5bb0'} /></i>
                <b>{t.name}</b><small>{b ? `${b} ${t.unit}` : day.id === t.id ? 'האתגר היומי' : 'עוד לא צולם'}</small>
              </button>
            )
          })}
        </section>
      ) : (
        <>
          <header className="tg-hello">
            <div><h1>{me.username}</h1><p>מקום {rank} בגילאי {riderGroup(me)}</p></div>
            <TrickIcon trick="ride" size={92} accent={me.color} />
          </header>
          <section className="tg-score"><div><strong>{pts}</strong><span>נקודות</span></div><div><Lives n={me.lives} size={30} /><span>{me.lives === 1 ? 'חיים אחד' : `${me.lives} חיים`} למשחק</span></div></section>
          <button className="tg-day" onClick={() => go('capture', day.id)}>
            <svg viewBox="-22 -34 216 184" aria-hidden="true"><RiderG pose={day.id} ink="#fff" accent="#0C1814" /></svg>
            <span><small>האתגר של היום</small><b>{day.name}</b><em>{day.what}</em></span>
          </button>
        </>
      )}

      {wait > 0 && <p className="tg-note">{wait === 1 ? 'סרטון אחד מחכה' : `${wait} סרטונים מחכים`} לאישור של מדריך.</p>}

      <button className="tg-btn wide" onClick={() => go(me.lives > 0 ? 'game' : 'capture')}>{me.lives > 0 ? 'לרכוב במשחק' : 'לצלם טריק ולקבל חיים'}</button>

      {s.style === 'clean' && (
        <section className="tg-list"><h2>הטריקים שלי</h2>
          {TRICKS.map(t => {
            const b = best(t.id)
            return <button key={t.id} onClick={() => go('capture', t.id)}><TrickIcon trick={t.id} size={54} /><span><b>{t.name}</b><small>{t.what}</small></span><em className={b ? 'has' : ''}>{b ? `${b} ${t.unit}` : 'לצלם'}</em></button>
          })}
        </section>
      )}

      <footer className="tg-foot">
        <a href="/tricks/coach">מסך המדריך (הדגמה)</a>
        <button onClick={logout}>החלפת רוכב</button>
        <button onClick={() => { if (window.confirm(`למחוק את ${me.username} ואת כל הסרטונים שלו מהמכשיר?`)) void removeRider(me.id) }}>מחיקת החשבון</button>
      </footer>
    </div>
  )
}
