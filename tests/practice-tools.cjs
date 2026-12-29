// Practice tools in a real browser (about a minute): adding a PDF with its sheet music in one go, the Practice menu (hands,
// hear the music, trouble spots from a practice history, the metronome), the journal's notes over time, editing pages
// (markings move along, sheet music is matched again) and sharing a setlist with its music.
//   NODE_PATH="$(npm root -g)" node tests/practice-tools.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { serve } = require('./serve.cjs');

const ROOT = path.resolve(__dirname, '..');
const ORIGIN = `http://localhost:${process.env.PORT || 8765}`;

(async () => {
  const server = await serve(ROOT);
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'pt-t16-')), { reducedMotion: 'reduce', viewport: { width: 820, height: 1180 }, acceptDownloads: true });
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.abort());
  await ctx.route('https://fonts.gstatic.com/**', (r) => r.abort());
  const page = ctx.pages()[0] || (await ctx.newPage());
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const results = [];
  const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  (' + extra + ')' : ''}`);
  const pt = (fn, arg) => page.evaluate(fn, arg);
  const menu = async () => { if (await page.isHidden('#practiceMenu')) await page.click('#practiceBtn'); };
  fs.mkdirSync(path.join(__dirname, 'output'), { recursive: true });

  await page.goto(`${ORIGIN}/`);
  await page.waitForFunction(() => document.querySelector('#pageNum').value === '1 / 4');

  // ---------- Practice tools wait for sheet music ----------
  await page.click('#practiceBtn');
  check('without sheet music, loops and hearing the music are off', await page.isDisabled('#loopBtn') && await page.isDisabled('#hearBtn') && await page.isVisible('#practiceNote'));
  await page.keyboard.press('Escape');

  // ---------- A PDF and its sheet music in one go ----------
  await page.setInputFiles('#fileInput', [path.join(__dirname, 'fixtures/aba_dc.pdf'), path.join(__dirname, 'fixtures/aba_dc.mxl')]);
  const paired = await page.waitForFunction(() => /Sheet music: 16 measures/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 30000 }).then(() => true, () => false);
  check('a PDF and its sheet music added together are paired', paired && (await page.textContent('#pageNum')) === '1 / 2');
  await page.click('#libraryBtn');
  await page.waitForSelector('.lib-piece', { timeout: 5000 }).catch(() => {});
  check('the piece is in the library', (await page.$$('.lib-piece[data-piece="aba_dc"]')).length === 1, `${(await page.$$('.lib-piece')).length} pieces`);
  await page.keyboard.press('Escape');

  // ---------- Hands ----------
  await menu();
  await page.click('#handsChoice [data-hand=left]');
  await page.waitForFunction(() => window.pageTurner.hands === 'left' && /Left hand only/.test(document.querySelector('#toast').textContent), null, { timeout: 15000 }).catch(() => {});
  check('left hand only', (await pt(() => window.pageTurner.hands)) === 'left');
  await menu();
  check('the Practice button shows something is on', await page.isVisible('#practiceDot'));

  // ---------- Hear the music ----------
  await page.click('#hearBtn');
  await page.waitForFunction(() => window.pageTurner.hearing, null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const h = await pt(() => window.pageTurner.hearing);
  check('hear the music plays with the bar highlighted', !!h && await page.isVisible('#hearBar') && await page.$eval('.measure-mark', (e) => !e.hidden), `${await page.textContent('#hearWhat')}, ${await page.textContent('#hearTime')}`);
  await page.screenshot({ path: path.join(__dirname, 'output/hear.png') });
  await page.$eval('#hearSpeed', (e) => { e.value = '1.5'; e.dispatchEvent(new Event('input')); e.dispatchEvent(new Event('change')); });
  await page.waitForFunction(() => window.pageTurner.hearing && window.pageTurner.hearing.speed === 1.5, null, { timeout: 15000 }).catch(() => {});
  check('a new speed carries on from the bar playing', (await pt(() => window.pageTurner.hearing && window.pageTurner.hearing.speed)) === 1.5);
  await page.click('#hearClose');
  check('Done stops the music', !(await pt(() => window.pageTurner.hearing)) && (await pt(() => window.pageTurner.mode)) === 'idle');
  await menu();
  await page.click('#handsChoice [data-hand=both]');

  // ---------- Trouble spots, from a practice history ----------
  const key = await pt(() => window.pageTurner.key);
  await pt(async (key) => {
    const store = await import('./store.js');
    const day = 86400000, now = Date.now();
    await store.saveLesson(`${key}|practice`, { sessions: [
      { date: now - day, seconds: 300, plays: [[5, 3]], hesitations: [[5, 2], [6, 1]], tempo: [[3, 90], [4, 92], [5, 60], [6, 91], [7, 90]], notes: { checked: 120, missed: 10, wrong: 2, byMeasure: [[5, 4, 8], [12, 2, 8]] } },
      { date: now, seconds: 240, plays: [[5, 4]], hesitations: [[5, 1]], tempo: [[3, 95], [4, 96], [5, 70], [6, 94]], notes: { checked: 120, missed: 4, wrong: 1, byMeasure: [[5, 2, 8], [12, 0, 8]] } },
    ] });
  }, key);
  await menu();
  await page.click('#troubleBtn');
  await page.waitForSelector('.trouble-go', { timeout: 5000 }).catch(() => {});
  const spots = await page.$$eval('.trouble-go b', (x) => x.map((b) => b.textContent));
  check('trouble spots list the worst bars first', spots.length >= 2 && /Bars 5–7/.test(spots[0]), spots.join(' | '));
  await page.screenshot({ path: path.join(__dirname, 'output/trouble.png') });
  await page.click('.trouble-go');
  const lp = await pt(() => window.pageTurner.loop);
  check('practicing a spot loops it with the metronome and the tempo ladder', lp && lp.from === 4 && lp.to === 6 && await page.isVisible('#metroBar') && await page.isChecked('#ladderOn'), `loop ${JSON.stringify(lp)}, tempo ${await page.inputValue('#metroTempo')}`);
  await page.click('#metroClose');
  await menu();
  // ... and another piece opened with the loop on: the loop stays behind (it held the new piece's page turns, and one without sheet music didn't open)
  const said = []; await page.exposeFunction('__said', (t) => said.push(t)); await page.evaluate(() => new MutationObserver(() => window.__said(document.querySelector('#toast').textContent)).observe(document.querySelector('#toast'), { childList: true }));
  await page.keyboard.press('Escape'); const mine = await page.evaluate(() => window.pageTurner.key);
  await page.setInputFiles('#fileInput', path.join(__dirname, 'fixtures/scan-test.pdf')); await page.waitForFunction((k) => window.pageTurner.key !== k, mine); await page.waitForTimeout(1200);
  check('a loop ends when another piece is opened', (await page.evaluate(() => window.pageTurner.loop)) === null && !said.some((t) => /Couldn/.test(t)), said.join(' | ') || JSON.stringify(await page.evaluate(() => window.pageTurner.loop)));
  await page.click('#libraryBtn'); await page.click('.lib-piece[data-piece="aba_dc"] .lib-name'); await page.waitForFunction((k) => window.pageTurner.key === k, mine); await page.waitForTimeout(800);

  // ---------- Notes over time in the journal ----------
  await menu();
  await page.click('#historyBtn');
  await page.click('#historyTabs [data-tab=journal]');
  await page.waitForFunction(() => /Notes over time/.test(document.querySelector('#journalBody').textContent), null, { timeout: 5000 }).catch(() => {});
  const jt = await page.textContent('#journalBody');
  check('the journal shows notes over time', /10\.0 in 100 notes in your first check, 4\.2 in your latest/.test(jt) && /Fixed: bar 13/.test(jt), (jt.match(/Missed or wrong[^.]*\./) || [''])[0]);
  await page.keyboard.press('Escape');

  // ---------- Edit pages: swap the two pages; markings move along; sheet music matched again ----------
  await page.click('#markBtn');
  await page.click('[data-tool="stamp"]');
  await page.click('#stampRow [data-stamp="ff"]');
  const unit = await page.$eval('#sheet .page canvas', (c) => { const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  await page.mouse.click(unit.x + unit.w * 0.5, unit.y + unit.h * 0.5);
  await page.click('#markDone');
  await page.waitForTimeout(600);
  if (await page.isHidden('#card')) await page.click('#helpBtn');
  await page.click('#editPagesBtn');
  await page.waitForFunction(() => document.querySelectorAll('.pe-page img').length === 2, null, { timeout: 10000 }).catch(() => {});
  check('edit pages shows every page', (await page.$$('.pe-page')).length === 2);
  const order = () => page.$$eval('.pe-label', (l) => l.map((x) => (x.textContent.match(/was p\. (\d+)/) || x.textContent.match(/Page (\d+)/))[1]).join(' '));
  const mid = async (n) => { const b = await (await page.$(`.pe-page:nth-child(${n})`)).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  check('no tools while no page is chosen', await page.isHidden('.pe-tools'));
  const [x1, y1] = await mid(1), [x2, y2] = await mid(2);
  await page.mouse.move(x1, y1);
  await page.mouse.down();
  await page.mouse.move(x2, y2, { steps: 8 });
  await page.mouse.up();
  check('a page dragged with the mouse lands where it is dropped', (await order()) === '2 1', await order());
  check('... and dragging does not choose it', (await page.$$('.pe-page[aria-pressed="true"]')).length === 0);
  const cdp = await page.context().newCDPSession(page), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await touch('touchStart', x1, y1);
  await page.waitForTimeout(400);
  await touch('touchMove', (x1 + x2) / 2, y1);
  await touch('touchMove', x2, y2);
  await touch('touchEnd');
  check('a page held with a finger can be dragged back', (await order()) === '1 2', await order());
  await page.waitForTimeout(350);
  await touch('touchStart', x2, y2);
  await page.waitForTimeout(400);
  await touch('touchEnd');
  check('a slow tap chooses the page', (await page.getAttribute('.pe-page:nth-child(2)', 'aria-pressed')) === 'true' && (await order()) === '1 2');
  await page.waitForTimeout(350);
  await page.click('.pe-page:nth-child(2)');
  check('... and a tap lets it go', await page.isHidden('.pe-tools'));
  await page.click('.pe-page:nth-child(2)');
  check('a tap chooses a page and shows what can be done with it', (await page.isVisible('.pe-tools')) && /1 chosen/.test(await page.textContent('.pe-info')));
  await page.click('.pe-tools [data-do="out"]');
  check('Take out', /1 page \(1 taken out\)/.test(await page.textContent('.pe-info')), await page.textContent('.pe-info'));
  await page.click('.pe-page:nth-child(2)');
  check('... then the button says Put back', /Put back/.test(await page.textContent('.pe-tools')));
  await page.click('.pe-tools [data-do="out"]');
  await page.click('.pe-page:nth-child(2)');
  await page.click('.pe-tools [aria-label="Move earlier"]');
  await page.click('.pe-save');
  const rebuilt = await page.waitForFunction(() => /Saved: 2 pages/.test(document.querySelector('#toast').textContent), null, { timeout: 30000 }).then(() => true, () => false);
  const moved = await pt(() => window.pageTurner.marks().pages);
  check('after saving, the stamp moved with its page (now page 2)', rebuilt && moved[2] && moved[2].some((s) => s.k === 'ff') && !(moved[1] || []).length, JSON.stringify(Object.keys(moved)));
  check('the sheet music was matched to the new pages', /Sheet music: 16 measures/.test(await page.textContent('#lessonInfo')));
  await page.click('#libraryBtn');
  await page.waitForSelector('.lib-piece', { timeout: 5000 }).catch(() => {});
  check('the edited piece replaced the old one in the library', (await page.$$('.lib-piece')).length === 2, `${(await page.$$('.lib-piece')).length} pieces with the one added above`);

  // ---------- Share a setlist ----------
  await page.click('.lib-tab[data-tab=setlists]');
  await page.click('text=New setlist');
  await page.fill('.lib-setname', 'Choir Sunday');
  await page.click('button[aria-label="Add aba_dc"]');
  await page.click('.lib-row >> text=Done');
  const dl = page.waitForEvent('download', { timeout: 15000 }).catch(() => null);
  await page.click('.lib-list li >> text=Share');
  const file = await dl;
  let size = 0;
  if (file) { const p = await file.path(); size = p ? fs.statSync(p).size : 0; }
  check('a setlist is shared as one file with its music', !!file && /\.scoreatlas$/.test(file.suggestedFilename()) && size > 10000, file ? `${file.suggestedFilename()}, ${size} bytes` : 'no file');

  check('no page errors', errors.length === 0, errors.join(' | '));
  console.log(results.join('\n'));
  await ctx.close();
  server.close();
  process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
})();
