// Marking while following (2026-12-19, the owner: "when the user is using the mark feature while following is on, the
// page doesn't jump to random places"): while Mark is on, the app turns no page by itself; the pedal still does; on
// Done, following goes on from the page showing and turns pages again.
//   NODE_PATH="$(npm root -g)" node tests/mark-hold.cjs   (needs tests/output/perf/faster.wav and .json)
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { serve } = require('./serve.cjs');

const ROOT = path.resolve(__dirname, '..');
const ORIGIN = `http://localhost:${process.env.PORT || 8765}`;
const PERF = path.join(__dirname, 'output/perf');

(async () => {
  const server = await serve(ROOT);
  const T = JSON.parse(fs.readFileSync(path.join(PERF, 'faster.json'), 'utf8'));
  const at = (b) => { const i = T.beats.findIndex((x) => x >= b); return T.times[i - 1] + (b - T.beats[i - 1]) / (T.beats[i] - T.beats[i - 1]) * (T.times[i] - T.times[i - 1]); };
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'pt-markhold-')), {
    reducedMotion: 'reduce', viewport: { width: 820, height: 1180 },
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${path.join(PERF, 'faster.wav')}%noloop`],
  });
  await ctx.grantPermissions(['microphone'], { origin: ORIGIN });
  const page = ctx.pages()[0] || (await ctx.newPage());
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const results = [];
  const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  (' + extra + ')' : ''}`);
  const until = (beat) => page.waitForFunction((t) => window.pageTurner.audioTime >= t, at(beat), { timeout: 120000, polling: 100 });
  const pageNow = () => page.evaluate(() => window.pageTurner.page);

  await page.goto(`${ORIGIN}/`);
  await page.waitForFunction(() => document.querySelector('#pageNum').value === '1 / 4');
  await page.setInputFiles('#fileInput', path.join(__dirname, 'fixtures/aba_dc.pdf'));
  await page.waitForFunction(() => document.querySelector('#pageNum').value === '1 / 2', null, { timeout: 10000 });
  await page.setInputFiles('#scoreInput', path.join(__dirname, 'fixtures/aba_dc.mxl'));
  await page.waitForFunction(() => /Sheet music: 16 measures on 2 pages/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 30000 });

  await page.click('#followBtn');
  await until(40);
  await page.click('#markBtn');
  check('Mark turns on while following', await page.isVisible('#markBar'));
  // the music reaches page 2 at beat 64 (section B): the page stays put while marking
  await until(72);
  const held = await page.evaluate(() => window.pageTurner.heldTurns);
  check('while marking, the turn to page 2 is held: page 1 stays', (await pageNow()) === 1 && held >= 1, `page ${await pageNow()}, ${held} held`);
  check('no automatic page change while marking', !(await page.evaluate(() => window.pageTurner.turns.some((t) => t.how !== 'pianist'))));
  // the pianist's own turn still works
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(300);
  check('the pedal still turns the page while marking', (await pageNow()) === 2);
  await until(76);
  await page.click('#markBar button:has-text("Done")').catch(async () => page.click('#markBtn'));
  const flash = await page.waitForFunction(() => /Following from page 2/.test(document.querySelector('#modeText').textContent), null, { timeout: 3000 }).then(() => true, () => false);
  check('Done: following goes on from the page showing', !(await page.isVisible('#markBar')) && flash);
  // the D.C. at beat 96 brings page 1 back by itself
  await until(100);
  const back = await page.evaluate((t) => window.pageTurner.turns.find((x) => x.page === 1 && x.how !== 'pianist' && x.time >= t), at(90));
  check('after Done, pages turn by themselves again (back to page 1 for the D.C.)', !!back, back ? `${back.time.toFixed(1)} s, ${back.how}` : 'never');
  await page.click('#followBtn');

  check('no page errors', errors.length === 0, errors.join(' | '));
  for (const r of results) console.log(r);
  await ctx.close();
  server.close();
  const failed = results.filter((r) => r.startsWith('FAIL')).length;
  console.log(failed ? `${failed} FAILED` : 'all passed');
  process.exit(failed ? 1 : 0);
})();
