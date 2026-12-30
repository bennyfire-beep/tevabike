// Fails the build if the customer bot could reach anything internal.
//
// Walks every file that app/bot, app/api/bot and lib/bot import, directly or
// through other files, and stops on the database's service key, the staff
// screens, the WhatsApp brain, or anything about pay. The bot can only leak
// what it can reach, so this is the lock behind the friendly answers.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'

const ROOT = process.cwd()
const START = ['app/bot', 'app/api/bot', 'lib/bot']
const FORBIDDEN_FILES = /^(app\/(admin|student|auth|login)\/|lib\/(admin|whatsapp-(?!(optin|consent)\.ts)|gemini|groq|register-bot-server|registration-notify|payment-links-server|site-knowledge|site-content|payroll|salary|instructor(?!s-course\.ts)|staff|expense|invoice|rivhit|make))/
const FORBIDDEN_TEXT = [
  /SERVICE_ROLE/, /adminDb/,
  /\.from\(\s*['"`](?!site_calendar_events['"`])/, // the only table, public
  /\.rpc\(/, /auth\.(getUser|getSession|admin)/,
]
/** The environment names the bot may read. */
const ENV_OK = new Set(['GROQ_API_KEY', 'BOT_ANTHROPIC_API_KEY', 'BOT_AI_BUDGET_USD', 'BOT_VOICE_API_KEY', 'VERCEL_ENV', 'NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'NODE_ENV'])

const files = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx|mjs|js)$/.test(p) ? [p] : [] })
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
function find(from, spec) {
  const base = spec.startsWith('@/') ? join(ROOT, spec.slice(2)) : spec.startsWith('.') ? resolve(dirname(from), spec) : null
  if (!base) return null
  return [base, `${base}.ts`, `${base}.tsx`, `${base}.js`, join(base, 'index.ts'), join(base, 'index.tsx')].find((p) => existsSync(p) && statSync(p).isFile()) ?? null
}

const seen = new Map()
const queue = START.flatMap((d) => files(join(ROOT, d))).map((f) => [f, null])
const problems = []
while (queue.length) {
  const [file, by] = queue.shift()
  if (seen.has(file)) continue
  seen.set(file, by)
  const name = relative(ROOT, file)
  const bad = (why) => problems.push(`${name}: ${why}${by ? ` (reached from ${relative(ROOT, by)})` : ''}`)
  if (FORBIDDEN_FILES.test(name)) bad('internal file')
  if (!/\.(ts|tsx|mjs|js)$/.test(name)) continue
  const code = strip(readFileSync(file, 'utf8'))
  for (const r of FORBIDDEN_TEXT) if (r.test(code)) bad(`uses ${r}`)
  for (const m of code.matchAll(/process\.env(?:\.(\w+))?/g)) if (!ENV_OK.has(m[1])) bad(`reads process.env.${m[1] ?? '*'}`)
  for (const m of code.matchAll(/(?:from\s*|import\s*\(?\s*|require\(\s*)['"]([^'"]+)['"]/g)) { const f = find(file, m[1]); if (f) queue.push([f, file]) }
}
if (problems.length) {
  console.error(`The customer bot reaches internal things:\n- ${problems.join('\n- ')}`)
  process.exit(1)
}
console.log(`Customer bot isolation: ${seen.size} files checked, nothing internal within reach.`)
