// Animated event name + logo as transparent frames. usage: node title.cjs edit.json out_dir
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
(async () => {
  const T = JSON.parse(fs.readFileSync(process.argv[2])).title, out = process.argv[3], N = Math.round(T.end * 30), W = 3; fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  await Promise.all([...Array(W).keys()].map(async w => {
    const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
    await p.goto('file://' + path.join(__dirname, 'title.html')); await p.evaluate(t => { setup(t); draw(0) }, T); await p.evaluate(() => Promise.all([document.fonts.load('900 100px H'), document.getElementById('g').decode()]));
    for (let i = w; i < N; i += W) { await p.evaluate(t => draw(t), i / 30); await p.screenshot({ path: `${out}/${String(i).padStart(4, '0')}.png`, omitBackground: true }); }
  })); await b.close();
})();
