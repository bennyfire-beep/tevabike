// Fails the build when an activity on the site cannot be signed up for through
// the customer bot and nobody said why. Every registration link in
// lib/calendar-site-events.ts needs a form in lib/bot/forms.ts, or a reason in
// its STAYS list. So a new activity reaches the bot together with its page.
import { readFileSync } from 'node:fs'

const events = readFileSync('lib/calendar-site-events.ts', 'utf8')
const forms = readFileSync('lib/bot/forms.ts', 'utf8')
const constants = { 'openSession.PAGE_PATH': 'lib/open-session.ts', 'sleepRide.PAGE_PATH': 'lib/sleep-ride-2027.ts', PREMIUM_PATH: 'lib/morzine-premium.ts' }
const value = (name) => {
  const file = constants[name]
  if (!file) { console.error(`check-bot-forms: add ${name} to the list of constants in scripts/check-bot-forms.mjs`); process.exit(1) }
  return new RegExp(`export const ${name.split('.').pop()} = '([^']+)'`).exec(readFileSync(file, 'utf8'))?.[1]
}
// The link is the seventh argument of event(...): a path, or a template that starts with a constant.
const links = new Set()
for (const m of events.matchAll(/['`](\/(?!events|trips)[a-z][\w-]*(?:\/)?)/g)) links.add(m[1])
for (const m of events.matchAll(/`\$\{([\w.]+_PATH)\}|,\s*(PREMIUM_PATH),/g)) links.add(value(m[1] ?? m[2]))
const known = [
  ...[...forms.matchAll(/^\s+path: '([^']+)'/gm)].map((m) => m[1]),
  ...[...forms.matchAll(/^\s+path: (\w+)\.PAGE_PATH/gm)].map((m) => value(m[1] === 'open' ? 'openSession.PAGE_PATH' : 'sleepRide.PAGE_PATH')),
  ...[...forms.matchAll(/^\s+'(\/[^']+)': '/gm)].map((m) => m[1]),
]
const missing = [...links].filter((l) => l && !known.some((k) => l === k || l.startsWith(k)))
if (missing.length || links.size < 6) {
  console.error(`The bot does not know how to register for: ${missing.join(', ') || '(links not found)'}\nAdd a form in lib/bot/forms.ts, or a reason in STAYS.`)
  process.exit(1)
}
console.log(`Customer bot forms: ${links.size} activity links, all known.`)
