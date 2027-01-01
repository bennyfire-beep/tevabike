'use client'
import type { Place, Result } from '@/lib/bot/results'

export type ResultView = Result

const HE: Record<string, string> = {
  'United States': 'ארה״ב', 'Great Britain': 'בריטניה', 'United Kingdom': 'בריטניה', France: 'צרפת', Canada: 'קנדה', Austria: 'אוסטריה', Switzerland: 'שווייץ',
  Netherlands: 'הולנד', Germany: 'גרמניה', Italy: 'איטליה', Spain: 'ספרד', Australia: 'אוסטרליה', 'New Zealand': 'ניו זילנד', Ireland: 'אירלנד', Norway: 'נורווגיה',
  Sweden: 'שוודיה', Denmark: 'דנמרק', Belgium: 'בלגיה', Slovenia: 'סלובניה', Czechia: 'צ׳כיה', 'Czech Republic': 'צ׳כיה', Poland: 'פולין', Colombia: 'קולומביה', Brazil: 'ברזיל',
  Argentina: 'ארגנטינה', Chile: 'צ׳ילה', Ecuador: 'אקוודור', Japan: 'יפן', China: 'סין', 'South Africa': 'דרום אפריקה', Latvia: 'לטביה', Andorra: 'אנדורה', Romania: 'רומניה',
  Hungary: 'הונגריה', Bulgaria: 'בולגריה', Israel: 'ישראל', Portugal: 'פורטוגל', Slovakia: 'סלובקיה', Finland: 'פינלנד', Greece: 'יוון', Croatia: 'קרואטיה', Ukraine: 'אוקראינה', Mexico: 'מקסיקו', Lithuania: 'ליטא', Estonia: 'אסטוניה', Luxembourg: 'לוקסמבורג', Thailand: 'תאילנד', Indonesia: 'אינדונזיה', Venezuela: 'ונצואלה',
}
const day = (iso: string) => new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', day: 'numeric', month: 'numeric', year: 'numeric' }).format(new Date(iso))

function List({ label, places }: { label: string; places: Place[] }) {
  if (!places.length) return null
  return (
    <div>
      <h3>{label}</h3>
      <ol>{places.map((p) => (
        <li key={p.rank} data-rank={p.rank}><b>{p.rank}</b><span dir="ltr">{p.name}</span><small>{HE[p.country] ?? p.country}{p.points && ` · ${p.points}`}</small></li>
      ))}</ol>
    </div>
  )
}

export default function Results({ results }: { results: ResultView[] }) {
  return (
    <div className="tb-results">
      {results.map((r) => (
        <details key={r.id} open={results.length < 3 || undefined}>
          <summary>{r.title} {r.year}{r.men[0] && <small>{[r.men[0] && `גברים: ${r.men[0].name}`, r.women[0] && `נשים: ${r.women[0].name}`].filter(Boolean).join(' · ')}</small>}</summary>
          <div className="cols"><List label="גברים" places={r.men} /><List label="נשים" places={r.women} /></div>
          <p>נכון לעדכון האחרון של הדף, {day(r.asOf)}. ייתכן שהיו תחרויות מאז. מקור: <a href={r.url} target="_blank" rel="noopener noreferrer">ויקיפדיה</a>, ברישיון <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA</a>.</p>
        </details>
      ))}
    </div>
  )
}
