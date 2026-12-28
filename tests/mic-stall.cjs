// The microphone taken away while following (iPadOS can do it while the app stays on screen: a recording app in Slide
// Over, a call, Siri; a lesson, 2026-12-20). The sound is cut off: the mode bar says so with Listen again, the iPad
// refusing to start the microphone without a tap keeps it there, a tap brings the sound back with the clock going on;
// cut off again, it comes back by itself.
//   NODE_PATH="$(npm root -g)" node tests/mic-stall.cjs   (needs tests/output/scores/warmups_play.wav)
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const { serve } = require('./serve.cjs');
const ROOT = path.resolve(__dirname, '..');
const WAV = path.join(__dirname, 'output/scores/warmups_play.wav');

(async () => {
  const server = await serve(ROOT);
  const results = [];
  const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  (' + extra + ')' : ''}`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-stall-'));
  const ctx = await chromium.launchPersistentContext(dir, {
    viewport: { width: 1032, height: 1376 },
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${WAV}`],
  });
  await ctx.addInitScript(() => { try { localStorage.setItem('pt-test-sample', '1'); } catch {} });
  const page = ctx.pages()[0] || (await ctx.newPage());
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${process.env.PORT || 8765}/`);
  await page.waitForFunction(() => /Sheet music: 64 measures/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 60000 });
  await page.keyboard.press('Escape');
  await page.click('#followBtn');
  await page.waitForFunction(() => window.pageTurner.mode === 'follow');
  await page.waitForFunction(() => window.pageTurner.audioTime > 5, null, { timeout: 60000 });
  check('nothing said about the microphone while it works', (await page.evaluate(() => window.pageTurner.micLost())) === null && (await page.$eval('#micAgain', (b) => b.hidden)));

  // 1. cut off, and the iPad refuses to start it again without a tap
  await page.evaluate(() => { window.pageTurner.refuseMic(true); window.pageTurner.stallMic(); });
  const t0 = await page.evaluate(() => window.pageTurner.audioTime);
  await page.waitForFunction(() => { const l = window.pageTurner.micLost(); return l && l.shown; }, null, { timeout: 12000 }).catch(() => {});
  const lost = await page.evaluate(() => window.pageTurner.micLost());
  check('no sound for a few seconds: the follower notices', !!(lost && lost.shown));
  check('... the mode bar says so', /Not hearing the microphone/.test(await page.$eval('#modeText', (e) => e.textContent)));
  check('... with a Listen again button', await page.$eval('#micAgain', (b) => !b.hidden && b.getBoundingClientRect().width > 0));
  for (const width of [320, 375, 393]) { // (on a phone Stop was pushed off the screen by Listen again, 2026-12-28)
    await page.setViewportSize({ width, height: 700 }); await page.waitForTimeout(600);
    const out = await page.evaluate(() => [...document.querySelectorAll('#player button')].filter((e) => e.checkVisibility()).filter((e) => { const r = e.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth; }).map((e) => e.id));
    check(`... and every button on a screen ${width} wide`, !out.length && await page.isVisible('#followBtn') && await page.isVisible('#micAgain'), out.join());
  }
  await page.setViewportSize({ width: 1032, height: 1376 }); await page.waitForTimeout(600);
  // locked for performing, only the warning shows, and it can be tapped
  await page.evaluate(() => document.querySelector('#lockBtn').click());
  await page.waitForTimeout(1500);
  check('... also when locked for performing, without Stop', (await page.isVisible('#micAgain')) && (await page.isHidden('#followBtn')) && /microphone/.test(await page.textContent('#modeText')));
  await page.hover('#unlockBtn'); await page.mouse.down(); await page.waitForTimeout(1100); await page.mouse.up();
  await page.waitForTimeout(2000);
  const t1 = await page.evaluate(() => window.pageTurner.audioTime);
  check('... and still Follow, the clock standing still', (await page.evaluate(() => window.pageTurner.mode)) === 'follow' && Math.abs(t1 - t0) < 0.2, `${t0.toFixed(2)} -> ${t1.toFixed(2)}`);

  // 2. Listen again (the iPad allows it now)
  await page.evaluate(() => window.pageTurner.refuseMic(false));
  await page.click('#micAgain');
  await page.waitForFunction(() => window.pageTurner.micLost() === null, null, { timeout: 8000 }).catch(() => {});
  check('Listen again brings the sound back', (await page.evaluate(() => window.pageTurner.micLost())) === null);
  await page.waitForTimeout(1500);
  const t2 = await page.evaluate(() => window.pageTurner.audioTime);
  check('... the clock going on from where it stood (not from 0)', t2 > t1 + 0.5 && t2 < t1 + 5, `${t1.toFixed(2)} -> ${t2.toFixed(2)}`);
  check('... the button gone', await page.$eval('#micAgain', (b) => b.hidden));

  // 3. cut off again: it comes back by itself, no tap
  await page.evaluate(() => window.pageTurner.stallMic());
  await page.waitForFunction(() => window.pageTurner.micLost() !== null, null, { timeout: 8000 }).catch(() => {});
  const noticed = (await page.evaluate(() => window.pageTurner.micLost())) !== null;
  await page.waitForFunction(() => window.pageTurner.micLost() === null, null, { timeout: 15000 }).catch(() => {});
  const t3 = await page.evaluate(() => window.pageTurner.audioTime);
  await page.waitForTimeout(1200);
  const t4 = await page.evaluate(() => window.pageTurner.audioTime);
  check('cut off again: noticed, and the sound comes back without a tap', noticed && (await page.evaluate(() => window.pageTurner.micLost())) === null && t4 > t3 + 0.5, `${t3.toFixed(2)} -> ${t4.toFixed(2)}`);

  // 4. Stop: nothing left over
  await page.click('#followBtn');
  await page.waitForFunction(() => window.pageTurner.mode === 'idle');
  check('Stop: the notice gone', (await page.evaluate(() => window.pageTurner.micLost())) === null && (await page.$eval('#micAgain', (b) => b.hidden)));
  check('no page errors', errors.length === 0, errors.join('; '));
  await ctx.close();
  server.close();
  console.log(results.join('\n'));
  const failed = results.filter((r) => r.startsWith('FAIL')).length;
  console.log(failed ? `${failed} FAILED` : `all ${results.length} passed`);
  process.exit(failed ? 1 : 0);
})();
