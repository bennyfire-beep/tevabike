// Transparent 1080x1920 caption plates: white Heebo, purple outline, one line, lower third.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const W = process.argv[2], root = path.join(__dirname, '../..');
const b64 = p => fs.readFileSync(path.join(root, p)).toString('base64');
const { captions } = JSON.parse(fs.readFileSync(W + '/plan.json'));
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  const font = s => b64(`videos/chain-stuck-short/assets/fonts/heebo-${s}-wght-normal.woff2`);
  await p.setContent(`<style>
  @font-face{font-family:H;font-weight:100 900;src:url(data:font/woff2;base64,${font('hebrew')});unicode-range:U+0590-05FF}
  @font-face{font-family:H;font-weight:100 900;src:url(data:font/woff2;base64,${font('latin')});unicode-range:U+0020-007F}
  body{margin:0;width:1080px;height:1920px;background:transparent;position:relative}
  #c{position:absolute;left:0;right:0;top:1375px;text-align:center;direction:rtl;white-space:nowrap;font:900 98px/1.2 H;color:#fff;
    -webkit-text-stroke:22px #B73394;paint-order:stroke fill;stroke-linejoin:round;filter:drop-shadow(0 6px 10px rgba(0,0,0,.55))}
  #l{position:absolute;top:230px;left:50%;transform:translateX(-50%);width:480px;filter:drop-shadow(0 4px 14px rgba(0,0,0,.5))}
  </style><div id=c></div><img id=l hidden src="data:image/png;base64,${b64('public/logo.png')}">`);
  await p.evaluate(() => Promise.all([document.fonts.load('900 98px H', 'א'), document.fonts.load('900 98px H', 'F')]));
  for (let i = 0; i < captions.length; i++) {
    const w = await p.evaluate(t => { const c = document.getElementById('c'); c.textContent = t; c.style.fontSize = '98px';
      const r = document.createRange(); r.selectNodeContents(c); let w = r.getBoundingClientRect().width;
      if (w > 900) { c.style.fontSize = 98 * 900 / w + 'px'; w = 900 } return w }, captions[i][0]);
    await p.screenshot({ path: `${W}/cap${i}.png`, omitBackground: true });
  }
  await p.evaluate(() => { document.getElementById('c').textContent = ''; document.getElementById('l').hidden = false });
  await p.screenshot({ path: W + '/logo.png', omitBackground: true });
  await b.close();
})();
