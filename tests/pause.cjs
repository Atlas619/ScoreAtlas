// Pause and Resume while following: the microphone off, the time standing still, one session in the history with the same
// time to the second; leaving the app pauses and saves. On an iPad's, an iPhone's and a computer's screen.
//   NODE_PATH="$(npm root -g)" node tests/pause.cjs   (needs tests/output/scores/warmups_play.wav)
const { chromium } = require('playwright');
const path = require('path'), { serve } = require('./serve.cjs');
const WAV = path.join(__dirname, 'output/scores/warmups_play.wav');
let failed = 0;
const check = (n, ok, d = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${n}${d !== '' ? ` (${d})` : ''}`); if (!ok) failed++; };
(async () => {
  const server = await serve(path.join(__dirname, '..'));
  const b = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${WAV}`] });
  const errors = [];
  for (const [device, width, height] of [['iPad', 834, 1194], ['iPhone', 402, 874], ['computer', 1440, 900]]) {
    const ctx = await b.newContext({ viewport: { width, height }, permissions: ['microphone'], hasTouch: true });
    const page = await ctx.newPage(); page.on('pageerror', (e) => errors.push(`${device}: ${e.message}`));
    await page.addInitScript(() => {
      localStorage.setItem('pt-test-quiet', '1'); localStorage.setItem('pt-test-sample', '1');
      window.streams = []; window.slowMic = 0;
      // (Safari's engine has no fake microphone: a pretend one that plays the same sound)
      if (!/Chrome/.test(navigator.userAgent)) Object.defineProperty(navigator, 'mediaDevices', { value: new EventTarget() }); // (its own forgets what is put on it)
      const real = /Chrome/.test(navigator.userAgent), get = real ? navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices) : async () => {
        window.sound = window.sound || await new OfflineAudioContext(1, 1, 44100).decodeAudioData(await (await fetch('/tests/output/scores/warmups_play.wav')).arrayBuffer());
        const track = { readyState: 'live', stop() { this.readyState = 'ended'; } }; return { getTracks: () => [track], getAudioTracks: () => [track] };
      };
      if (!real) AudioContext.prototype.createMediaStreamSource = function () { const src = this.createBufferSource(); src.buffer = window.sound; src.start(); return src; };
      navigator.mediaDevices.getUserMedia = async (c) => { await new Promise((r) => setTimeout(r, window.slowMic)); const s = await get(c); window.streams.push(s); return s; };
    });
    await page.goto(`http://localhost:${process.env.PORT || 8765}/`);
    await page.waitForFunction(() => /Sheet music: 64 measures/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 60000 });
    if (await page.isVisible('#tour')) await page.click('#tourNext');
    const now = () => page.evaluate(() => { const t = window.pageTurner; return { mode: t.mode, paused: t.paused, clock: t.audioTime, bar: t.followBar, quiet: t.quiet, time: document.querySelector('#sessionTime').textContent, says: document.querySelector('#modeText').textContent, live: window.streams.filter((s) => s.getTracks().some((x) => x.readyState === 'live')).length }; });
    const history = () => page.evaluate(() => new Promise((done) => { const open = indexedDB.open('page-turner'); open.onsuccess = () => { const all = open.result.transaction([...open.result.objectStoreNames]), out = []; for (const n of open.result.objectStoreNames) { const c = all.objectStore(n).openCursor(); c.onsuccess = () => { const r = c.result; if (!r) return; if (/\|practice$/.test(String(r.key))) out.push(...(r.value.sessions || (r.value.lesson && r.value.lesson.sessions) || [])); r.continue(); }; } all.oncomplete = () => done(out); }; }));
    const fits = () => page.evaluate(() => { const p = document.querySelector('#player').getBoundingClientRect(), kids = [...document.querySelectorAll('#player > *')].filter((e) => e.checkVisibility()).map((e) => e.getBoundingClientRect()); return p.left >= 0 && p.right <= innerWidth && kids.every((k, i) => k.left >= p.left - 1 && k.right <= p.right + 1 && (!i || k.left >= kids[i - 1].right - 1)); });
    const leave = (hidden) => page.evaluate((h) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') }); document.dispatchEvent(new Event('visibilitychange')); }, hidden);

    check(`${device}: at rest, no time and no Pause`, (await page.isHidden('#sessionTime')) && (await page.isHidden('#pauseBtn')));
    await page.click('#followBtn');
    await page.waitForFunction(() => window.pageTurner.audioTime > 13 && window.pageTurner.followBar !== null && window.pageTurner.quiet, null, { timeout: 60000 }).catch(async (e) => { console.log(`FAIL ${device}: it never follows`, JSON.stringify(await now()), await page.textContent('#earNote'), await page.evaluate(() => navigator.mediaDevices.getUserMedia({}).then((s) => new AudioContext().createMediaStreamSource(s), (e) => e).then((x) => String(x), (e) => String(e)))); throw e; });
    await page.waitForTimeout(500);
    const going = await now();
    check(`${device}: the time runs, also in the corner`, Math.abs(Math.floor(going.clock) - +going.time.split(':')[1]) <= 1 && (await page.isVisible('#sessionTime')) && (await fits()), JSON.stringify(going));
    await page.click('#pauseBtn'); await page.waitForTimeout(700);
    const at = await now(); await page.waitForTimeout(2500); const later = await now();
    check(`${device}: Pause: the microphone is off, the time and the bar stand still, the controls show`, at.live === 0 && at.paused && at.says === 'Paused' && !at.quiet && at.clock === later.clock && at.time === later.time && [0, 1].includes(at.bar - going.bar) && (await page.isVisible('.measure-mark')), JSON.stringify(later));
    check(`${device}: ... with Resume and Stop`, (await page.getByRole('button', { name: 'Resume', exact: true }).isVisible()) && (await page.getByRole('button', { name: 'Stop', exact: true }).isVisible()) && (await fits()));
    const kept = await history();
    check(`${device}: ... and what was played is in the history already, with that time`, kept.length === 1 && `0:${kept[0].seconds}` === later.time, kept.map((s) => s.seconds).join());
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${device}-paused.png` });
    // looking ahead while paused: the highlight stays with its bar, not with its place on the screen
    const mark = () => page.evaluate(() => { const m = document.querySelector('.measure-mark'), r = m.getBoundingClientRect(); return m.hidden ? null : [r.left, r.top, r.width].map(Math.round).join(); }), turnTo = async (id, n) => { await page.evaluate((i) => document.querySelector(i).click(), id); await page.waitForFunction((k) => window.pageTurner.page === k, n); await page.waitForTimeout(700); };
    const look = async () => { await turnTo('#nextBtn', 2); const ahead = await mark(); await turnTo('#prevBtn', 1); return [ahead, await mark()]; };
    const had = await mark(), [first, there] = await look(), [ahead, back] = await look(); // (the highlight is drawn at every second look at the sound: paused right as a bar began, it goes to that bar at the first turn, seen in Safari's engine)
    check(`${device}: a page turned while paused has no highlight on it, and it is back in its place afterwards`, !!had && !!there && first === null && ahead === null && back === there, [had, first, there, ahead, back].join('; '));
    // locked for performing, Resume stays in reach
    await page.evaluate(() => document.querySelector('#lockBtn').click()); await leave(true); await leave(false);
    await page.hover('#unlockBtn'); await page.mouse.down(); await page.waitForTimeout(1100); await page.mouse.up(); await page.waitForTimeout(500);
    check(`${device}: locked and unlocked while paused: Resume is there`, await page.isVisible('#pauseBtn'));
    // Resume, Pause, Resume at once, while the microphone is still starting: it is on once, and off after a Pause
    await page.evaluate(() => { window.slowMic = 400; const p = document.querySelector('#pauseBtn'); p.click(); p.click(); });
    await page.waitForTimeout(1200);
    check(`${device}: Resume and Pause at once: the microphone doesn't stay on`, (await now()).live === 0 && (await now()).paused);
    await page.evaluate(() => { const p = document.querySelector('#pauseBtn'); p.click(); p.click(); p.click(); window.slowMic = 0; });
    await page.waitForFunction((t) => window.pageTurner.audioTime > t + 3, later.clock, { timeout: 15000 });
    const on = await now();
    check(`${device}: Resume goes on from the same moment, with one microphone`, on.live === 1 && !on.paused && on.mode === 'follow' && on.clock < later.clock + 8, JSON.stringify(on));
    if (process.env.SHOTS) { await page.waitForTimeout(3500); await page.screenshot({ path: `${process.env.SHOTS}/${device}-corner.png` }); }
    // the app left, or the screen locked: paused and saved
    await leave(true); await page.waitForTimeout(300);
    const away = await now(), saved = await history();
    check(`${device}: leaving the app pauses and saves, still one session`, away.paused && away.mode === 'follow' && away.live === 0 && saved.length === 1 && away.time === `0:${String(saved[0].seconds).padStart(2, '0')}`, `${away.time}, ${saved.map((s) => s.seconds)}`);
    await leave(false); await page.waitForTimeout(300);
    check(`${device}: ... and it is still paused on coming back`, (await now()).paused && (await page.isVisible('#pauseBtn')));
    await page.click('#pauseBtn'); await page.waitForFunction((t) => window.pageTurner.audioTime > t + 2, away.clock, { timeout: 15000 });
    await page.evaluate(() => { const see = new MutationObserver(() => { window.lastTime = document.querySelector('#sessionTime').textContent; }); see.observe(document.querySelector('#sessionTime'), { childList: true, characterData: true, subtree: true }); });
    await page.waitForTimeout(1500);
    await page.click('#followBtn'); await page.waitForFunction(() => window.pageTurner.mode === 'idle');
    await page.waitForSelector('#report:not([hidden])'); await page.waitForTimeout(400);
    const end = await page.evaluate(() => window.lastTime), done = await history(), said = await page.textContent('#reportBody .report-sum');
    check(`${device}: Stop: one session, the report and the history with the time shown`, done.length === 1 && said.startsWith(`${end} of practice`) && `0:${done[0].seconds}` === end, `${end}, ${done.map((s) => s.seconds)}, ${said}`);
    await page.click('#historyTabs [data-tab=journal]'); await page.waitForFunction(() => /Recent sessions/.test(document.querySelector('#journalBody').textContent));
    check(`${device}: ... in the history's list too`, (await page.textContent('#journalBody')).includes(`${end} · `));
    check(`${device}: the next Follow starts from 0:00`, await (async () => { await page.keyboard.press('Escape'); await page.evaluate(() => document.querySelector('#followBtn').click()); await page.waitForFunction(() => window.pageTurner.mode === 'follow'); await page.waitForTimeout(1500); const n = await now(); return /^0:0[0-2]$/.test(n.time) && n.live === 1; })());
    await ctx.close();
  }
  check('no page errors', !errors.length, errors.join('; '));
  await b.close(); server.close();
  console.log(failed ? `${failed} FAILED` : 'all passed');
  process.exit(failed ? 1 : 0);
})();
