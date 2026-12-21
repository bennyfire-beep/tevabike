// Builds public/trips/sleep-ride-2027-gear.pdf — the printable gear list of
// the Sleep & Ride camp — from the same data the page shows
// (GEAR and the camp details in lib/sleep-ride-2027.ts). Run it again after
// editing that list:
//
//   node --experimental-strip-types scripts/build-sleep-ride-gear-pdf.mjs
//
// Needs Playwright with Chromium (the PDF is printed by headless Chromium so
// Hebrew is laid out right to left). The Heebo font (SIL OFL, from
// @fontsource/heebo) is embedded from scripts/assets/heebo, so the PDF looks
// the same on every device and printer.

import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import {
  ARRIVAL, CAMP_PLACE, CAMP_TITLE, CAMP_TITLE_HE, GEAR, GEAR_PDF, PICKUP, SLOGAN,
} from '../lib/sleep-ride-2027.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const font = (subset, w) =>
  `data:font/woff2;base64,${readFileSync(join(root, 'scripts/assets/heebo', `heebo-${subset}-${w}-normal.woff2`)).toString('base64')}`

const LOGO = `data:image/png;base64,${readFileSync(join(root, 'public/logo.png')).toString('base64')}`

const HEBREW = 'U+0307-0308,U+0590-05FF,U+200C-2010,U+20AA,U+25CC,U+FB1D-FB4F'
const LATIN = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD'
const faces = [400, 700, 900].flatMap((w) => [
  `@font-face{font-family:Heebo;font-weight:${w};src:url(${font('hebrew', w)}) format('woff2');unicode-range:${HEBREW}}`,
  `@font-face{font-family:Heebo;font-weight:${w};src:url(${font('latin', w)}) format('woff2');unicode-range:${LATIN}}`,
]).join('\n')

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
// Dates and times stay left to right inside the Hebrew lines.
const ltr = (s) => esc(s).replace(/(\d[\d.:–-]*\d)/g, '<span dir="ltr">$1</span>')

const html = `<!doctype html>
<html lang="he" dir="rtl"><head><meta charset="utf-8"><title>${esc(CAMP_TITLE)} · רשימת ציוד</title>
<style>
${faces}
@page { size: A4; margin: 14mm 14mm 12mm }
* { box-sizing: border-box }
body { font-family: Heebo, sans-serif; color: #0C1814; margin: 0; font-size: 12.5pt }
header { position: relative; border-bottom: 3px solid #D4288A; padding-bottom: 8px; margin-bottom: 12px }
.logo { position: absolute; left: 0; top: 0; height: 46px; border-radius: 8px; background: #0C1814; padding: 5px 10px }
.brand { font-weight: 700; font-size: 10.5pt; letter-spacing: .04em }
h1 { font-size: 26pt; font-weight: 900; margin: 2px 0 0; direction: ltr; text-align: right }
h1 b { color: #D4288A }
.sub { font-size: 14pt; font-weight: 700; margin: 2px 0 6px }
.meta { display: flex; flex-wrap: wrap; gap: 4px 18px; font-size: 11.5pt }
.note { font-size: 11pt; margin: 0 0 12px }
section { break-inside: avoid; margin-bottom: 12px }
h2 { font-size: 15pt; font-weight: 900; margin: 0 0 6px; background: #EAE6E1; border-radius: 6px; padding: 4px 10px }
ul { list-style: none; margin: 0; padding: 0; columns: 2; column-gap: 18px }
li { display: flex; align-items: center; gap: 10px; padding: 5px 2px; break-inside: avoid; border-bottom: 1px dotted #C9C2B8 }
.box { width: 14px; height: 14px; border: 1.6px solid #0C1814; border-radius: 2px; flex: none }
footer { margin-top: 14px; padding-top: 8px; border-top: 1px solid #C9C2B8; font-size: 10.5pt; display: flex; justify-content: space-between }
</style></head>
<body>
<header>
  <img class="logo" src="${LOGO}" alt="טבע בייק">
  <div class="brand">TEVA BIKE | SLEEP &amp; RIDE</div>
  <h1>SLEEP <b>&amp;</b> RIDE</h1>
  <div class="sub">${esc(CAMP_TITLE_HE)} · רשימת ציוד</div>
  <div class="meta">
    <span>מקום: ${esc(CAMP_PLACE)}</span>
    <span>${ltr(ARRIVAL)}</span>
    <span>${ltr(PICKUP)}</span>
  </div>
</header>
<p class="note">סמנו כל פריט כשאתם מכניסים אותו לתיק. כדאי לרשום את שם הרוכב/ת על הציוד.</p>
${GEAR.map((c) => `<section><h2>${esc(c.title)}</h2><ul>${c.items.map((i) => `<li><span class="box"></span>${esc(i.label)}</li>`).join('')}</ul></section>`).join('\n')}
<footer><span>${esc(SLOGAN)}</span><span dir="ltr">tevabike.com/sleep-and-ride-2027</span></footer>
</body></html>`

const browser = await chromium.launch()
const page = await browser.newPage()
await page.setContent(html, { waitUntil: 'load' })
await page.evaluate(() => document.fonts.ready)
const pdf = await page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true, tagged: true })
await browser.close()

const out = join(root, 'public', GEAR_PDF)
writeFileSync(out, pdf)
console.log(`wrote ${out} (${pdf.length} bytes)`)
