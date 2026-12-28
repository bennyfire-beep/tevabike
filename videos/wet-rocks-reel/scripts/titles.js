// tags.json {tags, words} -> transparent PNG frames: rounded title pills (fly in from a side, or pop up when numbered) and matching captions. usage: titles.js tags.json out_dir duration fonts_dir
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path')
const [tagsFile, out, D, fonts] = process.argv.slice(2); const { tags, words } = JSON.parse(fs.readFileSync(tagsFile)), FPS = 30, H = 560, WORKERS = 3
const b64 = f => fs.readFileSync(path.join(fonts, f)).toString('base64')
const html = `<style>
@font-face{font-family:H;src:url(data:font/ttf;base64,${b64('hebrew.ttf')});unicode-range:U+0590-05FF}
@font-face{font-family:L;src:url(data:font/ttf;base64,${b64('latin.ttf')})}
body{margin:0;width:1080px;height:${H}px;overflow:hidden;font:900 88px H,L}
.p{position:absolute;left:0;right:0;margin:auto;width:max-content;height:138px;box-sizing:border-box;display:flex;align-items:center;gap:24px;direction:rtl;color:#fff;
 padding:0 54px;border-radius:69px;background:linear-gradient(100deg,#7C3AED,#A855F7 60%,#C27BFF);box-shadow:0 14px 34px rgba(20,0,50,.45),inset 0 0 0 5px rgba(255,255,255,.92);overflow:hidden;white-space:nowrap}
.p.n{padding-right:20px}.c{width:98px;height:98px;border-radius:50%;background:#fff;color:#8B3DEB;display:grid;place-items:center;font-size:74px;line-height:1}
.t{line-height:1;padding-bottom:4px}.s{position:absolute;top:-20px;bottom:-20px;width:90px;left:0;background:linear-gradient(90deg,transparent,rgba(255,255,255,.55),transparent)}
#cap{position:absolute;inset:0;display:none;align-items:center;justify-content:center;direction:rtl;font-size:84px;gap:0;white-space:nowrap}
#cap span{padding:10px 20px 16px;border-radius:60px;line-height:1.05;-webkit-text-stroke:13px #101010;paint-order:stroke fill;color:#fff}
#cap span.on{-webkit-text-stroke:0;background:linear-gradient(100deg,#7C3AED,#A855F7 60%,#C27BFF);box-shadow:0 8px 22px rgba(20,0,50,.45),inset 0 0 0 4px rgba(255,255,255,.92)}
</style><svg width=0 height=0 style="position:absolute">${tags.map((_, i) => `<filter id=f${i} x="-30%" width="160%" y="-20%" height="140%"><feGaussianBlur id=g${i} stdDeviation="0 0"/></filter>`).join('')}</svg>
${tags.map((t, i) => `<div class="p ${t.num ? 'n' : ''}" id=p${i} style="top:${t.y}px">${t.num ? `<div class=c id=c${i}>${t.num}</div>` : ''}<div class=t>${t.text}</div><div class=s id=s${i}></div></div>`).join('')}<div id=cap></div>`
const back = x => 1 + 2.1 * (x - 1) ** 3 + 1.1 * (x - 1) ** 2
function draw([tags, t, B]) {
  const back = eval(B); tags.forEach((g, i) => {
    const p = document.getElementById('p' + i), on = t >= g.a && t < g.b; p.style.visibility = on ? 'visible' : 'hidden'; if (!on) return
    const pos = u => { const i1 = Math.min(1, (u - g.a) / .42), o = Math.max(0, (u - (g.b - .24)) / .24); return g.side * (1 - back(Math.max(0, i1))) * 1050 - g.side * o ** 3 * 1100 }
    const x = pos(t), v = Math.abs(x - pos(t - 1 / 30)); p.style.transform = `translateX(${x}px) skewX(${Math.max(-14, Math.min(14, -(x - pos(t - 1 / 30)) / 14))}deg)`
    p.style.filter = v > 6 ? `url(#f${i})` : 'none'; document.getElementById('g' + i).setAttribute('stdDeviation', `${Math.min(26, v / 6)} 0`)
    if (g.num) {
      const u = t - g.a, o = Math.max(0, (t - (g.b - .16)) / .16), k = u < .55 ? 1 - Math.exp(-9 * u) * Math.cos(17 * u) : 1
      p.style.transform = `scale(${Math.max(0, k * (1 - o * o))}) rotate(${-7 * Math.exp(-8 * u) * Math.cos(15 * u)}deg)`; p.style.filter = 'none'
    }
    const c = document.getElementById('c' + i); if (c) { const k = Math.max(0, Math.min(1, (t - g.a - .22) / .3)); c.style.transform = `scale(${back(k)})` }
    document.getElementById('s' + i).style.transform = `translateX(${-200 + 1500 * Math.max(0, t - g.a - .5) / .55}px) skewX(-18deg)`
  })
}
;(async () => {
  fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true })
  const br = await chromium.launch(), N = Math.round(D * FPS), todo = []
  const blank = path.join(out, 'blank.png')
  for (let i = 0; i < N; i++) { const t = (i + .01) / FPS, f = path.join(out, String(i).padStart(5, '0') + '.png'); if (tags.some(g => t >= g.a && t < g.b)) todo.push([t, f]); else fs.symlinkSync(blank, f) }
  todo.push([-9, blank])
  await Promise.all([...Array(WORKERS)].map(async (_, w) => {
    const pg = await br.newPage({ viewport: { width: 1080, height: H } }); await pg.setContent(html); await pg.evaluate(() => document.fonts.ready)
    for (let i = w; i < todo.length; i += WORKERS) { await pg.evaluate(draw, [tags, todo[i][0], back.toString()]); await pg.screenshot({ path: todo[i][1], omitBackground: true }) }
  }))
  const pg = await br.newPage({ viewport: { width: 1080, height: 200 } }); await pg.setContent(html); await pg.evaluate(() => { document.fonts.ready; document.querySelectorAll('.p').forEach(e => e.remove()); document.getElementById('cap').style.display = 'flex' })
  await pg.screenshot({ path: path.join(out, 'cblank.png'), omitBackground: true })
  for (let i = 0; i < words.length; i++) {
    await pg.evaluate(async w => { const c = document.getElementById('cap'); c.style.zoom = 1; c.replaceChildren(...w.words.map((x, j) => { const e = document.createElement('span'); e.textContent = x; if (j === w.on) e.className = 'on'; return e })); await document.fonts.ready; const W = [...c.children].reduce((n, e) => n + e.offsetWidth, 0); c.style.fontSize = Math.min(84, 84 * 960 / W) + 'px' }, words[i])
    await pg.screenshot({ path: path.join(out, `w${i}.png`), omitBackground: true }); await pg.evaluate(() => { document.getElementById('cap').style.fontSize = '84px' })
  }
  for (let i = 0; i < N; i++) { const t = (i + .01) / FPS, k = words.findIndex(w => t >= w.a && t < w.b); fs.symlinkSync(path.join(out, k < 0 ? 'cblank.png' : `w${k}.png`), path.join(out, 'c' + String(i).padStart(5, '0') + '.png')) }
  await br.close(); console.log('title frames', todo.length)
})()
