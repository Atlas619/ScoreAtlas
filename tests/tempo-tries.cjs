// Trying other tempos (1.2.5, engine/tempo.js tryTempos in tempoworker.js) in the real browser: the Warm-ups sample
// played 3x faster than its sheet music is made (node tools/synth_wav.mjs samples/warm-ups.musicxml
// tests/output/scores/warmups_3x.wav 100 3), too fast for the session to teach a tempo by itself. After the session the
// app follows it again in the background at other tempos, finds about 3x and makes the sheet music again at it; Follow
// stops the tries; the screen's thread stays free meanwhile.
//   NODE_PATH="$(npm root -g)" node tests/tempo-tries.cjs
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const { serve } = require('./serve.cjs');

const ROOT = path.resolve(__dirname, '..');
const WAV = path.join(__dirname, 'output/scores/warmups_3x.wav');

async function open(dir) {
  const ctx = await chromium.launchPersistentContext(dir, {
    viewport: { width: 1032, height: 1376 },
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${WAV}%noloop`],
  });
  // the session teaches no tempo by itself (pt-test-notempo): played 3x it sometimes measures one, then nothing is tried
  await ctx.addInitScript(() => { try { localStorage.setItem('pt-test-sample', '1'); localStorage.setItem('pt-test-notempo', '1'); } catch {} });
  const page = ctx.pages()[0] || (await ctx.newPage());
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' || /failed/.test(m.text())) errors.push(m.text()); });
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
  await page.click('#followBtn');
  await page.waitForFunction(() => window.pageTurner.mode === 'idle');
}

(async () => {
  if (!fs.existsSync(WAV)) { console.log('FAIL  make the fast recording first (see the top of this file)'); process.exit(1); }
  const server = await serve(ROOT);
  const results = [];
  const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  (' + extra + ')' : ''}`);
  let errors = [];

  // 1. a session at 3x: no tempo measured, the tries find it, the sheet music is made again at about 3x
  let a = await open(fs.mkdtempSync(path.join(os.tmpdir(), 'pt-tries-')));
  await session(a.page, 61);
  const t0 = Date.now();
  // while the tries run, the screen's thread stays free: a timer set for 100 ms isn't held up by more than half a second
  await a.page.waitForFunction(() => window.pageTurner.tempoTrying, null, { timeout: 120000 }).catch(() => {});
  const trying = await a.page.evaluate(() => window.pageTurner.tempoTrying);
  let worst = 0;
  if (trying) {
    worst = await a.page.evaluate(async () => {
      let worst = 0;
      for (let i = 0; i < 30 && window.pageTurner.tempoTrying; i++) {
        const t = performance.now();
        await new Promise((r) => setTimeout(r, 100));
        worst = Math.max(worst, performance.now() - t - 100);
      }
      return worst;
    });
  }
  check('the tries run in the background', trying && worst < 500, trying ? `longest hold-up ${worst.toFixed(0)} ms` : 'never started');
  await a.page.waitForFunction(() => window.pageTurner.tempoTries && window.pageTurner.tempo.scale !== 1 && window.pageTurner.mode === 'idle', null, { timeout: 600000 }).catch(() => {});
  const r = await a.page.evaluate(() => ({ tries: window.pageTurner.tempoTries, tempo: window.pageTurner.tempo }));
  const best = r.tries && r.tries.best;
  check('the tries find about 3x', r.tries && r.tries.ok && best && Math.abs(best.ratio - 3) < 0.3, JSON.stringify(r.tries));
  check('the sheet music is made again at about 3x', r.tempo.scale >= 2.7 && r.tempo.scale <= 3, `${r.tempo.scale}, ${((Date.now() - t0) / 1000).toFixed(0)} s after Stop`);
  const text = await a.page.$eval('#lessonInfo', (e) => e.textContent);
  check('the Piece panel says so', /At your tempo, learned from your playing/.test(text), text.slice(text.indexOf('At your')));
  errors.push(...a.errors);
  await a.ctx.close();

  // 2. Follow stops the tries (they are tried again after the next session)
  a = await open(fs.mkdtempSync(path.join(os.tmpdir(), 'pt-tries2-')));
  await session(a.page, 61);
  await a.page.waitForFunction(() => window.pageTurner.tempoTrying, null, { timeout: 120000 }).catch(() => {});
  await a.page.click('#followBtn');
  await a.page.waitForFunction(() => window.pageTurner.mode === 'follow');
  await a.page.waitForFunction(() => !window.pageTurner.tempoTrying, null, { timeout: 5000 }).catch(() => {});
  const stopped = await a.page.evaluate(() => ({ tries: window.pageTurner.tempoTries, trying: window.pageTurner.tempoTrying, tempo: window.pageTurner.tempo }));
  check('Follow stops the tries', stopped.tries && stopped.tries.stopped && !stopped.trying && stopped.tempo.scale === 1, JSON.stringify(stopped));
  await a.page.click('#followBtn');
  await a.page.waitForFunction(() => window.pageTurner.mode === 'idle');
  errors.push(...a.errors);
  await a.ctx.close();

  check('no page errors', !errors.length, errors.join(' | '));
  console.log(results.join('\n'));
  server.close();
  process.exit(results.some((x) => x.startsWith('FAIL')) ? 1 : 0);
})();
