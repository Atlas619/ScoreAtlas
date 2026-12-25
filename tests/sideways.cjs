// An iPhone held sideways: the page is as wide as the screen, a turn goes on by the lines that didn't show yet, Follow keeps the line that is played
// in view. Plays tests/output/perf/faster.wav (1.7 minutes): NODE_PATH="$(npm root -g)" node tests/sideways.cjs
const { chromium } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path'), { serve } = require('./serve.cjs');
const ROOT = path.resolve(__dirname, '..'), ORIGIN = `http://localhost:${process.env.PORT || 8765}`, PERF = path.join(__dirname, 'output/perf'), W = 874, H = 402;
(async () => {
  const server = await serve(ROOT), results = [], errors = [], check = (name, ok, extra = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra !== '' ? `  (${extra})` : ''}`); };
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'pt-side-')), { viewport: { width: W, height: H }, hasTouch: true, reducedMotion: 'reduce', userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X)',
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${path.join(PERF, 'faster.wav')}%noloop`] });
  await ctx.grantPermissions(['microphone'], { origin: ORIGIN }); const page = ctx.pages()[0] || await ctx.newPage(); page.on('pageerror', (e) => errors.push(e.message));
  const number = () => page.evaluate(() => document.querySelector('#pageNum').value), chip = () => page.isVisible('#zoomChip'), tap = async (x, y = 0.6) => { await page.touchscreen.tap(W * x, H * y); await page.waitForTimeout(350); };
  // where the page and its lines are on the screen: { left, right, top, bottom, lines: [[top, bottom] ...] }
  const look = () => page.evaluate(() => { const c = document.querySelector('.page canvas').getBoundingClientRect(), lines = []; for (const b of (window.pageTurner.layoutOnPage() || []).filter(Boolean)) if (!lines.some(([y]) => Math.abs(y - (c.top + b.y0 * c.height)) < 9)) lines.push([c.top + b.y0 * c.height, c.top + b.y1 * c.height]); return { left: c.left, right: c.right, top: c.top, bottom: c.bottom, lines: lines.sort((a, z) => a[0] - z[0]) }; });
  try {
    await page.goto(`${ORIGIN}/`); await page.waitForFunction(() => document.querySelector('#pageNum').value === '1 / 4'); await page.waitForTimeout(600);
    let a = await look(); check('the page is as wide as the screen, from its top', Math.abs(a.left) < 2 && Math.abs(a.right - W) < 2 && a.top > 40 && a.top < 80 && !(await chip()), JSON.stringify([a.left, a.right, a.top]));
    await tap(0.85); let b = await look(); check('a tap goes on, on the same page', b.top < a.top - 100 && await number() === '1 / 4', b.top - a.top);
    let n = 0; while (await number() === '1 / 4' && n++ < 6) await tap(0.85); b = await look(); check('after its end the next page, from its top', await number() === '2 / 4' && n < 6 && Math.abs(b.top - a.top) < 2, `${n} taps, ${b.top}`);
    await tap(0.1); b = await look(); check('back: the page before, at its end', await number() === '1 / 4' && b.bottom > H - 120 && b.bottom < H, b.bottom);
    await page.keyboard.press('PageDown'); await page.waitForTimeout(350); check('the pedal goes on too', await number() === '2 / 4');
    await page.setViewportSize({ width: H, height: W }); await page.waitForTimeout(700); b = await look(); check('held upright: the whole page', b.top > 0 && b.bottom < W && b.right - b.left <= H && !(await chip()) && await number() === '2 / 4', JSON.stringify([b.top, b.bottom]));
    await page.setViewportSize({ width: W, height: H }); await page.waitForTimeout(700); b = await look(); check('sideways again: wide again', Math.abs(b.right - W) < 2 && await number() === '2 / 4');
    await page.evaluate(() => { const s = document.querySelector('.stand'), at = (id, x, y, type) => s.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, bubbles: true, pointerType: 'touch', isPrimary: id === 1 })); at(1, 300, 200, 'pointerdown'); at(2, 600, 200, 'pointerdown'); at(1, 380, 200, 'pointermove'); at(2, 500, 200, 'pointermove'); at(1, 380, 200, 'pointerup'); at(2, 500, 200, 'pointerup'); });
    await page.waitForTimeout(700); b = await look(); check('two fingers make it smaller, and it stays so', b.right - b.left < 0.8 * W && await chip(), b.right - b.left); await page.click('#zoomChip'); await page.waitForTimeout(500); b = await look(); check('the zoom button brings the wide page back', Math.abs(b.right - W) < 2 && !(await chip()));
    /* ---- followed ---- */
    if (!fs.existsSync(path.join(PERF, 'faster.wav'))) throw new Error('tests/output/perf/faster.wav is missing (docs/testing.md)');
    await page.setInputFiles('#fileInput', path.join(__dirname, 'fixtures/aba_dc.pdf')); await page.waitForFunction(() => document.querySelector('#pageNum').value === '1 / 2'); await page.setInputFiles('#scoreInput', path.join(__dirname, 'fixtures/aba_dc.mxl'));
    await page.waitForFunction(() => /Sheet music: 16 measures/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 30000 }); await page.waitForTimeout(500);
    a = await look(); check('another piece starts at its top', a.top > 40 && a.top < 80, a.top); await tap(0.85); b = await look(); check('a tap brings the next line that didn’t show whole to the top', b.lines.some(([y]) => y > 40 && y < 90), JSON.stringify([a.lines.map((l) => Math.round(l[0])), b.lines.map((l) => Math.round(l[0]))]));
    await page.evaluate(() => { for (const k of ['--left', '--right']) document.documentElement.style.setProperty(k, '59px'); }); await page.setViewportSize({ width: W - 2, height: H }); await page.waitForTimeout(700); b = await look();
    check('a page without margins: no notes under the camera’s island', b.left > 57 && b.left < 63 && W - b.right > 57, JSON.stringify([b.left, b.right]));
    const T = JSON.parse(fs.readFileSync(path.join(PERF, 'faster.json'), 'utf8')), end = T.times[T.times.length - 1]; await page.click('#followBtn'); let seen = 0, all = 0, tops = new Set(), pages = new Set(); const missed = [];
    for (;;) { const s = await page.evaluate(() => { const m = document.querySelector('.measure-mark'), r = m && !m.hidden && m.getBoundingClientRect(); return { t: window.pageTurner.audioTime, r: r && [r.top, r.bottom], page: window.pageTurner.page }; }); if (s.t > end - 2) break; if (process.env.SHOTS && s.t > 5 && all % 45 === 0) await page.screenshot({ path: `${process.env.SHOTS}/f${all / 45}.png` }); if (s.r) { all++; const ok = s.r[0] >= 40 && s.r[1] <= H; if (ok) { seen++; tops.add(Math.round(s.r[0] / 20)); } else missed.push([s.t.toFixed(1), ...s.r.map(Math.round)].join(' ')); pages.add(s.page); } await page.waitForTimeout(200); }
    check('followed: the bar that is played is on the screen', all > 100 && seen >= 0.98 * all && pages.size === 2, `${seen} of ${all} looks${missed.length ? `; not: ${missed.slice(0, 6).join(', ')}` : ''}`);
    await page.screenshot({ path: path.join(__dirname, 'output/sideways.png') });
    check('no page errors', !errors.length, errors.join(' | '));
  } catch (e) { check('the test ran through', false, e.message.slice(0, 400)); }
  await ctx.close(); server.close(); const bad = results.filter((r) => !r).length; console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
})();
