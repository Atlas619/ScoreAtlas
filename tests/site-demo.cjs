// The website's moving page: it follows the performance silently, a tapped bar is gone to (and the page turned), and the
// sound can be switched on and off. NODE_PATH="$(npm root -g)" node tests/site-demo.cjs
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const { serve } = require('./serve.cjs');
const ROOT = path.resolve(__dirname, '..'), PORT = +process.env.PORT || 8769;
let bad = 0;
const check = (name, ok, more = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${more ? `  (${more})` : ''}`); if (!ok) bad++; };
(async () => {
  const html = fs.readFileSync(path.join(ROOT, 'site/index.html'), 'utf8'), data = (n) => JSON.parse(html.match(new RegExp(`const ${n} = (.*?);`))[1]);
  const BARS = data('BARS'), LINE = data('LINE');
  check('every bar shown is on the page shown', LINE.every(([, p, b]) => b < 0 || BARS[b][0] === p), `${LINE.length} moments, ${BARS.length} bars`);
  check('the times only go forward', LINE.every(([t], i) => !i || t > LINE[i - 1][0]));
  const server = await serve(ROOT, PORT), browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // (this Chromium can't play AAC, so the sound is silence as WAV: enough to see it start and stop)
  const wav = Buffer.alloc(44 + 16000 * 200); wav.write('RIFF', 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(wav.length - 44, 40);
  let asked = 0;
  await page.route('**/etude.m4a', (r) => { asked++; const m = /bytes=(\d+)-(\d*)/.exec(r.request().headers().range || 'bytes=0-'), a = +m[1], z = m[2] ? +m[2] : wav.length - 1; r.fulfill({ status: 206, headers: { 'content-type': 'audio/wav', 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${z}/${wav.length}` }, body: wav.subarray(a, z + 1) }); });
  await page.goto(`http://localhost:${PORT}/site/index.html`);
  const bar = () => page.$eval('.now', (x) => +x.textContent.slice(4)), front = () => page.$$eval('.sheet', (s) => s.findIndex((x) => !x.matches('.before, .after')) + 1);
  const tap = async (k) => { const [, x, y, w, h] = BARS[k], r = await (await page.$('.sheet:not(.before):not(.after) img')).boundingBox(); await page.mouse.click(r.x + r.width * (x + w / 2) / 1000, r.y + r.height * (y + h / 2) / 1000); };
  await page.waitForFunction(() => +document.querySelector('.now').textContent.slice(4) >= 3, null, { timeout: 15000 });
  await page.waitForTimeout(1200);
  // up close: the bar being played is in the middle of the picture, large; then back to the whole iPad
  const seen = () => page.evaluate(() => { const h = document.querySelector('.here').getBoundingClientRect(), i = document.querySelector('.ipad').getBoundingClientRect(); return { x: h.left + h.width / 2, w: h.width, top: h.top, bottom: h.bottom, ipad: [i.left, i.top, i.right, i.bottom] }; });
  const near = await seen();
  check('the opening is close to the bar being played', near.w > 200 && near.x > 200 && near.x < 1080 && near.top > 300 && near.bottom < 900, JSON.stringify(near));
  await page.evaluate(() => { const d = document.getElementById('demo'); scrollTo({ top: d.offsetHeight - innerHeight - 5, behavior: 'instant' }); });
  await page.waitForTimeout(900);
  const [l, t, rr, b] = (await seen()).ipad;
  check('scrolled on, the whole iPad is in view', l > 500 && t >= 60 && rr <= 1280 && b <= 900, [l, t, rr, b].map(Math.round).join(' '));
  await tap(0);
  check('the very first bar can be tapped', (await page.textContent('.now')) === 'Listening' && (await page.isHidden('.here')));
  check('it moves along by itself, without a sound', asked === 0);
  const last = BARS.filter((b) => b[0] === 0).length - 1;
  await tap(last);
  check('a tapped bar is gone to', (await bar()) === last + 1, `bar ${await bar()}`);
  await page.waitForFunction(() => document.querySelectorAll('.sheet')[0].matches('.before'), null, { timeout: 6000 }).catch(() => {});
  check('then the page turns', (await front()) === 2);
  await page.click('.listen');
  await page.waitForTimeout(1200);
  check('Hear it plays the sound from the same place', asked > 0 && (await page.textContent('.listen')).trim() === 'Sound off' && (await bar()) >= last + 1 && (await bar()) <= last + 3, `bar ${await bar()}`);
  await page.click('.pause');
  const b0 = await bar(); await page.waitForTimeout(2500);
  check('Pause holds the place', (await bar()) === b0 && (await page.textContent('.pause')) === 'Play');
  await page.click('.listen');
  check('Sound off', (await page.textContent('.listen')).trim() === 'Hear it');
  await page.click('.pause');
  await tap(BARS.findIndex((b) => b[0] === 1)); // (the first bar of the page shown)
  await page.waitForTimeout(200);
  check('the first bar of a page can be tapped', (await bar()) === last + 2, `bar ${await bar()}`);
  await page.unroute('**/etude.m4a'); await page.route('**/etude.m4a', (r) => r.abort());
  await page.click('.listen'); await page.waitForTimeout(600);
  const b1 = await bar(); await page.waitForTimeout(2600);
  check('without the sound file the page goes on silently', (await page.textContent('.listen')).trim() === 'Hear it' && (await page.textContent('.pause')) === 'Pause' && (await bar()) > b1);
  check('no page errors', !errors.length, errors.join(' | '));
  await page.locator('.both input').fill('80');
  check('the divider between light and dark pages moves', (await page.evaluate(() => getComputedStyle(document.querySelector('.day')).clipPath)) !== 'none' && (await page.evaluate(() => document.querySelector('.both').style.getPropertyValue('--v'))) === '0.8');
  const calm = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
  await calm.goto(`http://localhost:${PORT}/site/index.html`); await calm.waitForTimeout(600);
  check('with reduced motion there is no camera, and the page rests until Play', await calm.evaluate(() => !document.querySelector('.live') && !document.querySelector('.here').hidden && document.querySelector('.pause').textContent === 'Play'));
  await browser.close(); server.close();
  console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
})();
