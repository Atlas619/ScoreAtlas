// Ending brackets a reader saw where there are none (an 8va line or a tuplet bracket taken for a first/second ending,
// with no repeat sign) don't make bars be skipped (1.2.3.1), for new sheet music and for sheet music added before.
//   NODE_PATH="$(npm root -g)" node tests/endings.cjs        (about 30 seconds)
// Opens tests/fixtures/aba_dc.pdf with its Audiveris reading changed so bars 5-6 carry a "1." bracket and bar 7 a "2."
// bracket, and no repeat sign: the app plays all bars, as the clean reading does (32 with the D.C.). Then the piece is
// made to look as if added before 1.2.3.1 (the old, shorter order and no endings mark): opening it again makes the
// sheet music again, once.
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { serve } = require('./serve.cjs');

const ROOT = path.resolve(__dirname, '..');
const ORIGIN = `http://localhost:${process.env.PORT || 8765}`;

(async () => {
  const { unzipSync, strFromU8 } = await import(path.join(ROOT, 'vendor/fflate/fflate.js'));
  const { readScore, playOrder } = await import(path.join(ROOT, 'engine/score.js'));
  const z = unzipSync(new Uint8Array(fs.readFileSync(path.join(__dirname, 'fixtures/aba_dc.mxl'))));
  const name = Object.keys(z).find((n) => n.endsWith('.xml') && !n.startsWith('META'));
  const clean = strFromU8(z[name]);
  const bracket = (num, type, loc) => `<barline location="${loc}"><ending number="${num}" type="${type}"/></barline>`;
  let n = 0;
  const xml = clean.replace(/(<measure\b[^>]*>)([\s\S]*?)(<\/measure>)/g, (all, open, body, close) => {
    const k = ++n % 16;
    if (k === 5) return open + bracket(1, 'start', 'left') + body + close;
    if (k === 6) return open + body + bracket(1, 'stop', 'right') + close;
    if (k === 7) return open + bracket(2, 'start', 'left') + body + bracket(2, 'stop', 'right') + close;
    return all;
  });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-endings-'));
  const file = path.join(dir, 'aba_dc.musicxml');
  fs.writeFileSync(file, xml);
  const want = playOrder(readScore(clean)).length;
  const marked = readScore(xml).measures.filter((m) => m.ending).length;

  const server = await serve(ROOT);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-endings-p-'));
  const ctx = await chromium.launchPersistentContext(profile, { viewport: { width: 820, height: 1180 } });
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.abort());
  await ctx.route('https://fonts.gstatic.com/**', (r) => r.abort());
  const page = ctx.pages()[0] || (await ctx.newPage());
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const results = [];
  const check = (what, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${what}${extra ? '  (' + extra + ')' : ''}`);

  await page.goto(`${ORIGIN}/`);
  await page.waitForFunction(() => document.querySelector('#pageNum').value === '1 / 4');
  await page.setInputFiles('#fileInput', path.join(__dirname, 'fixtures/aba_dc.pdf'));
  await page.waitForFunction(() => document.querySelector('#pageNum').value === '1 / 2', null, { timeout: 10000 });
  await page.setInputFiles('#scoreInput', file);
  await page.waitForFunction(() => /Sheet music: 16 measures/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 30000 }).catch(() => {});
  const a = await page.evaluate(() => window.pageTurner.played);
  check('the reading has the brackets', marked === 3, `${marked} bars with an ending`);
  check('the app plays every bar', a && a.endings === 4 && a.length === want, a && `${a.length} of ${want}`);

  // as if added before 1.2.3.1: the order of the old play order (bars 7, then 5-6 skipped) and no endings mark
  const key = await page.evaluate(() => window.pageTurner.key);
  await page.evaluate((k) => new Promise((resolve, reject) => {
    const req = indexedDB.open('page-turner', 1);
    req.onsuccess = () => {
      const tx = req.result.transaction('lessons', 'readwrite'), st = tx.objectStore('lessons');
      const get = st.get(k);
      get.onsuccess = () => {
        const l = get.result;
        for (const s of l.sections) if (s.fromScore) { delete s.endings; s.order = Int16Array.from(Array.from(s.order).filter((m) => m !== 6)); }
        st.put(l, k);
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    };
  }), key);
  await page.reload();
  await page.waitForFunction((t) => window.pageTurner.played && window.pageTurner.played.taughtAt !== t, a.taughtAt, { timeout: 30000 }).catch(() => {});
  const b = await page.evaluate(() => window.pageTurner.played);
  check('sheet music added before is made again with every bar', b && b.endings === 4 && b.length === want && b.taughtAt !== a.taughtAt, b && `${b.length} of ${want}, made ${b.taughtAt !== a.taughtAt ? 'again' : 'not again'}`);
  // opening it again changes nothing more
  await page.reload();
  await page.waitForFunction(() => window.pageTurner.played, null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  const c = await page.evaluate(() => window.pageTurner.played);
  check('... and only once', c && c.taughtAt === b.taughtAt);
  // sheet music whose order didn't change is left as it is (only marked): made by 1.2.3.1 (play order version 1)
  await page.evaluate((k) => new Promise((resolve, reject) => {
    const req = indexedDB.open('page-turner', 1);
    req.onsuccess = () => {
      const tx = req.result.transaction('lessons', 'readwrite'), st = tx.objectStore('lessons');
      const get = st.get(k);
      get.onsuccess = () => { const l = get.result; for (const s of l.sections) if (s.fromScore) s.endings = 1; st.put(l, k); };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    };
  }), key);
  await page.reload();
  await page.waitForFunction(() => window.pageTurner.played, null, { timeout: 30000 });
  await page.waitForTimeout(2500);
  const d = await page.evaluate(() => window.pageTurner.played);
  check('sheet music with the same order is not made again', d && d.taughtAt === b.taughtAt && d.endings === 4, d && `${d.endings}`);
  check('no page errors', errors.length === 0, errors.join(' | '));

  await ctx.close();
  server.close();
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(results.join('\n'));
  process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
})();
