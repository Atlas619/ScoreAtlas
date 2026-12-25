// A PDF whose pages lie on their side, stand on their head or share a sheet: before it is read, Edit pages opens with them put right; Save, and the
// upright pages are what the reader gets. Cancel: it is read as it is. An upright PDF: nothing asked. Edit pages > Cut in two; markings go with their half.
//   NODE_PATH="$(npm root -g)" node tests/sheets.cjs
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const { serve } = require('./serve.cjs');
const ROOT = path.resolve(__dirname, '..'), ORIGIN = `http://localhost:${process.env.PORT || 8765}`, FIX = path.join(__dirname, 'fixtures', 'aba_dc.pdf');

(async () => {
  const { PDFDocument, degrees } = await import(path.join(ROOT, 'vendor/pdf-lib/pdf-lib.esm.min.js'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-sheets-')), file = (n) => path.join(dir, n + '.pdf');
  // draw(page, copy, i): copies of the two-page fixture drawn onto new sheets
  const make = async (name, size, sheets, draw) => { const d = await PDFDocument.create(), own = await d.embedPdf(fs.readFileSync(FIX), [0, 1]); for (let i = 0; i < sheets; i++) draw(d.addPage(size), own, i); fs.writeFileSync(file(name), await d.save()); };
  const W = 612, H = 792;
  await make('double', [2 * W, H], 2, (p, own) => { p.drawPage(own[0], { x: 0, y: 0 }); p.drawPage(own[1], { x: W, y: 0 }); });
  await make('side', [H, W], 2, (p, own, i) => p.drawPage(own[i], { x: H, y: 0, rotate: degrees(90) }));
  await make('doubleside', [H, 2 * W], 2, (p, own) => { p.drawPage(own[0], { x: H, y: 0, rotate: degrees(90) }); p.drawPage(own[1], { x: H, y: W, rotate: degrees(90) }); });
  const server = await serve(ROOT);
  const ctx = await chromium.launchPersistentContext(path.join(dir, 'profile'), { viewport: { width: 820, height: 1180 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('pt-reader-url', `${location.origin}/reader`); localStorage.setItem('pt-test-read', '1'); } catch {} });
  let sent = null, n = 0;
  await ctx.route('**/reader/v1/**', async (r) => { if (r.request().method() === 'POST') { sent = r.request().postDataBuffer(); await r.fulfill({ status: 202, contentType: 'application/json', body: `{"id":"j${++n}","state":"queued","pages":1,"position":1}` }); } else await r.fulfill({ status: 200, contentType: 'application/json', body: '{"state":"queued","pages":1,"position":1}' }); });
  const page = ctx.pages()[0] || (await ctx.newPage()), errors = [], results = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  (' + extra + ')' : ''}`);
  const until = (f, arg) => page.waitForFunction(f, arg, { timeout: 30000 }).then(() => true, () => false), arrives = async () => { for (let i = 0; i < 100 && !sent; i++) await page.waitForTimeout(200); return sent && PDFDocument.load(sent); };
  const add = async (name) => { sent = null; await page.setInputFiles('#fileInput', name); await page.waitForSelector('#readAsk:not([hidden])', { timeout: 20000 }); await page.click('#readYes'); };
  const count = () => page.evaluate(() => document.querySelector('#pageNum').value);
  // the page on screen lies upright: rows of ink (staff lines) run across it
  const upright = () => page.evaluate(() => { const c = document.querySelector('.page canvas'), { width: w, height: h } = c, d = c.getContext('2d').getImageData(0, 0, w, h).data, dark = (x, y) => d[4 * (y * w + x)] < 140; let row = 0, col = 0; for (let y = 0; y < h; y++) { let k = 0; for (let x = 0; x < w; x++) k += dark(x, y); row = Math.max(row, k / w); } for (let x = 0; x < w; x++) { let k = 0; for (let y = 0; y < h; y++) k += dark(x, y); col = Math.max(col, k / h); } return w < h && row > 0.5 && col < 0.5; });
  try {
    await page.goto(`${ORIGIN}/`);
    await until(() => document.querySelector('#pageNum').value === '1 / 4');
    await add(FIX);
    let doc = await arrives();
    check('an upright PDF is read at once, nothing asked', !!doc && doc.getPageCount() === 2 && await page.isHidden('#pagesPanel'));

    for (const [name, pages] of [['double', 4], ['side', 2], ['doubleside', 4]]) {
      await add(file(name));
      check(`${name}: Edit pages opens with the pages put right`, await until((k) => document.querySelectorAll('.pe-page img').length === k, pages) && await page.isVisible('.pe-righted') && !sent, `${(await page.$$('.pe-page')).length} pages`);
      await page.click('.pe-save');
      doc = await arrives();
      const right = doc && doc.getPages().every((p) => { const { width, height } = p.getCropBox(), turned = p.getRotation().angle % 180 !== 0; return Math.abs((turned ? height : width) - W) < 12 && Math.abs((turned ? width : height) - H) < 1; });
      check('... saved, the piece has them and the reader gets them', !!doc && doc.getPageCount() === pages && right && await count() === `1 / ${pages}`, `${doc && doc.getPageCount()} pages, ${doc && JSON.stringify(doc.getPage(0).getCropBox())}`);
      await page.waitForTimeout(600);
      check('... and they are upright on screen', await upright());
    }

    await add(file('side'));
    await until(() => !document.querySelector('#pagesPanel').hidden);
    await page.click('.pe-cancel');
    doc = await arrives();
    check('Cancel: read as it is', !!doc && doc.getPage(0).getWidth() === H && !doc.getPage(0).getRotation().angle);

    // by hand: only offered for wide pages
    const cut = '.pe-tools [data-do="cut"]';
    await add(file('double')); await until(() => !document.querySelector('#pagesPanel').hidden); await page.click('.pe-cancel'); await arrives();
    await page.evaluate(() => window.pageTurner.marks.load({ v: 1, pages: { 1: [{ t: 'stamp', k: 'p', x: 0.25, y: 0.5, c: '#1a1d21' }, { t: 'stamp', k: 'f', x: 0.75, y: 0.5, c: '#1a1d21' }] } })).catch(() => {});
    await page.click('#helpBtn'); await page.click('#editPagesBtn');
    await until(() => document.querySelectorAll('.pe-page img').length === 2);
    check('Edit pages by hand: nothing changed by itself', await page.isHidden('.pe-righted'));
    await page.click('.pe-page:nth-child(1)');
    check('a wide page: Cut in two', await page.isVisible(cut));
    await page.click(cut);
    check('... makes two pages of it', await until(() => document.querySelectorAll('.pe-page img').length === 3) && /^3 pages/.test(await page.textContent('.pe-info')), await page.textContent('.pe-info'));
    await page.click('.pe-page:nth-child(1)');
    check('a tall page: no Cut in two', await page.isHidden(cut) && await page.isVisible('.pe-tools'));
    await page.click('.pe-save');
    check('... saved with three', await until(() => document.querySelector('#pageNum').value === '1 / 3'), await count());
    check('no page errors', errors.length === 0, errors.join(' | '));
  } catch (err) { check('ran without throwing', false, err.message); }
  console.log(results.join('\n'));
  await ctx.close(); server.close(); fs.rmSync(dir, { recursive: true, force: true });
  process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
})();
