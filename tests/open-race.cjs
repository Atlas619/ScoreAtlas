// Files opened while another is still opening (1.2.6.2): two PDFs added back to back, and a library piece opened while
// a new PDF is still loading. Every library entry must keep its own name, pages and page-1 picture; before 1.2.6.2 the
// first file could be kept under the second one's entry (its name and bytes over the other piece) and its picture was
// often missing. About half a minute.
//   NODE_PATH="$(npm root -g)" node tests/open-race.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { serve } = require('./serve.cjs');

const ROOT = path.resolve(__dirname, '..');
const ORIGIN = `http://localhost:${process.env.PORT || 8765}`;
const FILES = { aba_dc: ['tests/fixtures/aba_dc.pdf', 2], 'scan-test': ['tests/fixtures/scan-test.pdf', 3], 'warm-ups': ['samples/warm-ups.pdf', 4] };

(async () => {
  const server = await serve(ROOT);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-race-'));
  const ctx = await chromium.launchPersistentContext(profile, { viewport: { width: 820, height: 1180 } });
  const page = ctx.pages()[0] || (await ctx.newPage());
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const results = [];
  const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  (' + extra + ')' : ''}`);
  const waitNum = (v) => page.waitForFunction((x) => document.querySelector('#pageNum').value === x, v, { timeout: 8000 }).then(() => true, () => false);
  const file = (n) => path.join(ROOT, FILES[n][0]);
  const openLibrary = async () => {
    if (await page.$('#library[hidden]')) await page.click('#libraryBtn');
    await page.waitForSelector('#library:not([hidden]) .lib-piece', { timeout: 5000 }).catch(() => {});
  };
  // the library as it is kept: name, and for each the picture; then each opened from the library must show its pages
  const library = () => page.$$eval('.lib-piece', (els) => els.map((e) => ({ name: e.dataset.piece, pic: (e.querySelector('.lib-thumb img') || {}).src || '' })));
  const opensRight = async (name) => {
    await openLibrary();
    if (!(await page.$(`.lib-piece[data-piece="${name}"] .lib-name`))) return false;
    await page.click(`.lib-piece[data-piece="${name}"] .lib-name`);
    const ok = await waitNum(`1 / ${FILES[name][1]}`);
    const shown = await page.textContent('#fileName');
    return ok && shown === name;
  };
  const waitLibrary = (n) => page.waitForFunction((k) => document.querySelectorAll('.lib-piece').length >= k, n, { timeout: 10000 }).then(() => true, () => false);

  await page.goto(`${ORIGIN}/`);
  await waitNum('1 / 4');
  await page.click('#cardClose').catch(() => {});

  // 1. two PDFs added back to back, the second before the first has finished opening
  await page.setInputFiles('#fileInput', file('aba_dc'));
  await page.setInputFiles('#fileInput', file('scan-test'));
  check('two quick adds: the second one ends up open', await waitNum('1 / 3'));
  await page.waitForTimeout(1500);
  await openLibrary();
  await waitLibrary(2);
  let lib = await library();
  check('... both are kept in the library', ['aba_dc', 'scan-test'].every((n) => lib.some((p) => p.name === n)), lib.map((p) => `${p.name}${p.pic ? '' : ' (no picture)'}`).join(', '));
  check('... each with its own picture', lib.length >= 2 && lib.every((p) => p.pic) && new Set(lib.map((p) => p.pic)).size === lib.length);
  check('... aba_dc opens as itself (2 pages)', await opensRight('aba_dc'));
  check('... scan-test opens as itself (3 pages)', await opensRight('scan-test'));

  // 2. a library piece opened while a new PDF is still loading: whichever opens last shows, and nothing is kept
  //    under the wrong piece
  await openLibrary();
  await page.setInputFiles('#fileInput', file('warm-ups'));
  const target = (await page.$('.lib-piece[data-piece="aba_dc"] .lib-name')) || (await page.$('.lib-piece .lib-name'));
  if (target) await target.click();
  await page.waitForTimeout(3000);
  await openLibrary();
  lib = await library();
  check('library opened during an add: the pieces kept before are still there', ['aba_dc', 'scan-test'].every((n) => lib.some((p) => p.name === n)), lib.map((p) => p.name).join(', '));
  check('... no name twice', new Set(lib.map((p) => p.name)).size === lib.length, lib.map((p) => p.name).join(', '));
  for (const n of lib.map((p) => p.name)) check(`... ${n} opens as itself (${FILES[n] ? FILES[n][1] : '?'} pages)`, FILES[n] ? await opensRight(n) : false);
  await openLibrary();
  lib = await library();
  check('... and every piece has its own picture once opened', lib.every((p) => p.pic) && new Set(lib.map((p) => p.pic)).size === lib.length);

  check('no page errors', errors.length === 0, errors.join(' | '));
  console.log(results.join('\n'));
  await ctx.close();
  server.close();
  fs.rmSync(profile, { recursive: true, force: true });
  process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
