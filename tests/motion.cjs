// Motion (motion.js) in the real browser: whatever is tapped, and however fast, the right page is up at once and nothing is
// left lying over it; menus let taps through while they go; with less motion asked for, nothing flies.
//   NODE_PATH="$(npm root -g)" node tests/motion.cjs
const { chromium } = require('playwright');
const { serve } = require('./serve.cjs');
const path = require('path');

(async () => {
  await serve(path.resolve(__dirname, '..'));
  const browser = await chromium.launch(), errors = [];
  let failed = 0;
  const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra !== '' ? `  (${extra})` : ''}`); };
  for (const reducedMotion of ['no-preference', 'reduce']) {
    const ctx = await browser.newContext({ viewport: { width: 1032, height: 1376 }, reducedMotion }), page = await ctx.newPage(), less = reducedMotion === 'reduce', say = (t) => `${less ? 'less motion: ' : ''}${t}`;
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => { try { localStorage.setItem('pt-test-sample', '1'); } catch {} });
    await page.goto(`http://localhost:${process.env.PORT || 8765}/`);
    await page.waitForFunction(() => /Sheet music: 64 measures/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 60000 });
    await page.keyboard.press('Escape');
    const left = () => page.evaluate(() => ({ over: document.querySelectorAll('.leaving, .flight, .backdrop, .lib-thumb.away').length, pages: document.querySelectorAll('.sheet > .page').length, drawn: [...document.querySelectorAll('.sheet > .page canvas')].every((c) => c.width > 100), body: document.body.classList.contains('growing'), at: window.pageTurner.page }));
    const clean = (x, at) => !x.over && x.pages === 1 && x.drawn && !x.body && x.at === at;

    // one turn: the new page is there at once, under the old one
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(() => document.querySelector('.sheet > .page').dataset.page === '2');
    const during = await page.evaluate(() => document.querySelectorAll('.leaving .page').length);
    check(say('a page turns: the new one is there at once'), less ? during === 0 : during === 1, during);
    await page.waitForTimeout(700);
    let x = await left(); check(say('nothing of the old page stays'), clean(x, 2), JSON.stringify(x));

    // back and forth as fast as a pedal can
    for (const k of ['ArrowRight', 'ArrowLeft', 'ArrowRight', 'ArrowRight', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowRight', 'ArrowRight']) { await page.keyboard.press(k); await page.waitForTimeout(35); }
    await page.waitForTimeout(900);
    x = await left(); check(say('nine turns in a third of a second end on the right page'), clean(x, 3), JSON.stringify(x));

    // the library and back, at once and twice
    await page.click('#libraryBtn'); await page.waitForSelector('.lib-open');
    await page.evaluate(() => document.querySelector('.lib-open').click());
    await page.evaluate(() => document.querySelector('#libraryBtn').click());
    await page.waitForTimeout(2600);
    check(say('opened a piece and the library in one breath: the library is there'), await page.evaluate(() => !document.querySelector('#library').hidden && !document.querySelectorAll('.flight, .backdrop, .lib-thumb.away').length && !document.body.classList.contains('growing')));
    await page.click('.lib-open'); await page.waitForTimeout(2600);
    x = await left(); check(say('a piece opened from the library'), clean(x, 1) && await page.evaluate(() => document.querySelector('#library').hidden && getComputedStyle(document.querySelector('#library')).display === 'none'), JSON.stringify(x));

    // half-page turns: the next page's top half, the whole of it, and back again
    await page.evaluate(() => { const t = document.querySelector('#halfToggle'); t.checked = true; t.dispatchEvent(new Event('change')); });
    for (const k of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowLeft']) { await page.keyboard.press(k); await page.waitForTimeout(450); }
    x = await left(); check(say('half-page turns, there and back'), clean(x, 2), JSON.stringify(x));
    await page.evaluate(() => { const t = document.querySelector('#halfToggle'); t.checked = false; t.dispatchEvent(new Event('change')); }); await page.waitForTimeout(300);

    // a menu that goes lets the next tap through
    await page.click('#viewBtn'); await page.waitForTimeout(350);
    const under = await page.evaluate(() => { const m = document.querySelector('#viewMenu'), r = m.getBoundingClientRect(), at = () => m.contains(document.elementFromPoint(r.left + r.width / 2, r.top + 30)); const before = at(); m.hidden = true; return [before, at()]; });
    check(say('a menu that goes lets taps through at once'), under[0] && !under[1], under.join());

    // the pill sits under the chosen one
    await page.click('#viewBtn'); await page.click('#openSettings'); await page.waitForTimeout(300);
    await page.locator('#themeChoice button').nth(2).click(); await page.waitForTimeout(900);
    const pill = await page.evaluate(() => { const row = document.querySelector('#themeChoice'), b = row.querySelector('[aria-pressed="true"]'), c = getComputedStyle(row, '::before'); return [b.dataset.theme, Math.abs(parseFloat(c.left) - b.offsetLeft) + Math.abs(row.clientWidth - parseFloat(c.right) - b.offsetLeft - b.offsetWidth)]; });
    check(say('the pill is under the chosen one'), pill[0] === 'dark' && pill[1] < 1.5, pill.join());
    await ctx.close();
  }
  check('no page errors', !errors.length, errors.slice(0, 2).join(' | '));
  await browser.close();
  console.log(failed ? `${failed} FAILED` : 'all passed');
  process.exit(failed ? 1 : 0);
})();
