// Your tempo learned from your playing (1.2.3, engine/tempo.js) in the real browser: the Warm-ups sample played 1.6x
// faster than its sheet music is made (tools/synth_wav.mjs samples/warm-ups.musicxml tests/output/scores/warmups_fast.wav
// 100 1.6) through the fake microphone. After a session the sheet music is made again at about 1.6x (what was learned
// kept), the Piece panel says so, a reload keeps it, Hear the music plays at it too, a session at that tempo leaves it as
// it is and pages turn on time, Forget what it learned goes back to the printed tempo, and with Learn from my playing off
// nothing changes.
//   NODE_PATH="$(npm root -g)" node tests/tempo-learn.cjs
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const { serve } = require('./serve.cjs');

const ROOT = path.resolve(__dirname, '..');
const WAV = path.join(__dirname, 'output/scores/warmups_fast.wav');
const PAGE = (64 * 60) / (90 * 1.6); // seconds a page of 16 bars of 4/4 takes at 1.6x 90 quarter notes a minute
const page2 = 1.5 + PAGE;

async function open(dir, learnOff) {
  const ctx = await chromium.launchPersistentContext(dir, {
    viewport: { width: 1032, height: 1376 },
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${WAV}%noloop`],
  });
  await ctx.addInitScript((off) => {
    try {
      localStorage.setItem('pt-test-sample', '1');
      if (off) { const s = JSON.parse(localStorage.getItem('pt-settings') || '{}'); s.learn = false; localStorage.setItem('pt-settings', JSON.stringify(s)); }
    } catch {}
  }, !!learnOff);
  const page = ctx.pages()[0] || (await ctx.newPage());
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${process.env.PORT || 8765}/`);
  await page.waitForFunction(() => /Sheet music: 64 measures/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 60000 });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  return { ctx, page, errors };
}
async function session(page, until) {
  await page.click('#followBtn');
  await page.waitForFunction(() => window.pageTurner.mode === 'follow');
  await page.waitForFunction((t) => window.pageTurner.audioTime > t, until, { timeout: 200000 });
  const turns = await page.evaluate(() => window.pageTurner.turns.map((t) => ({ ...t })));
  await page.click('#followBtn');
  await page.waitForFunction(() => window.pageTurner.mode === 'idle');
  return { turns };
}
const info = (page) => page.$eval('#lessonInfo', (e) => e.textContent);
// Hear the music from the page showing: how long it plays to the end, in seconds (then Done)
async function hearSeconds(page) {
  if (await page.isHidden('#practiceMenu')) await page.click('#practiceBtn');
  await page.click('#hearBtn');
  await page.waitForFunction(() => window.pageTurner.hearing, null, { timeout: 30000 }).catch(() => {});
  const h = await page.evaluate(() => window.pageTurner.hearing);
  await page.click('#hearClose').catch(() => {});
  await page.waitForFunction(() => window.pageTurner.mode === 'idle', null, { timeout: 10000 }).catch(() => {});
  return h ? h.seconds : null;
}

// The tempo of the sheet music as saved on the device (IndexedDB): the app doesn't wait for the save, so the test waits
// for it before closing the browser (closed in the same instant, the new sheet music could be lost)
function savedScale(page) {
  return page.evaluate(() => new Promise((resolve) => {
    const req = indexedDB.open('page-turner');
    req.onerror = () => resolve(null);
    req.onsuccess = () => {
      const db = req.result;
      try {
        const get = db.transaction('lessons', 'readonly').objectStore('lessons').get(window.pageTurner.key);
        get.onsuccess = () => {
          const sec = get.result && (get.result.sections || []).find((x) => x.fromScore);
          db.close();
          resolve(sec ? sec.tempoScale || 1 : null);
        };
        get.onerror = () => { db.close(); resolve(null); };
      } catch { db.close(); resolve(null); }
    };
  }));
}
async function waitSaved(page, scale) {
  const t0 = Date.now();
  let s = null;
  while (Date.now() - t0 < 20000 && (s = await savedScale(page)) !== scale) await page.waitForTimeout(250);
  return s;
}

(async () => {
  if (!fs.existsSync(WAV)) { console.log('FAIL  make the fast recording first (see the top of this file)'); process.exit(1); }
  const server = await serve(ROOT);
  const results = [];
  const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  (' + extra + ')' : ''}`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-tempo-'));
  let errors = [];

  // 1. a session at 1.6x: the sheet music is made again at that tempo
  let a = await open(dir);
  const before = await a.page.evaluate(() => window.pageTurner.tempo);
  check('the sheet music starts at its printed tempo', before && before.scale === 1, JSON.stringify(before));
  const heard1 = await hearSeconds(a.page);
  await session(a.page, 75);
  const t0 = Date.now();
  await a.page.waitForFunction(() => window.pageTurner.tempo && window.pageTurner.tempo.scale !== 1 && window.pageTurner.mode === 'idle', null, { timeout: 300000 }).catch(() => {});
  const made = await a.page.evaluate(() => ({ tempo: window.pageTurner.tempo, takes: window.pageTurner.takes }));
  check('after the session the sheet music is made at about 1.6x', made.tempo.scale >= 1.5 && made.tempo.scale <= 1.7, `${made.tempo.scale}, ${((Date.now() - t0) / 1000).toFixed(1)} s after Stop`);
  check('what was learned (takes) is kept with it', made.takes.takes > 0 && made.takes.usable, JSON.stringify(made.takes));
  const saved = await waitSaved(a.page, made.tempo.scale);
  check('saved on the device at that tempo', saved === made.tempo.scale, `${saved}`);
  const text = await info(a.page);
  check('the Piece panel says so', /At your tempo, learned from your playing \(about 1[45]\d quarter notes a minute\)/.test(text), text.slice(text.indexOf('At your')));
  errors.push(...a.errors);
  await a.ctx.close();

  // 2. reopened: kept; a session at that tempo leaves it as it is, and page 2 turns on time
  a = await open(dir);
  const kept = await a.page.evaluate(() => window.pageTurner.tempo);
  check('kept after a reload', kept.scale === made.tempo.scale, `${kept.scale}`);
  const heard2 = await hearSeconds(a.page);
  check('Hear the music plays at that tempo too', heard1 > 0 && heard2 > 0 && Math.abs(heard1 / heard2 / kept.scale - 1) < 0.03, `${heard1 && heard1.toFixed(1)} s, now ${heard2 && heard2.toFixed(1)} s`);
  const second = await session(a.page, page2 + 25);
  const turn = second.turns.find((t) => t.page === 2);
  check('page 2 comes a little before its first bar', turn && turn.time < page2 && turn.time > page2 - 3, turn ? `${(turn.time - page2).toFixed(2)} s` : 'no turn');
  await a.page.waitForTimeout(4000);
  await a.page.waitForFunction(() => !window.pageTurner.takes.learning && window.pageTurner.mode === 'idle', null, { timeout: 300000 }).catch(() => {});
  const still = await a.page.evaluate(() => window.pageTurner.tempo);
  check('playing at that tempo leaves it as it is', still.scale === made.tempo.scale && still.taughtAt === kept.taughtAt, `${still.scale}`);

  // 3. Forget what it learned: back to the printed tempo
  await a.page.click('#helpBtn').catch(() => {});
  await a.page.waitForTimeout(500);
  await a.page.waitForSelector('#forgetLearnedBtn:not([hidden])', { timeout: 5000 }).catch(() => {});
  const shown = await a.page.$eval('#forgetLearnedBtn', (b) => !b.hidden);
  if (shown) { await a.page.click('#musicMore > summary'); await a.page.click('#forgetLearnedBtn'); }
  await a.page.waitForFunction(() => window.pageTurner.tempo && window.pageTurner.tempo.scale === 1, null, { timeout: 60000 }).catch(() => {});
  const reset = await a.page.evaluate(() => window.pageTurner.tempo);
  const text2 = await info(a.page);
  check('Forget what it learned goes back to the printed tempo', shown && reset.scale === 1 && !/At your tempo/.test(text2), `button ${shown}, ${reset.scale}`);
  errors.push(...a.errors);
  await a.ctx.close();

  // 4. with the setting off, nothing changes
  const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-tempo-off-'));
  a = await open(dir2, true);
  await session(a.page, 60);
  await a.page.waitForTimeout(5000);
  const off = await a.page.evaluate(() => window.pageTurner.tempo);
  check('with Learn from my playing off, the tempo stays as printed', off.scale === 1, JSON.stringify(off));
  errors.push(...a.errors);
  await a.ctx.close();

  check('no page errors', !errors.length, errors.join(' | '));
  console.log(results.join('\n'));
  server.close();
  process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
})();
