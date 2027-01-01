import { createHash } from 'node:crypto'
import { after } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { isPrivateTopic, publicOnly } from '@/lib/not-public'

// ─────────────────────────────────────────────────────────────────────────────
// The WhatsApp bot's "brain" from the whole website.
//
// syncSiteKnowledge() crawls tevabike.com the way a visitor would: it starts
// at the home page (plus a few seed pages that aren't in the main menu, like
// /schools for the Gefen programme), follows internal links two levels deep,
// and stores the readable text of every public page in site_knowledge_pages.
// Whatever is linked on the site right now is what the bot knows; a page that
// is no longer linked (a promotion that came down) is marked inactive on the
// next full crawl. Runs daily from app/api/cron/site-knowledge-sync, and again
// in the background whenever a reply is drafted on data older than 3 hours or
// than the live version of the site.
//
// siteKnowledgeForQuery() is what goes into the prompt: a short list of every
// active page (title + link), plus the most relevant lines of the one or two
// pages that match what the customer just wrote. Never the whole site — the
// reply model's free tier has a tight tokens-per-minute cap (see
// lib/whatsapp-autoreply.ts), so this stays at a few thousand characters.
//
// Everything is best-effort: a missing table, an unreachable page or a slow
// crawl just means less context, never a thrown error.
// ─────────────────────────────────────────────────────────────────────────────

const SITE_ORIGIN = 'https://www.tevabike.com'
const SITE_HOSTS = new Set(['www.tevabike.com', 'tevabike.com'])

/** Pages that should always be crawled even if the home page doesn't link them. */
const SEED_PATHS = ['/', '/schools']

/** Paths that are never knowledge: staff areas, forms' after-pages, tools. */
const EXCLUDED_PREFIXES = [
  '/admin', '/api', '/auth', '/login', '/student', '/interval', '/bot', '/rent/checklist',
  '/privacy', '/accessibility', '/_next',
]
const EXCLUDED_SUFFIXES = ['/paid', '/cancel']

const MAX_DEPTH = 2
const MAX_PAGES = 45
const CONCURRENCY = 6
const FETCH_TIMEOUT_MS = 8000
const MAX_PAGE_CHARS = 12000

/** Refresh when the newest page is older than this. */
const STALE_AFTER_MS = 3 * 60 * 60 * 1000
/**
 * A new version of the site also makes the stored pages stale, whatever their
 * age. The margin is for the minutes between the build and going live.
 */
const BUILT_AT = Date.parse(process.env.SITE_BUILT_AT ?? '') || 0
const GO_LIVE_MARGIN_MS = 5 * 60 * 1000

function isStale(newestFetchedAt: string | null): boolean {
  if (!newestFetchedAt) return true
  const fetched = new Date(newestFetchedAt).getTime()
  const live = BUILT_AT + GO_LIVE_MARGIN_MS
  return Date.now() - fetched >= STALE_AFTER_MS || (fetched < live && Date.now() >= live)
}

/** Prompt budget — see the header comment. */
const CATALOG_TITLE_MAX = 60
const EXCERPT_PAGES = 2
/** The best-matching page gets more room than the second one. */
const EXCERPT_CHARS = [2200, 1000]

type CrawledPage = { path: string; title: string; lines: string[]; links: string[] }

function normalizePath(href: string, base: string): string | null {
  let u: URL
  try {
    u = new URL(href, base)
  } catch {
    return null
  }
  if (!SITE_HOSTS.has(u.hostname)) return null
  let p: string
  try {
    p = decodeURI(u.pathname).replace(/\/+$/, '') || '/'
  } catch {
    return null
  }
  if (/\.(png|jpe?g|gif|webp|svg|ico|pdf|mp4|webm|css|js|json|xml|txt|zip|webmanifest)$/i.test(p)) return null
  if (EXCLUDED_PREFIXES.some((x) => p === x || p.startsWith(`${x}/`))) return null
  if (EXCLUDED_SUFFIXES.some((x) => p.endsWith(x))) return null
  p = p.slice(0, 200)
  return p
}

function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, '&')
}

/** HTML → title, readable lines (one per block element) and internal links. */
function parsePage(html: string, path: string): CrawledPage {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  const rawTitle = titleMatch ? decodeEntities(titleMatch[1]).trim() : ''
  const title = rawTitle.replace(/\s*[|·–—-]\s*טבע בייק\s*$/u, '').trim() || path

  const links: string[] = []
  for (const m of html.matchAll(/href\s*=\s*["']([^"'#]+)["']/gi)) {
    const p = normalizePath(m[1], `${SITE_ORIGIN}${path}`)
    if (p) links.push(p)
  }

  const body = html
    .replace(/<head[\s\S]*?<\/head>/i, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<(br|hr)\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|section|article|header|footer|tr|td|th|button|a|label|option|summary|details|dt|dd)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')

  const lines = decodeEntities(body)
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length > 1)

  // Collapse immediate repeats (responsive layouts often render a block twice).
  const deduped: string[] = []
  for (const l of lines) if (deduped[deduped.length - 1] !== l) deduped.push(l)

  return { path, title, lines: deduped, links: [...new Set(links)] }
}

async function fetchPage(path: string): Promise<CrawledPage | null> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    const res = await fetch(`${SITE_ORIGIN}${encodeURI(path)}`, {
      cache: 'no-store',
      signal: controller.signal,
      headers: { 'user-agent': 'TevaBike-SiteKnowledge/1.0', accept: 'text/html' },
    })
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('text/html')) return null
    return parsePage(await res.text(), path)
  } catch (e) {
    console.error('[site-knowledge] fetch failed for', path, (e as Error).message)
    return null
  } finally {
    clearTimeout(timeout)
  }
}

export type SiteKnowledgeSyncResult = {
  ok: boolean
  crawled: number
  changed: number
  deactivated: number
  error?: string
}

/** Crawls the site and updates site_knowledge_pages. Never throws. */
export async function syncSiteKnowledge(admin: SupabaseClient): Promise<SiteKnowledgeSyncResult> {
  try {
    const seen = new Map<string, number>() // path → depth
    const pages: CrawledPage[] = []
    let frontier = SEED_PATHS.slice()
    for (const p of frontier) seen.set(p, 0)
    let homeOk = false

    for (let depth = 0; depth <= MAX_DEPTH && frontier.length > 0; depth++) {
      const next: string[] = []
      for (let i = 0; i < frontier.length; i += CONCURRENCY) {
        const batch = frontier.slice(i, i + CONCURRENCY)
        const results = await Promise.all(batch.map((p) => fetchPage(p)))
        for (const page of results) {
          if (!page) continue
          if (page.path === '/') homeOk = true
          pages.push(page)
          if (depth < MAX_DEPTH) {
            for (const l of page.links) {
              if (!seen.has(l) && seen.size < MAX_PAGES) {
                seen.set(l, depth + 1)
                next.push(l)
              }
            }
          }
        }
      }
      frontier = next
    }

    if (!homeOk || pages.length === 0) {
      return { ok: false, crawled: pages.length, changed: 0, deactivated: 0, error: 'home page unreachable' }
    }

    // Short lines that appear on most pages are the menu/footer — drop them so
    // each page's text is its own content. Long lines are kept even if shared.
    const lineCount = new Map<string, number>()
    for (const p of pages) for (const l of new Set(p.lines)) lineCount.set(l, (lineCount.get(l) ?? 0) + 1)
    const boilerplateMin = Math.max(3, Math.ceil(pages.length * 0.5))

    const { data: existing } = await admin.from('site_knowledge_pages').select('path, content_hash, last_changed_at')
    const old = new Map((existing ?? []).map((r: { path: string; content_hash: string; last_changed_at: string }) => [r.path, r]))

    const now = new Date().toISOString()
    const homeTitle = pages.find((p) => p.path === '/')?.title ?? null
    let changed = 0
    const rows = pages.map((p) => {
      const content = p.lines
        .filter((l) => l.length > 80 || (lineCount.get(l) ?? 0) < boilerplateMin)
        .join('\n')
        .slice(0, MAX_PAGE_CHARS)
      // Pages without their own <title> inherit the site's default one; name
      // them by their first line instead, so the page list tells them apart.
      const firstLine = content.split('\n')[0] ?? ''
      const title = p.path !== '/' && p.title === homeTitle && firstLine ? firstLine.slice(0, 80) : p.title
      const hash = createHash('sha256').update(`${title}\n${content}`).digest('hex')
      const isChanged = old.get(p.path)?.content_hash !== hash
      if (isChanged) changed++
      return {
        path: p.path,
        title: title.slice(0, 200),
        content,
        content_hash: hash,
        is_active: true,
        fetched_at: now,
        // Always sent: in one upsert, a row without it would be written as null.
        last_changed_at: isChanged ? now : old.get(p.path)?.last_changed_at ?? now,
      }
    })

    const { error: upErr } = await admin.from('site_knowledge_pages').upsert(rows, { onConflict: 'path' })
    if (upErr) return { ok: false, crawled: pages.length, changed: 0, deactivated: 0, error: upErr.message }

    // Pages no longer reachable from the site = promotions that came down.
    const live = new Set(pages.map((p) => p.path))
    const gone = (existing ?? []).map((r: { path: string }) => r.path).filter((p: string) => !live.has(p))
    if (gone.length > 0) {
      const { error: offErr } = await admin.from('site_knowledge_pages').update({ is_active: false }).in('path', gone)
      if (offErr) console.error('[site-knowledge] deactivate failed:', offErr.message)
    }

    return { ok: true, crawled: pages.length, changed, deactivated: gone.length }
  } catch (e) {
    console.error('[site-knowledge] sync failed:', (e as Error).message)
    return { ok: false, crawled: 0, changed: 0, deactivated: 0, error: (e as Error).message }
  }
}

// ── retrieval ────────────────────────────────────────────────────────────────

const STOPWORDS = new Set([
  'היי', 'הי', 'שלום', 'אהלן', 'בוקר', 'ערב', 'טוב', 'מה', 'יש', 'לכם', 'אני', 'את', 'אתה', 'של', 'על', 'עם',
  'זה', 'זו', 'רוצה', 'רציתי', 'אפשר', 'כמה', 'איך', 'מתי', 'איפה', 'לי', 'גם', 'או', 'אם', 'תודה', 'בבקשה',
  'שאלה', 'לשאול', 'לגבי', 'משהו', 'עוד', 'כן', 'לא', 'הוא', 'היא', 'הם', 'אנחנו', 'שלי', 'שלכם', 'יהיה',
  'מעוניין', 'מעוניינת', 'פרטים', 'מידע', 'טבע', 'בייק', 'נשמע', 'אשמח', 'תגידו', 'בעוד', 'כל', 'רק',
])

const PREFIXES = ['ו', 'ה', 'ב', 'ל', 'מ', 'ש', 'כ']

function normalizeText(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\u0591-\u05C7]/g, '') // niqqud / cantillation
    .replace(/["'׳״`]/g, '') // גפ"ן → גפן, צ'יפס → ציפס
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Query terms, each with prefix-stripped variants (לחוגים → חוגים). */
function queryTerms(text: string): string[] {
  const out = new Set<string>()
  for (const w of normalizeText(text).split(' ')) {
    if (w.length < 3 || STOPWORDS.has(w)) continue
    out.add(w)
    // One prefix letter at most (לביריה → ביריה); keep only meaningful leftovers.
    if (w.length >= 5 && PREFIXES.includes(w[0])) {
      const v = w.slice(1)
      if (!STOPWORDS.has(v)) out.add(v)
    }
  }
  return [...out]
}

type StoredPage = { path: string; title: string; content: string; fetched_at: string }

function scorePage(page: StoredPage, terms: string[]): number {
  if (terms.length === 0) return 0
  const title = normalizeText(page.title)
  const body = normalizeText(page.content)
  const path = page.path.toLowerCase()
  let score = 0
  for (const t of terms) {
    if (title.includes(t)) score += 3
    if (body.includes(t)) score += 1
    if (path.includes(t)) score += 2
  }
  return score
}

/** A line that carries a hard fact: a price, a date, a time or an age range. */
const FACT_LINE = /₪|\d{1,2}[./]\d{1,2}|\d{1,2}:\d{2}|\d+\s*[–-]\s*\d+|(ינואר|פברואר|מרץ|אפריל|מאי|יוני|יולי|אוגוסט|ספטמבר|אוקטובר|נובמבר|דצמבר)\s*\d{4}/

/**
 * The page's opening lines, its fact lines (prices, dates, times) and the
 * lines that match the query, in page order. Fact lines are kept even when
 * the customer's words don't appear in them — "כמה עולה?" never shares a word
 * with "₪ 300 לחודש" — so the bot can quote the number instead of giving up.
 */
function excerpt(page: StoredPage, terms: string[], maxChars: number): string {
  const lines = page.content.split('\n')
  const keep = new Set<number>()
  for (let i = 0; i < Math.min(4, lines.length); i++) keep.add(i)
  lines.forEach((l, i) => {
    const n = normalizeText(l)
    if (terms.some((t) => n.includes(t))) {
      keep.add(i)
      if (i + 1 < lines.length) keep.add(i + 1) // the value after a label ("מחיר" → "₪300")
    }
    if (FACT_LINE.test(l)) keep.add(i)
  })
  let out = ''
  let prev = -2
  for (const i of [...keep].sort((a, b) => a - b)) {
    const sep = out ? (i === prev + 1 ? ' | ' : ' … ') : ''
    const piece = sep + lines[i]
    if (out.length + piece.length > maxChars) continue
    out += piece
    prev = i
  }
  return out
}

let refreshInFlight = false

/** Schedules a background crawl after the response if the stored pages are stale. */
function refreshIfStale(admin: SupabaseClient, newestFetchedAt: string | null): void {
  if (!isStale(newestFetchedAt) || refreshInFlight) return
  refreshInFlight = true
  try {
    after(async () => {
      try {
        const r = await syncSiteKnowledge(admin)
        console.log('[site-knowledge] background refresh:', JSON.stringify(r))
      } finally {
        refreshInFlight = false
      }
    })
  } catch (e) {
    // Called outside a request scope — the daily cron will catch up.
    refreshInFlight = false
    console.error('[site-knowledge] could not schedule refresh:', (e as Error).message)
  }
}

const newestOf = (pages: { fetched_at: string }[]) =>
  pages.reduce<string | null>((m, p) => (!m || p.fetched_at > m ? p.fetched_at : m), null)

function fmtUpdated(iso: string): string {
  return new Intl.DateTimeFormat('he-IL', {
    timeZone: 'Asia/Jerusalem', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(new Date(iso))
}

/**
 * The website part of the prompt for one reply: every active page as
 * "title — link", then excerpts of the pages that best match `query` (the
 * customer's latest messages). Returns '' if nothing is stored yet.
 */
export async function siteKnowledgeForQuery(admin: SupabaseClient, query: string, opts: { waitForRefresh?: boolean; publicOnly?: boolean } = {}): Promise<string> {
  try {
    const read = () => admin
      .from('site_knowledge_pages')
      .select('path, title, content, fetched_at')
      .eq('is_active', true)
      .order('path', { ascending: true })
    let { data, error } = await read()
    // An assistant quotes this answer on, so it is worth a few seconds to
    // crawl first instead of answering from an older version of the site.
    if (opts.waitForRefresh && !error && isStale(newestOf(data ?? []))) {
      const r = await syncSiteKnowledge(admin)
      console.log('[site-knowledge] refresh before answer:', JSON.stringify(r))
      if (r.ok) ({ data, error } = await read())
    }
    if (error) {
      console.error('[site-knowledge] read failed:', error.message)
      return ''
    }
    const stored = (data ?? []) as StoredPage[]
    const newest = newestOf(stored)
    // The home page's class cards put the branch name and its hours on separate
    // lines, so filtering by line would leave a private branch's hours behind.
    const pages = opts.publicOnly
      ? stored.filter((p) => !isPrivateTopic(`${p.path} ${p.title}`)).map((p) => ({ ...p, content: p.path === '/' ? '' : publicOnly(p.content) }))
      : stored
    refreshIfStale(admin, newest)
    if (pages.length === 0 || !newest) return ''

    const catalog = pages
      .map((p) => {
        const t = p.title.length > CATALOG_TITLE_MAX ? `${p.title.slice(0, CATALOG_TITLE_MAX)}…` : p.title
        return `- ${t} — ${SITE_ORIGIN}${p.path === '/' ? '' : p.path}`
      })
      .join('\n')

    const terms = queryTerms(query)
    const relevant = pages
      .map((p) => ({ p, s: scorePage(p, terms) }))
      .filter((x) => x.s >= 2)
      .sort((a, b) => b.s - a.s)
      .slice(0, EXCERPT_PAGES)

    const parts = [
      `דפים שמפורסמים כרגע באתר (נסרק אוטומטית, עודכן ${fmtUpdated(newest)}). מה שלא מופיע כאן או במידע שלמעלה — לא קיים כרגע, אל תציע אותו:\n${catalog}`,
    ]
    if (relevant.length > 0) {
      parts.push(
        `תוכן מהדפים הרלוונטיים לשאלה (ציטוט מהאתר; מחיר/תאריך מותר למסור רק אם הוא כתוב כאן במפורש):\n` +
          relevant
            .map(({ p }, i) => `[${p.title} — ${SITE_ORIGIN}${p.path === '/' ? '' : p.path}]\n${excerpt(p, terms, EXCERPT_CHARS[i] ?? 1000)}`)
            .join('\n\n'),
      )
    }
    return parts.join('\n\n')
  } catch (e) {
    console.error('[site-knowledge] unexpected:', (e as Error).message)
    return ''
  }
}
