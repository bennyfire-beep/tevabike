// Who is first, second and third in the world, for the customer bot.
//
// Source: English Wikipedia through its public API, under its open licence
// (CC BY-SA 4.0, credited next to every result). The two official sites are
// not read, on purpose (checked 29.12.2026): the terms of the UCI's site forbid
// copying or using any part of it, and the robots file of the Israeli
// federation's site closes it to AI bots, whose files also list minors by name.
//
// Wikipedia is written by volunteers and can lag behind the races, so every
// result carries the date its page was last edited. Elite riders only: the
// junior categories are minors.

const API = 'https://en.wikipedia.org/w/api.php'
const AGENT = 'TevaBikeBot/1.0 (https://www.tevabike.com)'
/** Wikipedia is asked at most four times a day for each page. */
const REFRESH_SECONDS = 6 * 60 * 60

export type Place = { rank: number; name: string; country: string; points?: string }
export type Result = {
  id: string
  title: string
  year: number
  men: Place[]
  women: Place[]
  /** Rounds that have a column in the table. */
  rounds?: number
  /** When the source page was last edited, ISO. */
  asOf: string
  url: string
}

type Source = { id: string; title: string; page: (y: number) => string; kind: 'standings' | 'medals'; section?: RegExp; event?: RegExp; keys: RegExp }

const MTB_CUP = (y: number) => `${y} UCI Mountain Bike World Cup`
const MTB_WORLDS = (y: number) => `${y} UCI Mountain Bike World Championships`

export const SOURCES: Source[] = [
  { id: 'dh-cup', title: 'גביע העולם בדאונהיל', page: MTB_CUP, kind: 'standings', section: /^downhill/i, keys: /דאונהיל|downhill|\bdh\b|הרים|mtb/i },
  { id: 'dh-worlds', title: 'אליפות העולם בדאונהיל', page: MTB_WORLDS, kind: 'medals', event: /^downhill/i, keys: /דאונהיל|downhill|\bdh\b|הרים|mtb/i },
  { id: 'xco-cup', title: 'גביע העולם בקרוס קאנטרי', page: MTB_CUP, kind: 'standings', section: /^cross-country$/i, keys: /קרוס|xco?\b|cross|הרים|mtb/i },
  { id: 'xco-worlds', title: 'אליפות העולם בקרוס קאנטרי', page: MTB_WORLDS, kind: 'medals', event: /^cross-country( olympic)?$/i, keys: /קרוס|xco?\b|cross|הרים|mtb/i },
  { id: 'edr-cup', title: 'גביע העולם באנדורו', page: MTB_CUP, kind: 'standings', section: /^enduro/i, keys: /אנדורו|enduro|הרים|mtb/i },
  { id: 'bmx-cup', title: 'גביע העולם ב-BMX רייסינג', page: (y) => `${y} UCI BMX Racing World Cup`, kind: 'standings', keys: /bmx|במקס|בי אם אקס/i },
  { id: 'bmx-worlds', title: 'אליפות העולם ב-BMX רייסינג', page: (y) => `${y} UCI BMX World Championships`, kind: 'medals', event: /elite|race|racing|^men$|^women$/i, keys: /bmx|במקס|בי אם אקס/i },
]

// ── reading a page ──────────────────────────────────────────────────────────
type Cell = { text: string; country: string }
type Table = { headings: string[]; rows: Cell[][] }

const decode = (s: string) => s
  .replace(/&nbsp;|&#160;/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')

const clean = (html: string) => decode(html
  .replace(/<(style|script)[\s\S]*?<\/\1>/gi, ' ')
  .replace(/<sup[\s\S]*?<\/sup>/gi, '')
  .replace(/<br\s*\/?>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')).replace(/\[\w+\]/g, '').replace(/\s+/g, ' ').trim()

function cell(html: string): Cell {
  // The flag is a picture (or a link) that carries the country's name.
  const country = decode(/<img[^>]*\balt="([^"]+)"/i.exec(html)?.[1] ?? '')
  const noFlag = html.replace(/<span[^>]*class="[^"]*flagicon[^"]*"[^>]*>[\s\S]*?<\/span>(?:\s*<\/span>)*/gi, ' ')
  return { text: clean(noFlag), country: /icon|medal/i.test(country) ? '' : country }
}

/** The page's tables, each with the headings above it, outermost first. */
export function readTables(html: string): Table[] {
  const tables: Table[] = []
  const heads: string[] = []
  for (const m of html.matchAll(/<h([2-5])[^>]*>([\s\S]*?)<\/h\1>|<table[^>]*class="[^"]*wikitable[^"]*"[^>]*>([\s\S]*?)<\/table>/gi)) {
    if (m[1]) {
      const level = Number(m[1]) - 2
      heads.length = Math.min(heads.length, level)
      while (heads.length < level) heads.push('')
      heads.push(clean(m[2]).replace(/\s*\[?\s*edit\s*\]?\s*$/i, ''))
    } else {
      const rows = [...m[3].matchAll(/<tr[^>]*>([\s\S]*?)(?=<tr[\s>]|$)/gi)]
        .map((r) => [...r[1].matchAll(/<t([hd])[^>]*>([\s\S]*?)<\/t\1>/gi)].map((c) => cell(c[2])))
      tables.push({ headings: [...heads], rows })
    }
  }
  return tables
}

const isWomen = (s: string) => /\bwomen/i.test(s)
const isMen = (s: string) => /\bmen/i.test(s)
/** Not the juniors, the under 23s or the short races. */
const OTHER = /junior|under|u-?23|short track|xcc|eliminator|time trial|marathon|e-?bike|team|nation|manufacturer/i

/** Medal tables write the country's name under the rider's. */
const COUNTRIES = /\s(United States|Great Britain|United Kingdom|New Zealand|South Africa|Czech Republic|France|Canada|Austria|Switzerland|Netherlands|Germany|Italy|Spain|Australia|Ireland|Norway|Sweden|Denmark|Belgium|Slovenia|Czechia|Slovakia|Poland|Colombia|Brazil|Argentina|Chile|Ecuador|Japan|China|Latvia|Lithuania|Estonia|Romania|Hungary|Bulgaria|Israel|Portugal|Thailand|Indonesia|Venezuela|Andorra|Finland|Greece|Croatia|Ukraine|Mexico)$/

/** "United States Asa Vermette" or "Asa Vermette (USA)" → the name alone. */
function person(c: Cell): Place | null {
  let name = c.text.replace(/\([A-Z]{3}\)/g, '').trim()
  if (c.country && name.startsWith(c.country)) name = name.slice(c.country.length).trim()
  if (c.country && name.endsWith(c.country)) name = name.slice(0, -c.country.length).trim()
  const tail = COUNTRIES.exec(name)
  if (tail) name = name.slice(0, tail.index).trim()
  return /\p{L}{2,}.*\s.*\p{L}{2,}/u.test(name) && name.length < 60 ? { rank: 0, name, country: c.country || (tail?.[1] ?? '') } : null
}

export function standings(tables: Table[], section?: RegExp): { men: Place[]; women: Place[]; rounds: number } {
  const out = { men: [] as Place[], women: [] as Place[], rounds: 0 }
  for (const t of tables) {
    if (section && !t.headings.some((h) => section.test(h))) continue
    const at = t.rows.findIndex((r) => r.length > 2 && /^(rank|pos)/i.test(r[0].text) && /points|pts|total/i.test(r[r.length - 1].text))
    if (at === -1) continue
    const about = [...t.headings.slice(1), ...t.rows.slice(0, at).flat().map((c) => c.text)].join(' ')
    if (OTHER.test(about)) continue
    const who = isWomen(about) ? 'women' : isMen(about) ? 'men' : null
    if (!who || out[who].length) continue
    const list: Place[] = []
    for (const r of t.rows.slice(at + 1)) {
      const rank = Number(r[0]?.text.replace(/\D/g, ''))
      const p = r[1] && person(r[1])
      const points = r[r.length - 1]?.text.replace(/,/g, '')
      if (p && rank === list.length + 1 && /^\d+$/.test(points)) list.push({ ...p, rank, points })
      if (list.length === 5) break
    }
    out[who] = list
    out.rounds = Math.max(out.rounds, t.rows[at].length - 3)
  }
  return out
}

export function medals(tables: Table[], event: RegExp): { men: Place[]; women: Place[] } {
  const out = { men: [] as Place[], women: [] as Place[] }
  for (const t of tables) {
    const head = t.rows.findIndex((r) => r.some((c) => /^gold$/i.test(c.text)) && r.some((c) => /^bronze$/i.test(c.text)) && !r.some((c) => /^total$/i.test(c.text)))
    if (head === -1) continue
    let about = t.headings.join(' ')
    for (const r of t.rows.slice(head + 1)) {
      if (r.length === 1) { about = `${t.headings.join(' ')} ${r[0].text}`; continue }
      const label = r[0]?.text ?? ''
      const all = `${about} ${label}`
      if (!event.test(label.replace(/^(men|women)('s)?\s+(elite\s+)?/i, '') || label) || OTHER.test(all)) continue
      const who = isWomen(all) ? 'women' : isMen(all) ? 'men' : null
      if (!who || out[who].length) continue
      const names = r.slice(1).map(person).filter((p): p is Place => !!p).slice(0, 3)
      if (names.length === 3) out[who] = names.map((p, i) => ({ ...p, rank: i + 1 }))
    }
  }
  return out
}

async function api(params: Record<string, string>): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch(`${API}?${new URLSearchParams({ format: 'json', formatversion: '2', ...params })}`, {
      headers: { 'user-agent': AGENT }, next: { revalidate: REFRESH_SECONDS }, signal: AbortSignal.timeout(8000),
    })
    return res.ok ? await res.json() : null
  } catch (e) {
    console.error('[bot/results] source failed:', (e as Error).message)
    return null
  }
}

async function readPage(title: string): Promise<{ tables: Table[]; asOf: string; url: string } | null> {
  const [parsed, meta] = await Promise.all([
    api({ action: 'parse', page: title, prop: 'text', redirects: '1' }),
    api({ action: 'query', prop: 'revisions', rvprop: 'timestamp', titles: title, redirects: '1' }),
  ])
  const html = (parsed as { parse?: { text?: string } } | null)?.parse?.text
  const asOf = (meta as { query?: { pages?: { revisions?: { timestamp: string }[] }[] } } | null)?.query?.pages?.[0]?.revisions?.[0]?.timestamp
  if (!html || !asOf) return null
  return { tables: readTables(html), asOf, url: `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}` }
}

async function readSource(s: Source, year: number): Promise<Result | null> {
  // Early in a year its page is still empty: the last full season stands.
  for (const y of [year, year - 1]) {
    const page = await readPage(s.page(y))
    if (!page) continue
    const r: { men: Place[]; women: Place[]; rounds?: number } = s.kind === 'standings' ? standings(page.tables, s.section) : medals(page.tables, s.event!)
    if (r.men.length >= 3 || r.women.length >= 3)
      return { id: s.id, title: s.title, year: y, men: r.men, women: r.women, rounds: r.rounds || undefined, asOf: page.asOf, url: page.url }
  }
  return null
}

/** Every result that can be read right now. A source that fails is left out, never guessed. */
export async function readResults(ids?: string[]): Promise<Result[]> {
  const year = new Date().getFullYear()
  const list = await Promise.all(SOURCES.filter((s) => !ids || ids.includes(s.id)).map((s) => readSource(s, year)))
  return list.filter((r): r is Result => !!r)
}
