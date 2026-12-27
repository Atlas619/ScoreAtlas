// The controls step aside while the music is played or read, and come back with a tap in the middle of the page.
const { chromium } = require('playwright');
const path = require('path'), { serve } = require('./serve.cjs');
let failed = 0;
const check = (n, ok, d = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${n}${d ? ` (${d})` : ''}`); if (!ok) failed++; };
(async () => {
  const server = await serve(path.join(__dirname, '..'));
  const b = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const page = await b.newPage({ viewport: { width: 834, height: 1194 }, permissions: ['microphone'], hasTouch: true });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => { localStorage.setItem('pt-test-quiet', '1'); localStorage.setItem('pt-test-sample', '1'); });
  await page.goto(`http://localhost:${process.env.PORT || 8765}/`);
  await page.waitForFunction(() => /\d \/ \d/.test(document.querySelector('#pageNum').value));
  await page.waitForFunction(() => /Sheet music: 64 measures/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 60000 });
  if (await page.isVisible('#tour')) await page.click('#tourNext');
  const now = () => page.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(), p = r('.sheet .page'), t = r('.rail'), f = r('#player'); return { quiet: window.pageTurner.quiet, page: window.pageTurner.page, w: Math.round(p.width), clear: p.top >= t.bottom - 1 && p.bottom <= f.top + 1 }; });
  const tap = async (x) => { await page.touchscreen.tap(x, 600); await page.waitForTimeout(600); };
  await page.waitForTimeout(600);
  const start = await now();
  check('at the start the controls show, and cover none of the page', !start.quiet && start.clear, JSON.stringify(start));
  await tap(740);
  const read = await now();
  check('a tap on the right turns the page, the controls leave and the page grows', read.quiet && read.page === 2 && read.w > start.w, JSON.stringify(read));
  await tap(417);
  check('a tap in the middle brings them back, the page stays', !(await now()).quiet && (await now()).page === 2);
  await page.click('#viewBtn'); await tap(300);
  check('a tap beside an open menu closes it and nothing else', (await page.isHidden('#viewMenu')) && (await now()).page === 2 && !(await now()).quiet);
  await page.click('#followBtn');
  check('while following they leave by themselves', await page.waitForFunction(() => window.pageTurner.quiet, null, { timeout: 15000 }).then(() => true, () => false));
  check('... but Stop stays in reach', await page.isVisible('#followBtn'));
  // the player folds into its corner and unfolds, also when tapped again on the way; unfolded, it is clear of the page
  const foot = () => page.evaluate(() => { const p = document.querySelector('#player').getBoundingClientRect(), c = document.querySelector('.sheet > .page').getBoundingClientRect(); return [Math.round(p.left), Math.round(p.width), Math.round(p.top - c.bottom)]; });
  await page.waitForTimeout(700); const folded = await foot();
  await page.mouse.click(417, 600); await page.waitForTimeout(130); await page.mouse.click(417, 600);
  const going = await foot(); await page.waitForTimeout(800); const back = await foot();
  check('tapped twice quickly: the player is on its way back, then in its corner', going[1] > folded[1] && Math.abs(back[0] - folded[0]) < 3, `${folded} / ${going} / ${back}`);
  await tap(417); await page.waitForTimeout(800); const open = await foot();
  check('unfolded, it covers none of the page', open[2] >= 6 && open[1] > folded[1], open.join());
  await page.click('#followBtn'); await page.waitForTimeout(500);
  // a panel left open when Follow starts goes away, and the controls after it
  await page.click('#helpBtn'); await page.evaluate(() => document.querySelector('#followBtn').click());
  check('Follow closes an open panel', await page.waitForFunction(() => getComputedStyle(document.querySelector('#card')).display === 'none', null, { timeout: 1000 }).then(() => true, () => false)); // (it takes a moment to go)
  // a finger on the page dots keeps them there
  await page.waitForTimeout(500);
  const dots = await page.locator('.pager-track').boundingBox();
  await page.mouse.move(dots.x + 5, dots.y + dots.height / 2); await page.mouse.down(); await page.mouse.move(dots.x + dots.width * 0.4, dots.y + dots.height / 2, { steps: 4 });
  await page.waitForTimeout(3200);
  check('sliding along the page dots keeps the controls', !(await now()).quiet);
  await page.mouse.up(); await page.waitForTimeout(300);
  check('... and goes to the page under the finger', (await now()).page === 2, String((await now()).page));
  await page.waitForFunction(() => window.pageTurner.quiet, null, { timeout: 15000 });
  await page.click('#followBtn'); await page.waitForTimeout(500);
  check('Stop brings them back', !(await now()).quiet);
  await page.click('#viewBtn'); await page.check('#keepToggle'); await page.keyboard.press('Escape'); await tap(740);
  check('with "Keep controls on screen" they stay', !(await now()).quiet && (await now()).page === 3);
  await page.click('#viewBtn'); await page.uncheck('#keepToggle'); await page.keyboard.press('Escape');
  // marking: the page stays put when the fingers open, and Done brings the controls back, also after zooming in
  await page.click('#markBtn'); await page.waitForTimeout(600);
  const at = () => page.evaluate(() => { const p = document.querySelector('.sheet .page').getBoundingClientRect(), f = document.querySelector('#markBar'); return { top: Math.round(p.top), bar: Math.round(f.getBoundingClientRect().bottom), rows: new Set([...document.querySelectorAll('#markBar .tools, #markBar .mark-opts, #markBar .mark-end')].map((e) => Math.round(e.getBoundingClientRect().top / 20))).size }; });
  const pen = await at(); await page.click('[data-tool="finger"]'); await page.waitForTimeout(600); const finger = await at();
  check('Fingering keeps the tools in one row and the page where it was', finger.rows === 1 && finger.top === pen.top, JSON.stringify({ pen, finger }));
  await page.mouse.move(417, 600); await page.keyboard.down('Control'); await page.mouse.wheel(0, -300); await page.keyboard.up('Control'); await page.waitForTimeout(300);
  check('zoomed in while marking', await page.isVisible('#zoomChip'));
  await page.click('#zoomChip'); await page.click('#markDone'); await page.waitForTimeout(500);
  check('Done brings the controls back', !(await now()).quiet && (await page.isVisible('#followBtn')));
  // messages show over the library
  await page.click('#libraryBtn'); await page.evaluate(() => { const t = document.querySelector('#toast'); t.textContent = 'Hello'; t.hidden = false; });
  check('a message shows over the library', await page.evaluate(() => { const t = document.querySelector('#toast'), r = t.getBoundingClientRect(); t.style.pointerEvents = 'auto'; const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); t.style.pointerEvents = ''; return top === t; }));
  // an open menu in the library stays open while a reading's progress is drawn
  await page.click('.lib-more'); await page.evaluate(() => window.pageTurner.library.update()); await page.waitForTimeout(200);
  check('a piece\'s menu stays open while the library is drawn again', await page.isVisible('.lib-menu'));
  // an iPhone set to silent: the page says that it plays music, and leaves the choice to the system while it listens. An iPad's page says nothing
  for (const [device, idle] of [['iPhone; CPU iPhone OS 18_5', 'playback'], ['iPad; CPU OS 18_5', 'auto']]) {
    const other = await b.newPage({ viewport: { width: 402, height: 874 }, permissions: ['microphone'], userAgent: `Mozilla/5.0 (${device} like Mac OS X)` }); other.on('pageerror', (e) => errors.push(e.message));
    await other.addInitScript(() => { localStorage.setItem('pt-test-sample', '1'); Object.defineProperty(navigator, 'audioSession', { value: { type: 'auto' } }); }); await other.goto(`http://localhost:${process.env.PORT || 8765}/`); await other.waitForFunction(() => /Sheet music: 64 measures/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 60000 });
    const type = () => other.evaluate(() => navigator.audioSession.type), seen = [await type()]; if (await other.isVisible('#tour')) await other.click('#tourNext');
    await other.click('#followBtn'); await other.waitForFunction(() => window.pageTurner.mode === 'follow', null, { timeout: 15000 }).catch(() => {}); await other.waitForTimeout(800); seen.push(await type());
    await other.click('#followBtn'); await other.waitForTimeout(800); seen.push(await type());
    await other.click('#libraryBtn'); await other.click('.lib-scan'); await other.waitForSelector('.scanner:not([hidden])'); seen.push(await type()); await other.keyboard.press('Escape'); await other.waitForSelector('.scanner', { state: 'hidden' }); seen.push(await type());
    check(`${device.slice(0, 6)}: how its sound is announced (at rest, listening, after, in the scanner, after)`, seen.join() === [idle, 'auto', idle, idle === 'auto' ? 'auto' : 'ambient', idle].join(), seen.join()); await other.close();
  }
  check('no page errors', !errors.length, errors.join('; '));
  await b.close(); server.close(); process.exit(failed ? 1 : 0);
})();
