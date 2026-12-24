// Edit pages with a PDF locked against changes (an owner password): the panel says so at once and Save stays off,
// instead of failing at Save with pdf-lib's "Expected instance of n, but got instance of undefined" (or, for a simpler
// locked file, saving scrambled pages). "Make an editable copy" turns its pages into pictures in the panel, keeping the
// pages taken out so far, and then Save works. An unlocked PDF still saves; a locked one's pages are added as pictures.
//   NODE_PATH="$(npm root -g)" node tests/pages-locked.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { serve } = require('./serve.cjs');

const ROOT = path.resolve(__dirname, '..');
const ORIGIN = `http://localhost:${process.env.PORT || 8765}`;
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
    await page.click('.pe-page:nth-child(2)');
    await page.click('.pe-tools [data-do="out"]');
    check('taking out a page keeps Save off', await page.isDisabled('.pe-save'));
    const t0 = await page.textContent('#toast');
    check('no "Couldn\'t save" error', !/Couldn’t save/.test(t0), t0);
    // the editable copy: pictures of the pages, the page taken out stays out
    check('the note offers an editable copy', await page.isVisible('.pe-unlock') && await page.isEnabled('.pe-unlock'));
    await page.click('.pe-unlock');
    const ready = await page.waitForFunction(() => /Editable copy ready/.test(document.querySelector('#toast').textContent), null, { timeout: 30000 }).then(() => true, () => false);
    check('Make an editable copy finishes', ready, await page.textContent('#toast'));
    check('... the lock note goes and Save is on', await page.isHidden('.pe-locked') && await page.isEnabled('.pe-save') && await page.isEnabled('.pe-copy'));
    check('... the page taken out is still out', /1 page \(1 taken out\)/.test(await page.textContent('.pe-info')), await page.textContent('.pe-info'));
    await page.click('.pe-save');
    const saved1 = await page.waitForFunction(() => /Saved: 1 page/.test(document.querySelector('#toast').textContent), null, { timeout: 30000 }).then(() => true, () => false);
    check('the copy saves with the page taken out', saved1, await page.textContent('#toast'));
    await page.waitForFunction(() => document.querySelector('#pageNum').value === '1 / 1', null, { timeout: 15000 }).catch(() => {});
    check('the piece now has 1 page', (await page.evaluate(() => document.querySelector('#pageNum').value)) === '1 / 1', await page.evaluate(() => document.querySelector('#pageNum').value));
    const inked = () => page.evaluate(() => { const c = document.querySelector('.page canvas'); if (!c) return -1; const g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height).data; let k = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 128) k++; return k / (d.length / 4); });
    let ink = await inked(); for (let i = 0; i < 20 && ink < 0.005; i++) { await page.waitForTimeout(300); ink = await inked(); } // (drawn a moment later)
    check('... and its page shows the music', ink > 0.005 && ink < 0.5, ink.toFixed(4));
    await page.waitForTimeout(800);
    await openEditor();
    check('the saved copy is no longer locked', await page.isHidden('.pe-locked') && await page.isEnabled('.pe-save'));
    await page.click('.pe-cancel');

    // an unlocked PDF: no note, Save works
    await page.setInputFiles('#fileInput', FIX('aba_dc.pdf'));
    await page.waitForFunction(() => document.querySelector('#pageNum').value === '1 / 2' && !/locked/.test(document.title), null, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(800);
    await openEditor();
    check('an unlocked PDF: no lock note, Save on', await page.isHidden('.pe-locked') && await page.isEnabled('.pe-save'));
    // a locked PDF's pages are added as pictures, with a message
    await page.setInputFiles('.pe-file', FIX('locked.pdf'));
    await page.waitForFunction(() => /as pictures: it was locked/.test(document.querySelector('#toast').textContent), null, { timeout: 30000 }).catch(() => {});
    check('pages from a locked PDF are added as pictures, with a message', /as pictures: it was locked/.test(await page.textContent('#toast')) && (await page.$$('.pe-page')).length === 4, await page.textContent('#toast'));
    check('Save still on, no lock note', await page.isEnabled('.pe-save') && await page.isHidden('.pe-locked'));
    await page.click('.pe-page:nth-child(2)');
    await page.click('.pe-tools [aria-label="Move earlier"]');
    await page.click('.pe-save');
    const saved = await page.waitForFunction(() => /Saved: 4 pages/.test(document.querySelector('#toast').textContent), null, { timeout: 30000 }).then(() => true, () => false);
    check('the unlocked PDF saves with the added pages', saved, await page.textContent('#toast'));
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
