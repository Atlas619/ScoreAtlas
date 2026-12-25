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
    const left = () => page.evaluate(() => ({ over: document.querySelectorAll('.leaving, .flight, .backdrop, .away').length, pages: document.querySelectorAll('.sheet > .page').length, drawn: [...document.querySelectorAll('.sheet > .page canvas')].every((c) => c.width > 100), body: document.body.classList.contains('growing'), at: window.pageTurner.page }));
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
    check(say('opened a piece and the library in one breath: the library is there'), await page.evaluate(() => !document.querySelector('#library').hidden && !document.querySelectorAll('.flight, .backdrop, .away').length && !document.body.classList.contains('growing')));
    await page.click('.lib-open'); await page.waitForTimeout(2600);
    x = await left(); check(say('a piece opened from the library'), clean(x, 1) && await page.evaluate(() => document.querySelector('#library').hidden && getComputedStyle(document.querySelector('#library')).display === 'none'), JSON.stringify(x));

    // half-page turns: the next page's top half, the whole of it, and back again
    await page.evaluate(() => { const t = document.querySelector('#halfToggle'); t.checked = true; t.dispatchEvent(new Event('change')); });
    for (const k of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowLeft']) { await page.keyboard.press(k); await page.waitForTimeout(450); }
    x = await left(); check(say('half-page turns, there and back'), clean(x, 2), JSON.stringify(x));
    await page.evaluate(() => { const t = document.querySelector('#halfToggle'); t.checked = false; t.dispatchEvent(new Event('change')); }); await page.waitForTimeout(300);

    if (!less) {
      // the small page of the library lands where the real one stands, one page and two; and what stays on screen never blinks
      for (const [w, h] of [[1032, 1376], [1376, 1032]]) {
        await page.setViewportSize({ width: w, height: h });
        await page.evaluate((on) => { const t = document.querySelector('#twoUpToggle'); t.checked = on; t.dispatchEvent(new Event('change')); }, w > h);
        await page.waitForTimeout(500); await page.click('#libraryBtn'); await page.waitForTimeout(900); await page.click('.lib-open'); await page.waitForSelector('.flight', { state: 'attached' });
        const lands = await page.evaluate(() => { const e = document.querySelector('.flight'); for (const a of e.getAnimations()) a.pause(), a.currentTime = 440; const r = e.getBoundingClientRect(); for (const a of e.getAnimations()) a.play(); return [r.left, r.top, r.right, r.bottom]; });
        await page.waitForTimeout(2400);
        const real = await page.evaluate(() => { const r = document.querySelector('.sheet > .page canvas').getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; });
        check(`the small page lands on the real one, ${w > h ? 'two pages' : 'one page'}`, lands.every((v, i) => Math.abs(v - real[i]) < 5), `${lands.map(Math.round)} / ${real.map(Math.round)}`);
      }
      const same = await page.evaluate(async () => { document.querySelector('#gotoPage').value = '2'; document.querySelector('#gotoPageForm').requestSubmit(); for (let i = 0; i < 10 && window.pageTurner.page !== 2; i++) await new Promise((r) => setTimeout(r, 20)); await new Promise((r) => setTimeout(r, 80)); return [window.pageTurner.page, window.pageTurner.view.shown.join('–'), document.querySelectorAll('.leaving').length]; });
      check('to page 2 while 1 and 2 show side by side: nothing is laid over them', same.join() === '2,1–2,0', same.join());
      await page.setViewportSize({ width: 1032, height: 1376 }); await page.waitForTimeout(500);

      // Edit pages: the page in the hand stays in the hand, the others make room once
      await page.click('.title-btn').catch(() => {}); await page.evaluate(() => document.querySelector('#editPagesBtn').click()); { const off = await page.evaluate(async () => { let most = 0; for (let i = 0; i < 12; i++) { await new Promise((r) => requestAnimationFrame(r)); const e = document.querySelector('#pagesPanel'), r = e.getBoundingClientRect(); if (r.width) most = Math.max(most, Math.abs(r.left + r.width / 2 - innerWidth / 2)); } return most; }); check('Edit pages opens where it is, in the middle', off < 2, off.toFixed(1)); } await page.waitForSelector('.pe-page img', { timeout: 15000 }); await page.waitForTimeout(600);
      const box = (n) => page.locator('.pe-page').nth(n).boundingBox(), one = await box(0), two = await box(1);
      await page.mouse.move(one.x + 40, one.y + 60); await page.mouse.down(); await page.mouse.move(one.x + 60, one.y + 60, { steps: 3 }); await page.mouse.move(two.x + 60, two.y + 60, { steps: 8 });
      let off = 0; const order = () => page.evaluate(() => [...document.querySelectorAll('.pe-page')].map((c) => c.dataset.glide.split(' ')[1]).join('')), orders = new Set([await order()]);
      for (let i = 0; i < 12; i++) { await page.mouse.move(two.x + 60 + (i % 3), two.y + 60); await page.waitForTimeout(30); orders.add(await order()); const r = await page.locator('.pe-page.lifted').boundingBox(); off = Math.max(off, Math.hypot(r.x - (two.x + 60 - 40), r.y - two.y)); }
      check('a page in the hand stays in the hand', off < 40, `${Math.round(off)} px`);
      check('... and the others change places once', orders.size === 1 && [...orders][0] === '2134', [...orders].join());
      await page.mouse.up(); await page.waitForTimeout(500);
      check('... and it lands in its place', (await order()) === '2134' && await page.evaluate(() => !document.querySelector('.lifted') && [...document.querySelectorAll('.pe-page')].every((c) => !c.style.transform)));
      // onto the last place and straight back to the third: it lands where it was let go, though the others are still moving
      const four = await box(3), three = await box(2), first = await box(0);
      await page.mouse.move(first.x + 40, first.y + 60); await page.mouse.down(); await page.mouse.move(first.x + 60, first.y + 60, { steps: 3 }); await page.mouse.move(four.x + 60, four.y + 60); await page.mouse.move(three.x + 60, three.y + 60); await page.mouse.up(); await page.waitForTimeout(500);
      check('let go in a hurry, a page lands under the finger', (await order()) === '1324', await order());
      // moved with the arrows, a page stays in view
      await page.setViewportSize({ width: 420, height: 560 }); await page.waitForTimeout(300);
      await page.locator('.pe-page').nth(0).click(); await page.waitForTimeout(350);
      for (let i = 0; i < 3; i++) { await page.evaluate(() => document.querySelector('.pagesedit [data-do="1"], #pagesPanel [data-do="1"]').click()); await page.waitForTimeout(500); }
      const seen = await page.evaluate(() => { const c = document.querySelector('.pe-page[aria-pressed="true"]').getBoundingClientRect(); return [Math.round(c.top), Math.round(c.bottom), innerHeight, document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2)?.closest('.pe-page')?.getAttribute('aria-pressed')]; });
      check('moved with the arrows, a page stays in view', seen[3] === 'true' && (await order()) === '3241', `${seen.join()} ${await order()}`);
      await page.setViewportSize({ width: 1032, height: 1376 });
      await page.keyboard.press('Escape'); await page.waitForTimeout(300);
      // two pages that give way to one go whole
      const cut = await page.evaluate(async () => { const { wipe } = await import('./motion.js'), s = document.createElement('div'), old = [0, 1].map(() => { const d = document.createElement('div'); d.style.cssText = 'width: 200px; height: 300px; flex: none'; return d; }); s.className = 'sheet'; s.style.cssText = 'position: fixed; left: 300px; top: 200px; width: 200px; height: 280px'; document.body.append(s); const c = wipe(s, old, [402, 300], false, () => {}); for (const e of [c, c.firstChild]) for (const a of e.getAnimations()) a.pause(), a.currentTime = 0; const r = [c, ...old].map((e) => { const q = e.getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom].map(Math.round).join(); }); s.remove(); return r.join(' '); });
      check('two pages that give way to one go whole', cut === '199,190,601,490 200,190,400,490 400,190,600,490', cut);
    }

    // a finger on the page: it comes along, and what happens is decided when it lets go
    const cdp = await ctx.newCDPSession(page), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' || type === 'touchCancel' ? [] : [{ x, y }] });
    await page.evaluate(() => document.addEventListener('pointerdown', (e) => { if (e.isTrusted) window.finger = e.pointerId; }, true));
    const drag = async (xs, ms = 12) => { await touch('touchStart', xs[0], 700); for (let i = 1; i < xs.length; i++) for (let k = 1; k <= 6; k++) { await touch('touchMove', xs[i - 1] + (xs[i] - xs[i - 1]) * k / 6, 700); await page.waitForTimeout(ms); } };
    const held = () => page.evaluate(() => { const s = document.querySelector('.stand .sheet, #sheet'), u = document.querySelector('.under'); return { x: Math.round(parseFloat(s.style.translate) || 0), under: u ? +u.querySelector('.page').dataset.page || 1 : 0, at: window.pageTurner.page }; });
    const goTo = async (n) => { await page.evaluate((n) => { document.querySelector('#gotoPage').value = n; document.querySelector('#gotoPageForm').requestSubmit(); }, String(n)); await page.waitForTimeout(700); };
    const go = async (name, at, xs, ms) => { await drag(xs, ms); await touch('touchEnd'); await page.waitForTimeout(800); x = await left(); check(say(name), clean(x, at) && await page.evaluate(() => !document.querySelector('.under') && !document.querySelector('#sheet').style.translate), JSON.stringify(x)); };
    await goTo(1); await drag([800, 500]); await page.waitForTimeout(80); let h = await held();
    check(say('a page follows the finger'), less ? h.x === 0 && !h.under : h.x < -230 && h.x > -310 && h.under > 0 && h.at === 1, JSON.stringify(h));
    await touch('touchEnd'); await page.waitForTimeout(800); x = await left(); check(say('... and turns when it is let go'), clean(x, 2), JSON.stringify(x));
    await go('pulled back to the right, the page before comes', 1, [300, 620]);
    await go('at the first page there is nothing before it', 1, [300, 620]);
    if (!less) await go('changed one’s mind: the page stays', 1, [800, 500, 790]);
    await go('a quick flick is enough', 2, [800, 700], 4);
    await goTo(4); await go('at the last page there is nothing after it', 4, [800, 450]);
    await goTo(1); await drag([800, 500]); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(150); await touch('touchEnd'); await page.waitForTimeout(800);
    x = await left(); check(say('the pedal while a finger holds the page: one page on, not two'), clean(x, 2), JSON.stringify(x));
    if (!less) { await goTo(1); await drag([800, 500]); await touch('touchCancel'); await page.waitForTimeout(700); x = await left(); check('taken away by the iPad, the page goes back', clean(x, 1) && !(await held()).x, JSON.stringify(x)); }

    // the app goes elsewhere at the very moment the finger lets go: there it is, not one page further
    await goTo(1); await drag([800, 500]); await page.evaluate(() => { document.querySelector('#gotoPage').value = '3'; document.querySelector('#gotoPageForm').requestSubmit(); const s = document.querySelector('.sheet > .page canvas'), up = new PointerEvent('pointerup', { bubbles: true, pointerId: window.finger, pointerType: 'touch', clientX: 500, clientY: 700 }); s.dispatchEvent(up); }); await touch('touchEnd'); await page.waitForTimeout(900);
    x = await left(); check(say('sent to page 3 as the finger lets go of page 1: page 3 it is, not one further'), clean(x, 3), JSON.stringify(x));
    // (page 3 asked for, page 2 still there: a swipe back in that moment must not take page 2 out of the sheet)
    await goTo(2); const there = await page.evaluate(() => { const c = document.querySelector('.sheet > .page canvas'), r = c.getBoundingClientRect(), at = { bubbles: true, pointerId: 78, pointerType: 'touch', isPrimary: true, clientY: r.top + 300 }; document.querySelector('#nextBtn').click(); c.dispatchEvent(new PointerEvent('pointerdown', { ...at, clientX: 300 })); for (const x of [330, 380, 430]) c.dispatchEvent(new PointerEvent('pointermove', { ...at, clientX: x })); return new Promise((r) => { Promise.resolve().then(() => 0).then(() => setTimeout(() => r(!!document.querySelector('.sheet > .page canvas')), 0)); c.dispatchEvent(new PointerEvent('pointercancel', { ...at, clientX: 430 })); }); });
    await page.waitForTimeout(900); x = await left(); check(say('a swipe while a page is still being drawn leaves no empty screen'), there && clean(x, 3), JSON.stringify(x));
    if (!less) {
      // the Pencil touches while a finger pulls: the page goes back
      await goTo(1); await drag([800, 500]); await page.evaluate(() => { const o = { bubbles: true, pointerId: 77, pointerType: 'pen', clientX: 500, clientY: 900, isPrimary: true }; const c = document.querySelector('.sheet > .page canvas'); c.dispatchEvent(new PointerEvent('pointerdown', o)); c.dispatchEvent(new PointerEvent('pointerup', { ...o, clientY: 780 })); }); await touch('touchEnd'); await page.waitForTimeout(800);
      x = await left(); h = await held(); check('the Pencil comes down while a finger holds the page: it goes back', clean(x, 1) && !h.x && !h.under, JSON.stringify([x, h]));
      // on its way back in, a page brings along what is marked on it: it doesn't move within its sheet
      await goTo(2); await drag([300, 560]); await touch('touchEnd'); const off = []; for (let i = 0; i < 8; i++) { off.push(await page.evaluate(() => { const s = document.querySelector('#sheet').getBoundingClientRect(), c = document.querySelector('.sheet > .page canvas').getBoundingClientRect(); return [Math.round(s.left), Math.round((c.left - s.left) * 10) / 10, window.pageTurner.page].join(':'); })); await page.waitForTimeout(25); }
      const one = off.filter((o) => o.endsWith(':1')).map((o) => o.split(':')); await page.waitForTimeout(600);
      check('a page that comes back brings its marks along', one.length > 2 && new Set(one.map((o) => o[1])).size === 1 && new Set(one.map((o) => o[0])).size > 1, off.join(' '));
      const come = await page.evaluate(async () => { const { glide } = await import('./motion.js'), b = document.createElement('div'); b.style.cssText = 'position:fixed;inset:0 auto auto 0;width:200px;height:200px'; const row = (n) => { const d = document.createElement('div'); d.dataset.glide = n; d.style.height = '20px'; return d; }; b.append(row('a'), row('b')); document.body.append(b); glide(b, () => b.append(row('c'))); const n = [...b.children].map((e) => e.getAnimations().length).join(''); glide(b, () => b.children[0].remove()); const g = document.querySelectorAll('.ghost').length; b.remove(); await new Promise((r) => setTimeout(r, 400)); return [n, g, document.querySelectorAll('.ghost').length].join(); });
      check('one put into a list is seen coming, one taken out is seen going', come === '001,1,0', come);
    }

    // a bar held down fills up; let go before it is full, nothing happens
    await goTo(1); const bar = await page.evaluate(() => { const r = document.querySelector('.sheet > .page canvas').getBoundingClientRect(); return [r.left + r.width * .5, r.top + r.height * .23]; });
    await touch('touchStart', ...bar); await page.waitForTimeout(330); const full = await page.evaluate(() => document.querySelectorAll('.hold-mark').length); await touch('touchEnd'); await page.waitForTimeout(500);
    check(say('a bar held down shows it, and lets go of it'), full === 1 && await page.evaluate(() => !document.querySelector('.hold-mark') && document.querySelector('#followBtn').getAttribute('aria-pressed') === 'false'), full);
    if (await page.evaluate(() => document.body.classList.contains('quiet'))) { await page.mouse.click(516, 900); await page.waitForTimeout(400); }

    // the dark disc is under the chosen tool, whatever is picked, and there is no copy of a word left lying about
    await page.click('#markBtn'); await page.waitForTimeout(500); const discs = [];
    for (const n of [3, 5, 1, 6, 0]) { await page.locator('.markbar .tools .tool-btn').nth(n).click(); await page.waitForTimeout(550); discs.push(await page.evaluate(() => { const r = document.querySelector('.markbar .tools'), b = r.querySelector('[aria-pressed="true"]'), c = getComputedStyle(r, '::before'); return Math.round(Math.abs(parseFloat(c.left) - b.offsetLeft) + Math.abs(parseFloat(c.top) - b.offsetTop - 2)); })); }
    check(say('the disc is under the chosen tool'), discs.every((d) => d < 2), discs.join()); await page.click('#markDone'); await page.waitForTimeout(400);
    const words = await page.evaluate(async () => { const { say } = await import('./motion.js'), b = document.querySelector('#followBtn'), l = b.querySelector('.lbl'), was = l.textContent; say(l, 'Stop'); const now = l.textContent; say(l, was); await new Promise((r) => setTimeout(r, 600)); return [now, l.textContent, document.querySelectorAll('.ghost').length, b.getAnimations().length].join(); });
    check(say('a button says its new word at once, and nothing of the old one stays'), words === 'Stop,Follow,0,0', words);

    // the mark of the chosen one glides to the next one in every row of choices, wherever it is (with less motion it is just there), and is under it in the end
    const rows = async (where, sel, again = 2) => { const r = await page.evaluate(async ([q, less]) => { const row = document.querySelector(q), l = [...row.querySelectorAll('button')].filter((b) => b.offsetWidth && !b.disabled), out = []; if (l.length < 2) return ['no choices']; l[0].click(); await new Promise((r) => setTimeout(r, 700));
        for (const b of [l[l.length - 1], l[0], l[1]]) { const at = () => { const c = getComputedStyle(row, '::before'); return c.content === 'none' ? NaN : parseFloat(c.left) + parseFloat(c.top) / 1e3; }, from = at(), seen = new Set([from]), t0 = performance.now(); b.click(); while (performance.now() - t0 < 700) { await new Promise((r) => requestAnimationFrame(r)); seen.add(at()); }
          const c = getComputedStyle(row, '::before'), off = Math.abs(parseFloat(c.left) + (row.clientWidth - parseFloat(c.right)) - 2 * b.offsetLeft - b.offsetWidth) / 2 + Math.abs(parseFloat(c.top) + parseFloat(c.height) / 2 - b.offsetTop - b.offsetHeight / 2); if (!(off < 1.5)) out.push(`${b.textContent || b.ariaLabel} ${off}`); if (b.getAttribute('aria-pressed') !== 'true') out.push(`${b.textContent || b.ariaLabel} not chosen`); if (less ? seen.size > 2 : seen.size < 4) out.push(`${b.textContent || b.ariaLabel} in ${seen.size} steps`); } return out; }, [sel, less]); if (r.length && again) return rows(where, sel, again - 1); check(say(`${where}: the mark ${less ? 'is at' : 'glides to'} the chosen one`), !r.length, r.join('; ')); };
    await page.click('#practiceBtn'); await page.waitForTimeout(350); await rows('which hand', '#handsChoice'); await page.evaluate(() => document.querySelector('#handsChoice button').click()); await page.evaluate(() => document.querySelector('#openMetro').click()); await page.waitForTimeout(350); await rows('clicks per beat', '#subdivChoice'); await page.click('#metroClose');
    await page.click('#practiceBtn'); await page.click('#historyBtn'); await page.waitForTimeout(350); await rows('history', '#historyTabs');
    const tall = await page.evaluate(async () => { const p = document.querySelector('#report'), b = [...document.querySelectorAll('#historyTabs button')], wait = (ms) => new Promise((r) => setTimeout(r, ms)), high = []; for (const k of [0, 2]) { b[k].click(); await wait(700); high.push(p.offsetHeight); } b[1].click(); await wait(60); b[2].click(); await wait(60); b[0].click(); await wait(420); const back = p.offsetHeight; b[1].click(); b[1].click(); await wait(700); return [back === high[0], !p.style.height, document.querySelectorAll('#takesBody > *').length]; });
    check(say('history tabs in a hurry: the panel is as high as what it shows, and nothing is in it twice'), tall.join() === 'true,true,1', tall.join()); await page.click('#reportClose');
    await page.click('#libraryBtn'); await page.waitForTimeout(700); await rows('library', '.lib-tabs'); await page.click('.lib-tab[data-tab="pieces"]'); await page.click('.lib-close'); await page.waitForTimeout(500);
    await page.click('#markBtn'); await page.waitForTimeout(500); for (const [tool, name, sel] of [['pen', 'ink', '#inkRow'], ['highlight', 'highlighter', '#hlRow'], ['finger', 'finger', '#digitRow .segmented'], ['stamp', 'stamps', '#stampRow']]) { await page.click(`[data-tool="${tool}"]`); await page.waitForTimeout(400); await rows(name, sel); }
    // the Fingering tool with the toolbar at the side: every finger can be tapped
    await page.click('[data-tool="finger"]'); for (const side of ['bottom', 'right']) { await page.evaluate(() => document.querySelector('#markGrip').click()); await page.waitForTimeout(500); if (side === 'right') { const ok = []; for (const n of [0, 4]) { await page.locator('#digitRow button').nth(n).click({ timeout: 3000 }).catch(() => {}); ok.push(await page.evaluate((k) => { const b = document.querySelectorAll('#digitRow button')[k], r = b.getBoundingClientRect(), m = document.querySelector('#markBar').getBoundingClientRect(); return b.getAttribute('aria-pressed') === 'true' && r.left >= m.left && r.right <= m.right; }, n)); } check(say('the toolbar at the side: every finger fits and can be chosen'), ok.join() === 'true,true', ok.join()); } } for (let i = 0; i < 2; i++) { await page.evaluate(() => document.querySelector('#markGrip').click()); await page.waitForTimeout(500); }
    // the toolbar changes its shape and its side, as fast as one can tap: one ground, and it is where the bar is
    for (const k of ['erase', 'stamp', 'finger', 'highlight', 'move', 'pen']) { await page.click(`[data-tool="${k}"]`); await page.waitForTimeout(40); } for (let i = 0; i < 4; i++) { await page.evaluate(() => document.querySelector('#markGrip').click()); await page.waitForTimeout(90); }
    const grounds = await page.evaluate(() => { const g = [...document.querySelectorAll('.ground')]; return g.length + (g.some((e) => /^rgba?\(0, 0, 0, 0\)$|transparent/.test(getComputedStyle(e).backgroundColor)) ? 10 : 0); }); await page.waitForTimeout(700);
    check(say('the toolbar in a hurry: one ground, none left over'), grounds <= (less ? 0 : 1) && await page.evaluate(() => { const b = document.querySelector('#markBar'); return !document.querySelector('.ground') && !b.classList.contains('bare') && b.dataset.dock === 'top' && !b.style.transition; }), grounds); await page.click('#markDone'); await page.waitForTimeout(400);
    // a foldout opens like a drawer; tapped again on its way, it turns back; its arrow says at once which way it goes
    await page.click('#viewBtn'); await page.click('#openHelp'); await page.waitForTimeout(350);
    const fold = await page.evaluate(async (less) => { const d = document.querySelector('#helpPanel details:not([open])'), s = d.querySelector('summary'), wait = (ms) => new Promise((r) => setTimeout(r, ms)), low = d.offsetHeight; s.click(); await wait(60); const mid = d.offsetHeight; await wait(500); const high = d.offsetHeight; s.click(); await wait(60); const back = d.offsetHeight; s.click(); await wait(500); const again = [d.open, d.offsetHeight === high]; s.click(); await wait(500); return [less || (mid > low && mid < high && back > low && back < high), ...again, !d.open, d.offsetHeight === low, !('shut' in d.dataset), high > low + 40].join(); }, less);
    check(say('a foldout opens and closes, also in a hurry'), fold === 'true,true,true,true,true,true,true', fold); await page.keyboard.press('Escape'); await page.waitForTimeout(300);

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
