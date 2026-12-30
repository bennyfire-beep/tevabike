// Fails the build when the bot would read out a cancellation term that is not
// written, word for word, on the page it comes from.
import { readFileSync } from 'node:fs'

const flat = (s) => s.replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/\s+/g, ' ')
const src = readFileSync('lib/bot/cancel-terms.ts', 'utf8')
const table = src.slice(src.indexOf('export const CANCEL_TERMS'), src.indexOf('export const CANCEL ='))
const missing = []
let n = 0
for (const part of table.split(/source: '/).slice(1)) {
  const page = part.slice(0, part.indexOf("'"))
  const text = flat(readFileSync(page, 'utf8'))
  for (const [, line] of part.slice(part.indexOf('lines:')).matchAll(/'([^'\n]{20,})'/g)) { n++; if (!text.includes(flat(line))) missing.push(`${page}: ${line}`) }
}
if (missing.length || n < 15) {
  console.error(`The bot's cancellation terms are not the published ones (${n} lines read):\n- ${missing.join('\n- ')}`)
  process.exit(1)
}
console.log(`Cancellation terms: ${n} lines, all word for word on their pages.`)
