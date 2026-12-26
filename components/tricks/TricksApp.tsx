'use client'
import { useEffect, useState } from 'react'
import { type TrickId, board, riderGroup, trickById } from '@/lib/tricks/model'
import { type State, type Style, setStyle, useTricks } from '@/lib/tricks/store'
import { Icon, type IconName } from './Art'
import Welcome from './Welcome'
import Home from './Home'
import Capture from './Capture'
import Game from './Game'
import Board from './Board'
import Bot from './Bot'

export type Tab = 'home' | 'capture' | 'game' | 'board' | 'bot'
export type Go = (tab: Tab, trick?: TrickId) => void

const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'home', label: 'בית', icon: 'home' },
  { id: 'capture', label: 'צילום', icon: 'camera' },
  { id: 'game', label: 'משחק', icon: 'game' },
  { id: 'board', label: 'טבלה', icon: 'board' },
  { id: 'bot', label: 'חישוק', icon: 'bot' },
]

export default function TricksApp() {
  const s = useTricks()
  const [tab, setTab] = useState<Tab>('home')
  const [trick, setTrick] = useState<TrickId | undefined>()

  // קישור ישיר לסגנון, כדי שאפשר יהיה לשלוח כל עיצוב בנפרד: ‎/tricks?style=trail
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('style')
    if (q === 'clean' || q === 'trail') setStyle(q)
  }, [])

  if (!s) return <main className="tg" data-style="clean"><p className="tg-load">טוען...</p></main>
  const me = s.riders.find(r => r.id === s.meId)
  const go: Go = (t, k) => { setTrick(k); setTab(t); window.scrollTo(0, 0) }

  return (
    <main className="tg" data-style={s.style}>
      <PilotBar style={s.style} />
      {!me ? <Welcome riders={s.riders} style={s.style} /> : (
        <>
          <div className="tg-page" key={tab}>
            {tab === 'home' && <Home s={s} me={me} go={go} />}
            {tab === 'capture' && <Capture key={trick ?? 'pick'} me={me} initial={trick} go={go} />}
            {tab === 'game' && <Game me={me} go={go} />}
            {tab === 'board' && <Board s={s} me={me} />}
            {tab === 'bot' && <Bot s={s} me={me} go={go} />}
          </div>
          <nav className="tg-tabs" aria-label="תפריט המשחק">
            {TABS.map(t => (
              <button key={t.id} onClick={() => go(t.id)} aria-current={tab === t.id ? 'page' : undefined}>
                <Icon name={t.icon} /><span>{t.label}</span>
                {t.id === 'bot' && s.msgs.some(m => m.userId === me.id && !m.read) && <i aria-label="הודעה חדשה" />}
              </button>
            ))}
          </nav>
        </>
      )}
    </main>
  )
}

export function PilotBar({ style }: { style: Style }) {
  return (
    <div className="tg-pilot">
      <span>פיילוט. הכול נשמר רק במכשיר הזה.</span>
      <div role="group" aria-label="סגנון עיצוב">
        {([['clean', 'נקי'], ['trail', 'שביל']] as [Style, string][]).map(([id, n]) => (
          <button key={id} aria-pressed={style === id} onClick={() => setStyle(id)}>{n}</button>
        ))}
      </div>
    </div>
  )
}

export function rankOf(s: State, meId: string) {
  const me = s.riders.find(r => r.id === meId)!
  return board(s.riders, s.clips, meId, riderGroup(me), 'all').findIndex(r => r.me) + 1
}
export const trickName = (id: TrickId) => trickById(id).name
