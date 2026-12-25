// Mark mode: the toolbar moves out of the way. Drag its handle to the top, bottom, left or right of the music (it snaps
// there and stays after a reload), tap the handle for the next side, and it slides aside while a stroke comes near it.
//   NODE_PATH="$(npm root -g)" node tests/mark-dock.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { serve } = require('./serve.cjs');

const ROOT = path.resolve(__dirname, '..');
const ORIGIN = `http://localhost:${process.env.PORT || 8765}`;

(async () => {
  const server = await serve(ROOT);
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'pt-md-')), { viewport: { width: 820, height: 1180 } });
  const page = ctx.pages()[0] || (await ctx.newPage());
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const results = [];
  const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  (' + extra + ')' : ''}`);
  const bar = () => page.$eval('#markBar', (b) => { const r = b.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, dock: b.dataset.dock, dodge: b.classList.contains('dodge') }; });
  const stand = () => page.$eval('#stand', (b) => { const r = b.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  const drag = async (to) => {
    await page.waitForTimeout(400); // (the toolbar has taken its new shape)
    const g = await page.$eval('#markGrip', (b) => { const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await page.mouse.move(g.x, g.y); await page.mouse.down();
    for (let k = 1; k <= 10; k++) await page.mouse.move(g.x + ((to.x - g.x) * k) / 10, g.y + ((to.y - g.y) * k) / 10);
    await page.mouse.up();
    await page.waitForTimeout(300);
  };
  const marks = () => page.evaluate(() => Object.values(window.pageTurner.marks().pages).flat().length);

  await page.goto(`${ORIGIN}/`);
  await page.waitForFunction(() => document.querySelector('#pageNum').value === '1 / 4');
  await page.setInputFiles('#fileInput', [path.join(__dirname, 'fixtures/aba_dc.pdf'), path.join(__dirname, 'fixtures/aba_dc.mxl')]);
  await page.waitForFunction(() => /Sheet music: 16 measures/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 30000 });
  if (await page.isVisible('#card')) await page.click('#cardClose');
  await page.click('#markBtn');
  await page.waitForTimeout(300);
  let s = await stand(), b = await bar();
  check('the toolbar starts at the top', b.dock === 'top' && b.y - s.y < 40, `${b.dock} y ${Math.round(b.y - s.y)}`);

  await drag({ x: s.x + s.w / 2, y: s.y + s.h - 30 });
  b = await bar();
  check('dragged down, it snaps to the bottom', b.dock === 'bottom' && s.y + s.h - (b.y + b.h) < 40, `${b.dock} gap ${Math.round(s.y + s.h - b.y - b.h)}`);
  await drag({ x: s.x + 20, y: s.y + s.h / 2 });
  b = await bar();
  check('dragged left, it snaps to the left side as a column', b.dock === 'left' && b.x - s.x < 30 && b.w < 200 && b.h > b.w, `${b.dock} ${Math.round(b.w)}x${Math.round(b.h)}`);
  const inside = await page.$eval('#markBar', (bb) => [...bb.querySelectorAll('button:not([hidden]), input')].filter((e) => e.offsetParent).every((e) => { const r = e.getBoundingClientRect(), q = bb.getBoundingClientRect(); return r.left >= q.left - 1 && r.right <= q.right + 1; }));
  check('... every button fits inside the column', inside);
  await page.click('[data-tool="stamp"]');
  const stampsFit = await page.$eval('#stampRow', (r) => r.scrollWidth <= r.clientWidth + 1);
  check('... the stamps wrap instead of scrolling sideways', stampsFit);
  await page.click('[data-tool="pen"]');
  await drag({ x: s.x + s.w - 20, y: s.y + s.h / 2 });
  b = await bar();
  check('dragged right, it snaps to the right side', b.dock === 'right' && s.x + s.w - (b.x + b.w) < 30, b.dock);

  await page.reload();
  await page.waitForFunction(() => /\d+ \/ 2/.test(document.querySelector('#pageNum').value)); await page.waitForTimeout(800);
  if (await page.isVisible('#card')) await page.click('#cardClose');
  await page.click('#markBtn');
  await page.waitForTimeout(300);
  b = await bar();
  check('after a reload it is still on the right', b.dock === 'right', b.dock);

  await page.click('#markGrip');
  b = await bar();
  check('a tap on the handle moves it to the next side (left)', b.dock === 'left', b.dock);
  await page.click('#markGrip'); await page.click('#markGrip');
  b = await bar();
  check('... and round to the bottom', b.dock === 'bottom', b.dock);

  // writing near it: a pen stroke from the music into the toolbar's place
  for (let i = 0; i < 4 && (await bar()).dock !== 'top'; i++) await page.click('#markGrip'); // to the top
  await page.waitForTimeout(600);
  b = await bar();
  const n0 = await marks();
  const x0 = b.x + b.w / 2, yTop = b.y + b.h / 2;
  await page.evaluate(({ x, y0, y1 }) => {
    const ev = (type, t, cx, cy, buttons) => t.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'pen', clientX: cx, clientY: cy, pressure: 0.5, buttons, bubbles: true, isPrimary: true }));
    const start = document.elementFromPoint(x, y0);
    ev('pointerdown', start, x, y0, 1);
    for (let k = 1; k <= 12; k++) { const y = y0 + ((y1 - y0) * k) / 12; ev('pointermove', start, x, y, 1); }
    window.__dodged = document.querySelector('#markBar').classList.contains('dodge');
    window.__under = (document.elementFromPoint(x, y1) || {}).id || (document.elementFromPoint(x, y1) || {}).className;
    ev('pointerup', start, x, y1, 0); // (a real pen stays with the page it began on: pointer capture)
  }, { x: x0, y0: yTop + b.h / 2 + 120, y1: yTop });
  const dodged = await page.evaluate(() => window.__dodged);
  check('a stroke coming near the toolbar slides it aside', dodged);
  check('... and the stroke is drawn', (await marks()) === n0 + 1, `${n0} -> ${await marks()}`);
  await page.waitForTimeout(1300);
  b = await bar();
  check('... it comes back a moment after the pen lifts', !b.dodge);
  // a tap on a tool still works (nothing dodges for presses on the toolbar itself)
  await page.click('[data-tool="highlight"]');
  check('tools still respond on the toolbar', (await page.getAttribute('[data-tool="highlight"]', 'aria-pressed')) === 'true' && !(await bar()).dodge);
  await page.click('#markDone');
  check('no page errors', errors.length === 0, errors.join(' | '));

  console.log(results.join('\n'));
  const failed = results.filter((r) => r.startsWith('FAIL')).length;
  console.log(failed ? `${failed} failed` : `all ${results.length} passed`);
  await ctx.close(); server.close();
  process.exit(failed ? 1 : 0);
})();
