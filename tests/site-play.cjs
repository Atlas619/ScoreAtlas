// The website's parts that can be touched: the piano under the iPad moves with the recording, "Now you play" follows the keys, a scanned bar
// can be heard, a page can be drawn on. NODE_PATH="$(npm root -g)" node tests/site-play.cjs
const { chromium } = require('playwright'), path = require('path'), { serve } = require('./serve.cjs');
const PORT = +process.env.PORT || 8771; let bad = 0;
const check = (name, ok, more = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${more !== '' ? `  (${more})` : ''}`); if (!ok) bad++; };
(async () => {
  const server = await serve(path.resolve(__dirname, '..'), PORT), browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const open = async (o) => { const c = await browser.newContext({ viewport: { width: 1194, height: 834 }, ...o }), p = await c.newPage(); p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message)); await p.goto(`http://localhost:${PORT}/site/index.html`); return p; };
  const page = await open();
  await page.waitForFunction(() => document.querySelectorAll('.piano .on').length > 0, null, { timeout: 8000 }).catch(() => {});
  const lit = await page.evaluate(async () => {
    const s = new Set(), all = [...document.querySelectorAll('.piano .wk, .piano .bk')];
    for (let i = 0; i < 20; i++) { document.querySelectorAll('.piano .on').forEach((k) => s.add(all.indexOf(k))); await new Promise((r) => setTimeout(r, 100)); }
    return s.size;
  });
  check('the piano has 88 keys and they go down as the recording was played', lit >= 6 && (await page.$$('.piano .wk, .piano .bk')).length === 88, `${lit} different keys in two seconds`);
  await page.click('#demo .pause'); await page.waitForTimeout(150);
  check('paused, the keys come up', (await page.$$('.piano .on')).length === 0);

  await page.locator('#try .keys').scrollIntoViewIfNeeded(); await page.waitForTimeout(500);
  const K = { C: 60, D: 62, E: 64, F: 65, G: 67, g: 55, x: 61 };
  const play = async (s) => {
    for (const c of s) {
      const b = await page.locator(`.keys [data-n="${K[c]}"]`).boundingBox();
      await page.mouse.move(b.x + b.width / 2, b.y + b.height * .85); await page.mouse.down(); await page.waitForTimeout(30); await page.mouse.up();
    }
  };
  const bar = () => page.$eval('#try .now', (x) => +x.textContent.slice(4)), shown = () => page.$$eval('#try .sheet', (s) => s.findIndex((x) => !x.matches('.before, .after')) + 1);
  const scene = await page.evaluate(() => document.querySelector('#try .keys').getBoundingClientRect().bottom - document.querySelector('#try .ipad').getBoundingClientRect().top);
  check('the page and the keys fit on the screen together', scene < 834 - 68, `${Math.round(scene)} of 834`);
  check('the pages are there', await page.$$eval('#try img', (x) => x.every((i) => i.complete && i.naturalWidth > 0)));
  await play('EEFGGFED'); check('played from the top it follows', (await bar()) === 2, `bar ${await bar()}`);
  await play('CxCDEEDD'); check('a wrong note does no harm', (await bar()) === 4, `bar ${await bar()}`);
  await play('EEFGGFEDCCDEDC'); check('on in the same way', (await bar()) === 8 && (await shown()) === 1, `bar ${await bar()}`);
  await play('C'); await page.waitForTimeout(700); check('the page turns by itself at its last note', (await shown()) === 2 && (await bar()) === 8);
  await play('DDEC'); check('and it goes on there', (await bar()) === 9, `bar ${await bar()}`);
  await play('EEFGGFEDCCDEED'); check('back to the top without a word: found again, page and all', (await bar()) === 4 && (await shown()) === 1, `bar ${await bar()}, page ${await shown()}`);
  await play('DEFECDEFED'); check('and a skip ahead', (await bar()) === 11 && (await shown()) === 2, `bar ${await bar()}`);
  await play('CDgEEFGGFEDCCDEDCC'); check('at the end it says so', /whole piece/.test(await page.textContent('#try .say')) && (await bar()) === 16);
  await play('E'); check('and begins again', (await bar()) === 1 && (await shown()) === 1, `bar ${await bar()}`);
  for (const k of 'hjkk') await page.keyboard.press(k);
  check('a computer’s keys play too', (await bar()) === 2, `bar ${await bar()}`);
  await page.waitForTimeout(700); // (the page is still coming back)
  const box = await page.locator('#try .sheet').first().boundingBox(); await page.mouse.click(box.x + box.width * .85, box.y + box.height * .8);
  check('a tapped bar is gone to', (await bar()) === 8 && (await page.locator('.keys .next').getAttribute('data-n')) === '62', `bar ${await bar()}`);
  await page.click('#try .listen'); await page.waitForTimeout(3400);
  check('it can play by itself', (await bar()) === 9 && (await shown()) === 2 && (await page.textContent('#try .listen')).trim() === 'Stop', `bar ${await bar()}`);
  await page.click('#try .listen'); check('and stop', (await page.textContent('#try .listen')).trim() === 'Play it for me' && !(await page.$$('.keys .on')).length);
  check('all twenty keys sound', await page.evaluate(async () => {
    const b = await fetch('img/keys.mp3').then((r) => r.arrayBuffer()), a = await new OfflineAudioContext(1, 1, 32000).decodeAudioData(b), x = a.getChannelData(0);
    const loud = (k) => { let m = 0; for (let i = Math.round((k * 2.4 + .045) * a.sampleRate); i < (k * 2.4 + .4) * a.sampleRate; i++) m = Math.max(m, Math.abs(x[i])); return m; };
    return a.duration > 47.9 && [...Array(20).keys()].every((k) => loud(k) > .3);
  }));

  await page.locator('.found').scrollIntoViewIfNeeded(); await page.waitForTimeout(1200);
  check('every bar of the scan is a button', (await page.$$('.found button')).length === 11 && (await page.$eval('.found button:nth-of-type(11)', (b) => getComputedStyle(b).opacity)) === '1');
  const asked = page.waitForRequest('**/etude.m4a', { timeout: 3000 }).catch(() => null); await page.click('.found button:nth-of-type(5)');
  check('and asks for its sound', !!(await asked));

  await page.locator('.paper').scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
  const p = await page.locator('.paper').boundingBox();
  const stroke = async () => { await page.mouse.move(p.x + 60, p.y + 120); await page.mouse.down(); for (let i = 1; i < 12; i++) await page.mouse.move(p.x + 60 + i * 12, p.y + 120 + 20 * Math.sin(i)); await page.mouse.up(); };
  await stroke(); await page.click('[data-pen="high"]'); await page.click('[data-color="#0b57b7"]'); await stroke();
  const drawn = JSON.stringify(await page.$$eval('.mine path', (x) => x.map((l) => [l.getAttribute('class'), l.getAttribute('stroke'), l.getTotalLength() > 100])));
  check('the page can be drawn on, in colors, with the highlighter', drawn === '[["pen","#c62626",true],["high","#0b57b7",true]]', drawn);
  await page.click('.undo'); await page.click('.undo'); check('and undone', !(await page.$$('.mine path')).length && (await page.isDisabled('.undo')));
  check('no page errors', !page.errors.length, page.errors.join(' | '));

  // a phone: a finger on a key plays, a finger on the drawing page scrolls until a pen is picked
  const phone = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await phone.locator('#try .keys').scrollIntoViewIfNeeded(); await phone.waitForTimeout(400);
  const wide = await phone.$$eval('.keys .wk', (k) => k.map((x) => x.getBoundingClientRect().width).filter(Boolean)), over = await phone.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check('on a phone the keys are wide enough for a finger, and nothing sticks out', wide.length === 9 && wide[0] > 34 && over === 0, `${wide.length} keys of ${Math.round(wide[0])}, ${over}`);
  for (const n of [64, 64, 65, 67, 67]) await phone.locator(`.keys [data-n="${n}"]`).tap({ position: { x: 12, y: 120 } });
  check('and play', (await phone.textContent('#try .now')) === 'Bar 2', await phone.textContent('#try .now'));
  check('the drawing page lets a finger scroll until a pen is picked', await phone.evaluate(() => { const f = () => getComputedStyle(document.querySelector('.ink')).touchAction, a = f(); document.querySelector('[data-pen="pen"]').click(); return a === 'auto' && f() === 'none'; }));
  check('no page errors there', !phone.errors.length, phone.errors.join(' | '));
  await browser.close(); server.close(); console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
})();
