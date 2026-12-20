// Edit pages with a PDF locked against changes (an owner password): the panel says so at once and Save stays off,
// instead of failing at Save with pdf-lib's "Expected instance of n, but got instance of undefined" (or, for a simpler
// locked file, saving scrambled pages). An unlocked PDF still saves; a locked one can't be added as extra pages.
//   NODE_PATH="$(npm root -g)" node tests/pages-locked.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { serve } = require('./serve.cjs');

const ROOT = path.resolve(__dirname, '..');
const ORIGIN = 'http://localhost:8765';
const FIX = (f) => path.join(__dirname, 'fixtures', f);

(async () => {
  const server = await serve(ROOT);
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'pt-lock-')), { viewport: { width: 820, height: 1180 } });
  const page = ctx.pages()[0] || (await ctx.newPage());
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const results = [];
  const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  (' + extra + ')' : ''}`);
  const openEditor = async () => {
    if (await page.isHidden('#card')) await page.click('#helpBtn');
    for (let i = 0; i < 8 && (await page.isHidden('#pagesPanel')); i++) { // the piece is kept in the library a moment after it opens
      if (await page.isHidden('#card')) await page.click('#helpBtn');
      await page.click('#editPagesBtn');
      await page.waitForTimeout(700);
    }
    await page.waitForFunction(() => document.querySelectorAll('.pe-page img').length >= 1, null, { timeout: 10000 }).catch(() => {});
  };
  try {
    await page.goto(`${ORIGIN}/`);
    await page.waitForFunction(() => document.querySelector('#pageNum').value === '1 / 4');

    // a locked PDF opens and shows as usual
    await page.setInputFiles('#fileInput', FIX('locked.pdf'));
    const opened = await page.waitForFunction(() => document.querySelector('#pageNum').value === '1 / 2', null, { timeout: 15000 }).then(() => true, () => false);
    check('a PDF locked against changes opens', opened);
    await openEditor();
    check('Edit pages shows its pages', (await page.$$('.pe-page')).length === 2);
    check('... says the PDF is locked against changes', await page.isVisible('.pe-locked') && /locked against changes/.test(await page.textContent('.pe-locked')));
    check('... and Save / Save as a copy are off', await page.isDisabled('.pe-save') && await page.isDisabled('.pe-copy'));
    await page.click('.pe-page:nth-child(2) [aria-label="Take this page out"]');
    check('taking out a page keeps Save off', await page.isDisabled('.pe-save'));
    const t0 = await page.textContent('#toast');
    check('no "Couldn\'t save" error', !/Couldn't save/.test(t0), t0);
    await page.click('.pe-cancel');

    // an unlocked PDF: no note, Save works
    await page.setInputFiles('#fileInput', FIX('aba_dc.pdf'));
    await page.waitForFunction(() => document.querySelector('#pageNum').value === '1 / 2' && !/locked/.test(document.title), null, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(800);
    await openEditor();
    check('an unlocked PDF: no lock note, Save on', await page.isHidden('.pe-locked') && await page.isEnabled('.pe-save'));
    // adding the locked PDF's pages is refused with a message
    await page.setInputFiles('.pe-file', FIX('locked.pdf'));
    await page.waitForFunction(() => /locked against changes/.test(document.querySelector('#toast').textContent), null, { timeout: 5000 }).catch(() => {});
    check('adding pages from a locked PDF is refused with a message', /locked against changes/.test(await page.textContent('#toast')) && (await page.$$('.pe-page')).length === 2);
    check('Save still on', await page.isEnabled('.pe-save'));
    await page.click('.pe-page:nth-child(2) [aria-label="Move earlier"]');
    await page.click('.pe-save');
    const saved = await page.waitForFunction(() => /Saved: 2 pages/.test(document.querySelector('#toast').textContent), null, { timeout: 30000 }).then(() => true, () => false);
    check('the unlocked PDF saves', saved, await page.textContent('#toast'));
    check('no page errors', errors.length === 0, errors.join(' | '));
  } catch (err) {
    check('ran without throwing', false, err.message);
  }
  console.log(results.join('\n'));
  const failed = results.filter((r) => r.startsWith('FAIL')).length;
  console.log(failed ? `${failed} failed` : 'all passed');
  await ctx.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
