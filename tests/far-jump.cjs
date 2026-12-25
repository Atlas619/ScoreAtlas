// A jump to a page far away: the page is drawn while the followers are still making sure, so it stands there at once when
// the place counts (a big scan takes a second or more to draw). The Warm-ups' recording, cut: page 1, then page 4, then page 1 again.
//   NODE_PATH="$(npm root -g)" node tests/far-jump.cjs   (needs tests/output/scores/warmups_play.wav and .json)
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const { serve } = require('./serve.cjs');
const ROOT = path.resolve(__dirname, '..'), OUT = path.join(__dirname, 'output/scores/');

(async () => {
  const src = fs.readFileSync(OUT + 'warmups_play.wav'), at = src.indexOf('data') + 8, bytes = src.readUInt32LE(28), { pageStarts } = JSON.parse(fs.readFileSync(OUT + 'warmups_play.json', 'utf8'));
  const cut = (from, seconds) => { const a = at + Math.round(from * bytes / 4) * 4; return src.subarray(a, a + Math.round(seconds * bytes / 4) * 4); };
  const music = Buffer.concat([cut(0, 16), cut(pageStarts[3] + 4, 16), cut(8, 16)]), head = Buffer.from(src.subarray(0, at));
  head.writeUInt32LE(music.length, at - 4); head.writeUInt32LE(at - 8 + music.length, 4);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-far-')), wav = path.join(dir, 'far.wav');
  fs.writeFileSync(wav, Buffer.concat([head, music]));
  const server = await serve(ROOT), results = [], errors = [];
  const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  (' + extra + ')' : ''}`);
  const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${wav}%noloop`] });
  const page = await (await browser.newContext({ viewport: { width: 1032, height: 1376 }, permissions: ['microphone'] })).newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => { try { localStorage.setItem('pt-test-sample', '1'); } catch {} });
  await page.goto(`http://localhost:${process.env.PORT || 8765}/`);
  await page.waitForFunction(() => /Sheet music: 64 measures/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 60000 });
  await page.keyboard.press('Escape');
  // drawing a page takes 1.2 s longer than it does, as with a big scan
  await page.evaluate(() => { window.pageTurner.slowDrawing(1200); document.querySelector('#followBtn').click(); });
  await page.waitForFunction(() => window.pageTurner.audioTime > 46, null, { timeout: 120000 });
  const turns = await page.evaluate(() => window.pageTurner.turns), jumps = turns.filter((t) => t.how === 'jump'), say = turns.map((t) => `${t.time.toFixed(1)}s p${t.page} ${t.how} ${t.ms} ms`).join(', ');
  check('page 4 is found, and page 1 again', jumps.some((t) => t.page === 4 && t.time > 16 && t.time < 32) && jumps.some((t) => t.page === 1 && t.time > 32 && t.time < 40), say);
  check('a page far away stands there sooner than it can be drawn', jumps.length > 1 && jumps.every((t) => t.ms < 1100), say);
  check('no page errors', !errors.length, errors.join(' | '));
  await browser.close(); server.close(); fs.rmSync(dir, { recursive: true, force: true });
  console.log(results.join('\n'));
  process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
