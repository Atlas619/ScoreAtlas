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
  await play('C'); const back = await shown(); await page.waitForTimeout(600); check('its last note once more: the next page stays', back === 2 && (await shown()) === 2);
  await play('DDEC'); check('and it goes on there', (await bar()) === 9, `bar ${await bar()}`);
  await play('EEFGGFEDCCDEED'); check('back to the top without a word: found again, page and all', (await bar()) === 4 && (await shown()) === 1, `bar ${await bar()}, page ${await shown()}`);
  await play('DEFECDEFED'); check('and a skip ahead', (await bar()) === 11 && (await shown()) === 2, `bar ${await bar()}`);
  await play('CDgEEFGGFEDCCDEDCC'); check('at the end it says so', /whole piece/.test(await page.textContent('#try .say')) && (await bar()) === 16);
  await play('E'); check('and begins again', (await bar()) === 1 && (await shown()) === 1, `bar ${await bar()}`);
  for (const k of 'hjkk') await page.keyboard.press(k);
  check('a computer’s keys play too', (await bar()) === 2, `bar ${await bar()}`);
  await page.waitForTimeout(700); // (the page is still coming back)
  const box = await page.locator('#try .sheet').first().boundingBox(); await page.mouse.click(box.x + box.width * .85, box.y + box.height * .8);
  check('a screen reader hears which key is next', (await page.getAttribute('.keys .next', 'aria-label')) === 'D 4, next' && new Set(await page.$$eval('.keys button', (k) => k.map((x) => x.getAttribute('aria-label')))).size === 20);
  check('a tapped bar is gone to', (await bar()) === 8 && (await page.locator('.keys .next').getAttribute('data-n')) === '62', `bar ${await bar()}`);
  await page.click('#try .leaf.on'); await page.waitForTimeout(600);
  check('the right side turns the page and begins at its top', (await shown()) === 2 && (await bar()) === 9 && (await page.isDisabled('#try .leaf.on')), `bar ${await bar()}`);
  await page.click('#try .leaf.back'); await page.waitForTimeout(600);
  check('the left side turns it back', (await shown()) === 1 && (await bar()) === 1 && (await page.isDisabled('#try .leaf.back')), `bar ${await bar()}`);
  await play('EEFGG'); check('and the keys go on from there', (await bar()) === 2, `bar ${await bar()}`);
  const now = await page.locator('#try .sheet').first().boundingBox(); await page.mouse.click(now.x + now.width * .82, now.y + now.height * .8); // (the page may have scrolled)
  await page.click('#try .listen'); await page.waitForTimeout(3400);
  check('it can play by itself', (await bar()) === 9 && (await shown()) === 2 && (await page.textContent('#try .listen')).trim() === 'Stop', `bar ${await bar()}`);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  check('and it stops when the page is left', (await page.textContent('#try .listen')).trim() === 'Play it for me'); await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
  await page.keyboard.down('a'); await page.evaluate(() => dispatchEvent(new Event('blur'))); check('a key held while the window goes away comes up', !(await page.$$('.keys .on')).length); await page.keyboard.up('a');
  await page.click('#try .listen'); await page.waitForTimeout(400); await page.click('#try .listen'); check('and stop', (await page.textContent('#try .listen')).trim() === 'Play it for me' && !(await page.$$('.keys .on')).length);
  check('all twenty keys sound', await page.evaluate(async () => {
    const b = await fetch('img/keys.mp3').then((r) => r.arrayBuffer()), a = await new OfflineAudioContext(1, 1, 32000).decodeAudioData(b), x = a.getChannelData(0);
    const loud = (k) => { let m = 0; for (let i = Math.round((k * 2.4 + .045) * a.sampleRate); i < (k * 2.4 + .4) * a.sampleRate; i++) m = Math.max(m, Math.abs(x[i])); return m; };
    return a.duration > 47.9 && [...Array(20).keys()].every((k) => loud(k) > .3);
  }));

  await page.locator('.found').scrollIntoViewIfNeeded(); await page.waitForTimeout(1200);
  const scanned = await page.$$eval('.found button', (b) => [b.length, getComputedStyle(b[b.length - 1]).opacity, Math.round(Math.min(...b.map((x) => x.getBoundingClientRect().height)))]);
  check('every whole bar of the scan is a button', scanned[0] === 8 && scanned[1] === '1' && scanned[2] > 40, scanned.join(', '));
  const playing = () => page.$$eval('.found button', (b) => b.findIndex((x) => x.classList.contains('on')));
  await page.click('.found button:nth-of-type(3)'); await page.click('.found button:nth-of-type(5)'); await page.waitForTimeout(500);
  check('a quick second tap is the one that counts', (await playing()) === 4);
  await page.waitForTimeout(2200); check('and it ends with its bar', (await playing()) === -1); // (bar 5 lasts 1.8 s)
  await page.focus('.found button:last-of-type'); check('the picture stays where it is when the last bar has the focus', await page.$eval('.found', (f) => f.scrollTop === 0 && f.parentElement.scrollTop === 0)); await page.click('.found button:nth-of-type(5)'); await page.waitForTimeout(200);
  await page.click('#try .listen'); await page.waitForTimeout(300); check('one music at a time: the tune ends the bar', !(await page.$$('.found .on')).length && (await page.textContent('#try .listen')).trim() === 'Stop');
  await page.click('#demo .listen'); await page.waitForTimeout(400); check('and the étude ends the tune', (await page.textContent('#try .listen')).trim() === 'Play it for me' && (await page.getAttribute('#demo .listen', 'aria-pressed')) === 'true');
  await page.click('.found button:nth-of-type(2)'); check('and a bar ends the étude', (await page.getAttribute('#demo .listen', 'aria-pressed')) === 'false'); await page.click('.found button:nth-of-type(2)');

  await page.locator('.paper').scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
  const p = await page.locator('.paper').boundingBox();
  const stroke = async () => { await page.mouse.move(p.x + 60, p.y + 120); await page.mouse.down(); for (let i = 1; i < 12; i++) await page.mouse.move(p.x + 60 + i * 12, p.y + 120 + 20 * Math.sin(i)); await page.mouse.up(); };
  await stroke(); await page.click('[data-pen="high"]'); await page.click('[data-color="#0b57b7"]'); await stroke();
  const drawn = JSON.stringify(await page.$$eval('.mine path', (x) => x.map((l) => [l.getAttribute('class'), l.getAttribute('stroke'), l.getTotalLength() > 100])));
  check('the page can be drawn on, in colors, with the highlighter', drawn === '[["pen","#c62626",true],["high","#0b57b7",true]]', drawn);
  await page.click('.undo'); await page.click('.undo'); check('and undone', !(await page.$$('.mine path')).length && (await page.isDisabled('.undo')));
  const palm = await page.evaluate(() => {
    const ink = document.querySelector('.ink'), r = ink.getBoundingClientRect(), n = () => document.querySelectorAll('.mine path').length; ink.setPointerCapture = () => {};
    const at = (type, id, kind, x) => ink.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: id, pointerType: kind, clientX: r.x + x, clientY: r.y + 100 }));
    at('pointerdown', 7, 'touch', 200); at('pointerdown', 8, 'pen', 40); at('pointermove', 8, 'pen', 90); at('pointercancel', 7, 'touch', 200); at('pointermove', 8, 'pen', 240); at('pointerup', 8, 'pen', 240);
    const l = document.querySelector('.mine path'), out = [n(), Math.round(l.getTotalLength() * r.width / 1400)]; document.querySelector('.undo').click(); return out;
  });
  check('a resting palm neither draws nor cuts the pencil’s stroke', palm[0] === 1 && Math.abs(palm[1] - 200) < 4, palm.join(' line, long '));
  check('no page errors', !page.errors.length, page.errors.join(' | '));

  // a slow connection: the first page starts once it is there, and is turned only when the next one is
  const weak = await browser.newPage(); let let2; const wait2 = new Promise((r) => { let2 = r; }); await weak.route('**/etude-2.webp', async (r) => { await wait2; r.continue(); });
  await weak.goto(`http://localhost:${PORT}/site/index.html`, { waitUntil: 'domcontentloaded' }); await weak.waitForTimeout(9500);
  const first = () => weak.$$eval('#demo .sheet', (s) => s.findIndex((x) => !x.matches('.before, .after')) + 1), kept = await first(); let2(); await weak.waitForTimeout(1200);
  check('no blank page is ever turned to', kept === 1 && (await first()) === 2, `page ${kept}, then ${await first()}`); await weak.close();
  // a slow or lost connection: the keys that are no longer held stay silent, and a failed sound is asked for again
  const slow = await browser.newPage(); let asks = 0, go; const gate = new Promise((r) => { go = r; });
  await slow.addInitScript(() => { window.rings = 0; const s = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { window.rings++; return s.apply(this, a); }; });
  await slow.route('**/keys.mp3', async (r) => { asks++; if (asks === 1) return r.abort(); await gate; r.continue(); });
  await slow.goto(`http://localhost:${PORT}/site/index.html`); await slow.locator('#try .keys').scrollIntoViewIfNeeded(); await slow.waitForTimeout(500);
  for (const k of 'hhj') { await slow.keyboard.press(k); await slow.waitForTimeout(60); } await slow.keyboard.down('k'); go(); await slow.waitForTimeout(900);
  check('a sound that failed is asked for again, and only the key still held rings when it comes', asks === 2 && (await slow.evaluate(() => window.rings)) === 1, `${asks} asked, ${await slow.evaluate(() => window.rings)} rang`); await slow.close();

  // a phone: a finger on a key plays, a finger on the drawing page scrolls until a pen is picked
  const phone = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await phone.locator('#try .keys').scrollIntoViewIfNeeded(); await phone.waitForTimeout(400);
  const wide = await phone.$$eval('.keys .wk', (k) => k.map((x) => x.getBoundingClientRect().width).filter(Boolean)), over = await phone.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check('on a phone the keys are wide enough for a finger, and nothing sticks out', wide.length === 9 && wide[0] > 34 && over === 0, `${wide.length} keys of ${Math.round(wide[0])}, ${over}`);
  for (const n of [64, 64, 65, 67, 67]) await phone.locator(`.keys [data-n="${n}"]`).tap({ position: { x: 12, y: 120 } });
  for (const [w, h] of [[320, 568], [667, 290]]) { await phone.setViewportSize({ width: w, height: h }); await phone.waitForTimeout(150); const out = await phone.evaluate(() => { const a = document.querySelector('.tools').getBoundingClientRect(), b = document.querySelector('.paper').getBoundingClientRect(); return [Math.round(a.left - b.left), Math.round(b.right - a.right), document.documentElement.scrollWidth - innerWidth]; }); check(`the marking buttons fit at ${w} by ${h}`, out[0] >= 0 && out[1] >= 0 && out[2] === 0, out.join(', ')); }
  await phone.setViewportSize({ width: 390, height: 844 });
  check('and play', (await phone.textContent('#try .now')) === 'Bar 2', await phone.textContent('#try .now'));
  check('the drawing page lets a finger scroll until a pen is picked', await phone.evaluate(() => { const f = () => getComputedStyle(document.querySelector('.ink')).touchAction, a = f(); document.querySelector('[data-pen="pen"]').click(); return a === 'auto' && f() === 'none'; }));
  await phone.setViewportSize({ width: 844, height: 390 }); await phone.locator('.paper').scrollIntoViewIfNeeded(); await phone.waitForTimeout(300);
  const side = await phone.$eval('.paper', (x) => { const r = x.getBoundingClientRect(); return [Math.round(r.height), Math.round(r.left)]; });
  await phone.evaluate(() => { document.querySelector('[data-pen="pen"]').getAttribute('aria-pressed') === 'true' || document.querySelector('[data-pen="pen"]').click(); scrollBy(0, 900); }); await phone.waitForTimeout(400);
  check('held sideways the page to draw on leaves room to scroll, and the pen is put away with it', side[0] < 320 && side[1] > 60 && !(await phone.$('.marking')), side.join(' high, room '));
  // the sign at the end: its globe turns by itself, and with a finger; with reduced motion only with a finger
  for (const reducedMotion of ['no-preference', 'reduce']) {
    const q = await open({ reducedMotion }), lon = () => q.$eval('.sign [data-lon="0"]', (l) => l.getAttribute('d')); await q.locator('.sign').scrollIntoViewIfNeeded(); await q.waitForSelector('.sign svg'); await q.waitForTimeout(300);
    const a = await lon(); await q.waitForTimeout(700); const b = await lon(), r = await q.locator('.sign svg').boundingBox(); await q.mouse.move(r.x + 70, r.y + 80); await q.mouse.down(); await q.mouse.move(r.x + 130, r.y + 80, { steps: 4 }); await q.waitForTimeout(200); const c = await lon(); await q.mouse.up();
    check(`the globe at the end turns (${reducedMotion})`, (a !== b) === (reducedMotion !== 'reduce') && b !== c && !/NaN|Infinity/.test(c) && !q.errors.length, q.errors.join(' | ')); await q.context().close();
  }
  check('no page errors there', !phone.errors.length, phone.errors.join(' | '));

  // your own piano: a made-up take of the tune, played through a pretend microphone (only Chrome's engine has one)
  // the markings on the page are written once, all of them, and with less motion they are simply there; the disc is under the pen
  for (const reducedMotion of ['no-preference', 'reduce']) {
    const p = await browser.newPage({ viewport: { width: 1194, height: 834 }, reducedMotion }), bad = []; p.on('pageerror', (e) => bad.push(e.message)); await p.goto(`http://localhost:${PORT}/site/index.html`);
    await p.evaluate(() => document.querySelector('.paper').scrollIntoView({ block: 'center' })); await p.waitForTimeout(4200);
    const got = await p.evaluate(() => { const w = document.querySelector('.written'); return [w.tagName, w.querySelectorAll('path').length, [...w.querySelectorAll('path')].every((e) => getComputedStyle(e).visibility === 'visible' && getComputedStyle(e).clipPath !== 'inset(-9px 100% -9px 0px)'), w.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length].join(); });
    check(`${reducedMotion === 'reduce' ? 'less motion: the markings are there' : 'the markings are written'}`, got === (reducedMotion === 'reduce' ? 'IMG,0,true,0' : 'DIV,3,true,0') && !bad.length, got + bad.join());
    for (const n of ['pen', 'high']) await p.click(`.tools [data-pen=${n}]`), await p.waitForTimeout(500);
    const disc = await p.evaluate(() => { const r = document.querySelector('.tools'), b = r.querySelector('[data-pen=high]'), c = getComputedStyle(r, '::before'); return [c.opacity, Math.round(parseFloat(c.left) - b.offsetLeft)].join(); });
    check('the disc is under the marker', disc === '1,0', disc); await p.close();
  }
  if (browser.browserType().name() === 'chromium') {
    const { synthesize } = await import('../engine/synth.js'), fs = require('fs'), wav = path.join(require('os').tmpdir(), `site-play-${process.pid}.wav`), T = [64, 64, 65, 67, 67, 65, 64, 62, 60, 60, 62, 64, 64, 62, 62], D = [...Array(12).fill(.6), .9, .3, 1.2];
    let t = 1.5; const x = synthesize(T.map((midi, i) => { const n = { midi, t0: t, t1: t + D[i] * .95 }; t += D[i]; return n; }), 44100), b = Buffer.alloc(44 + x.length * 2);
    b.write('RIFF', 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(44100, 24); b.writeUInt32LE(88200, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(x.length * 2, 40);
    const loud = x.reduce((a, v) => Math.max(a, Math.abs(v)), 0); x.forEach((v, i) => b.writeInt16LE(Math.round((v / loud * .5 + (Math.random() - .5) * .002) * 32000), 44 + i * 2)); fs.writeFileSync(wav, b);
    const other = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${wav}%noloop`] }), p = await (await other.newContext({ viewport: { width: 1194, height: 834 }, permissions: ['microphone'] })).newPage(); p.errors = [];
    await p.addInitScript(() => { Object.defineProperty(navigator, 'audioSession', { value: { type: 'auto' } }); const get = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); navigator.mediaDevices.getUserMedia = async (a) => { const s = await get(a); window.track = s.getAudioTracks()[0]; return s; }; });
    p.on('pageerror', (e) => p.errors.push(e.message));
    const asked = []; p.on('request', (r) => asked.push(r.url().split('/site/')[1])); await p.goto(`http://localhost:${PORT}/site/index.html`); await p.locator('#try .own').scrollIntoViewIfNeeded(); await p.waitForTimeout(400);
    check('nothing for the microphone is loaded before it is asked for', !asked.some((u) => /^ear\//.test(u || '')));
    await p.click('.own .btn'); const seen = []; for (let i = 0; i < 125; i++) { await p.waitForTimeout(100); const n = +(await p.textContent('#try .now')).slice(4); if (seen[seen.length - 1] !== n) seen.push(n); }
    check('it listens to a real piano, bar for bar', /^1 2 3 4( 5( 4)?)?$/.test(seen.join(' ')), seen.join(' ')); // (after the last note it may look one bar ahead for a moment)
    const told = await p.evaluate(() => { const say = () => document.querySelector('#try .say').textContent, t = window.track; t.onmute(); const a = say(); t.onunmute(); return [a, say(), navigator.audioSession.type]; });
    check('a microphone taken away for a while is said, and that it is back', /Something else/.test(told[0]) && /^Listening/.test(told[1]) && told[2] === 'play-and-record', told.join(' | '));
    check('the button says how to stop, and stops', (await p.textContent('.own .btn')).trim() === 'Stop listening'); await p.click('.own .btn');
    check('and the iPad plays the other sounds as before', (await p.evaluate(() => navigator.audioSession.type)) === 'auto');
    check('stopped, it is as before', (await p.textContent('.own .btn')).trim() === 'Use my own piano' && /blue dot/.test(await p.textContent('#try .say')) && !p.errors.length, p.errors.join(' | '));
    const dot = () => p.$eval('.keys .next', (k) => k.dataset.n); await p.locator(`.keys [data-n="${await dot()}"]`).first().click({ position: { x: 12, y: 120 } }); check('and the keys go on from where the piano stopped', /^Bar [45]$/.test(await p.textContent('#try .now')), await p.textContent('#try .now'));
    await p.evaluate(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', 'NotAllowedError')); }); await p.click('.own .btn'); await p.waitForTimeout(400);
    check('a microphone that is not allowed is explained', /blocked/.test(await p.textContent('#try .say')) && (await p.getAttribute('.own .btn', 'aria-pressed')) === 'false');
    await other.close(); fs.unlinkSync(wav);
    // the ear alone: a voice (its pitch glides, with overtones) moves nothing; a tapped note counts only until the place is found
    const { Ear } = await import('../site/ear/ear.js'), { FeatureExtractor } = await import('../engine/features.js'), tune = T.map((n, i) => ({ n, d: D[i] / .6, bar: i < 4 ? 0 : i < 8 ? 1 : i < 12 ? 2 : 3 }));
    const listen = (ear, y) => { const seen = []; const fx = new FeatureExtractor(44100, (f) => seen.push(ear.push(f))); for (let i = 0; i < y.length; i += 1024) fx.push(y.subarray(i, i + 1024)); return seen; };
    let turn = 0; const voice = Float32Array.from({ length: 44100 * 8 }, (_, i) => { const s = i / 44100; turn += 2 * Math.PI * (135 + 38 * Math.sin(s * 5.1) + 17 * Math.sin(s * 12.7)) / 44100; let v = (Math.random() - .5) * .002; for (let h = 1; h < 9; h++) v += .05 / h * Math.sin(turn * h) * (.6 + .4 * Math.sin(s * 9)); return v; });
    const ear = new Ear(tune); ear.from(8, 0); check('somebody talking moves nothing', listen(ear, voice).every((i) => i < 0) && ear.tapped === 8);
    const found = listen(ear, Float32Array.from(x, (v) => v / loud * .5 + (Math.random() - .5) * .002)); check('and then the piano is found, wherever a note was tapped', Math.max(...found) === 14 && found.find((i) => i >= 0) < 4 && ear.tapped === -1, `first note ${found.find((i) => i >= 0)}, last ${Math.max(...found)}`);
  }
  await browser.close(); server.close(); console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
})();
