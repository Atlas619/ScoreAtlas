// The web app as the App Store app runs it: from native/www (what `npm run build` in native/ copies), with a stand-in
// for Capacitor and for the app's message handler. Checks that every file is there, nothing is fetched from elsewhere,
// the app tells the native side it's ready, files handed over by the app open, and web-only help is hidden.
//   (cd native && npm run build) then NODE_PATH="$(npm root -g)" node tests/native-sim.cjs
const { chromium } = require('playwright');
const path = require('path');
const { serve } = require('./serve.cjs');

const WWW = path.resolve(__dirname, '../native/www');
const ORIGIN = `http://localhost:${process.env.PORT || 8765}`;

(async () => {
  const server = await serve(WWW);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1180, height: 820 } });
  const errors = [], outside = [], missing = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => { if (!r.url().startsWith(ORIGIN) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) outside.push(r.url()); });
  page.on('response', (r) => { if (r.status() >= 400) missing.push(`${r.status()} ${r.url()}`); });
  await page.addInitScript(() => {
    window.__native = [];
    window.Capacitor = { isNativePlatform: () => true, convertFileSrc: (u) => u };
    window.webkit = { messageHandlers: { scoreAtlas: { postMessage: (m) => window.__native.push(m) } } };
    try { localStorage.setItem('pt-test-sample', '1'); } catch {} // a first launch: the sample with its sheet music
  });
  const results = [];
  const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  (' + extra + ')' : ''}`);
  await page.goto(`${ORIGIN}/`);
  await page.waitForFunction(() => /\d+ \/ \d+/.test(document.querySelector('#pageNum').value), null, { timeout: 15000 });
  const ready = await page.waitForFunction(() => /Sheet music: 64 measures on 4 pages/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 60000 }).then(() => true, () => false);
  check('first launch: the sample has its sheet music, ready to follow', ready && (await page.getAttribute('#followBtn', 'data-ready')) === 'true', await page.textContent('#lessonInfo'));
  await page.click('#libraryBtn');
  await page.waitForSelector('.lib-piece', { timeout: 5000 }).catch(() => {});
  check('... and it is in the library', (await page.$$('.lib-piece[data-piece="Sample: Warm-ups"]')).length === 1, (await page.$$eval('.lib-piece', (x) => x.map((e) => e.dataset.piece))).join(', '));
  await page.keyboard.press('Escape');
  const msgs = await page.evaluate(() => window.__native);
  check('the app opens from the copied files (sample piece)', (await page.textContent('#pageNum')) === '1 / 4');
  check('it tells the app it is ready, and asks to keep the screen on', msgs.some((m) => m.ready) && msgs.some((m) => m.keepAwake === true), JSON.stringify(msgs));
  check('the typefaces are built in', await page.evaluate(async () => { await document.fonts.ready; return document.fonts.check('16px "Atkinson Hyperlegible"') && [...document.fonts].some((f) => f.family.includes('Fraunces') && f.status === 'loaded'); }));
  // ScoreAtlasDev's own updates (DevUpdate in SceneDelegate.swift tells the page; the page says when to start again with one)
  const uses = () => page.evaluate(() => window.__native.filter((m) => m.dev === 'use').length);
  const tell = (st) => page.evaluate((st) => window.scoreAtlasDev({ checking: false, running: null, builtIn: 58, problem: null, next: null, failed: 0, ...st }), st);
  const one = { number: 1, date: 'December 22', notes: ['Badly read bars are learned.', 'Second note'] };
  check('no updates part unless the app speaks of them', await page.evaluate(() => document.getElementById('devGroup').hidden));
  await tell({ checking: true });
  check('it says what runs', /what Xcode built in \(web app 58\)\. Looking for updates/.test(await page.textContent('#devStatus')));
  await tell({ next: one });
  check('nothing touched yet: the update is used at once', (await uses()) === 1);
  await page.keyboard.press('ArrowRight'); // the pedal
  await tell({ next: one });
  check('after a touch or the pedal it waits and says so', (await uses()) === 1 && /Update 1 of December 22 is ready/.test(await page.textContent('#devStatus')) && (await page.$$('#devNotes li')).length === 2 && /ready/.test(await page.textContent('#toast')));
  await page.evaluate(() => document.getElementById('devUse').click());
  check('... and is used when asked', (await uses()) === 2);
  await tell({ running: one });
  check('nothing to use when it runs the newest', (await uses()) === 2 && /runs update 1 of December 22\. It is the newest/.test(await page.textContent('#devStatus')) && await page.evaluate(() => document.getElementById('devUse').hidden));
  // a file sent to ScoreAtlas (the app passes where it copied it)
  const ok = await page.evaluate((u) => window.scoreAtlasOpen(u, 'aba_dc.pdf'), `${ORIGIN}/samples/warm-ups.pdf`);
  await page.waitForTimeout(1500);
  check('a file handed over by the app opens', ok === true);
  check('no Testing settings unless the Xcode build turns them on', await page.evaluate(() => document.getElementById('testGroup').hidden && typeof window.scoreAtlasTester === 'function' && !window.pageTurner.tester.on));
  check('the help hides website-only instructions', await page.evaluate(() => getComputedStyle(document.querySelector('#helpPanel details.web-only')).display === 'none' && getComputedStyle(document.querySelector('#helpPanel li.app-only')).display !== 'none'));
  // the heavier parts load too
  await page.evaluate(async () => { await import('./pitch.js'); await import('./pages.js'); await import('./vendor/pdf-lib/pdf-lib.esm.min.js'); });
  check('no file is missing', missing.length === 0, missing.join(' | '));
  check('nothing is fetched from the internet', outside.length === 0, outside.join(' | '));
  check('no page errors', errors.length === 0, errors.join(' | '));
  console.log(results.join('\n'));
  await browser.close();
  server.close();
  process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
})();
