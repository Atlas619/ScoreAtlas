// Test sessions (tester builds only): with the Warm-ups recording through the fake microphone and a local reading
// server, a Follow session is kept after Stop and sent to the test box: sound in parts, the timeline, pictures of the
// screen, the sheet music and the manifest. Without the tester flag there is no Testing group and nothing is sent;
// offline at Stop it waits and is sent after a reload; with the wrong password it stays waiting with a message.
//   NODE_PATH="$(npm root -g)" node tests/tester.cjs   (needs tests/output/scores/warmups_play.wav)
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const { serve } = require('./serve.cjs');

const ROOT = path.resolve(__dirname, '..');
const WAV = path.join(__dirname, 'output/scores/warmups_play.wav');
const PORT = 8796, BOX = `http://localhost:${PORT}`;
const KEY = 'a long test pass phrase';
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-testbox-'));

const box = (p, key = KEY, opts = {}) => fetch(`${BOX}/v1/test/sessions${p}`, { ...opts, headers: { 'X-ScoreAtlas-Test': key } });
const sessions = async () => (await (await box('')).json()).sessions;

async function open(dir, { tester = true, key = KEY, offline = false } = {}) {
  const ctx = await chromium.launchPersistentContext(dir, {
    viewport: { width: 1032, height: 1376 },
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${WAV}%noloop`],
  });
  await ctx.addInitScript(([url, key]) => {
    try {
      localStorage.setItem('pt-test-sample', '1');
      localStorage.setItem('pt-reader-url', url);
      if (key !== null) localStorage.setItem('pt-test-key', key);
      const s = JSON.parse(localStorage.getItem('pt-settings') || '{}');
      s.learn = false; // no look back after Stop: the test is about the session package
      localStorage.setItem('pt-settings', JSON.stringify(s));
    } catch {}
  }, [BOX, key]);
  const page = ctx.pages()[0] || (await ctx.newPage());
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('http://localhost:8765/');
  await page.waitForFunction(() => /Sheet music: 64 measures/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 60000 });
  await page.keyboard.press('Escape');
  if (tester) await page.evaluate(() => window.scoreAtlasTester(true));
  if (offline) await ctx.setOffline(true);
  await page.waitForTimeout(300);
  return { ctx, page, errors };
}
async function session(page, until) {
  await page.click('#followBtn');
  await page.waitForFunction(() => window.pageTurner.mode === 'follow');
  await page.waitForFunction((t) => window.pageTurner.audioTime > t, until, { timeout: 200000 });
  await page.click('#followBtn');
  await page.waitForFunction(() => window.pageTurner.mode === 'idle');
}
const waiting = (page) => page.evaluate(() => (window.pageTurner.tester.status || {}).waiting || 0);

(async () => {
  const server = await serve(ROOT);
  const reader = spawn(process.execPath, [path.join(ROOT, 'server/reader.mjs')], {
    env: { ...process.env, PORT: String(PORT), DATA, WORKERS: '1', TRUST_PROXY: '0', AUDIVERIS: path.join(__dirname, 'fake-audiveris.sh') },
    stdio: 'ignore',
  });
  for (let i = 0; i < 50; i++) { try { await fetch(`${BOX}/v1/health`); break; } catch { await new Promise((r) => setTimeout(r, 200)); } }
  const results = [];
  const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  (' + extra + ')' : ''}`);
  const errors = [];
  try {
    // 1. the website (no tester flag): no Testing group, nothing kept or sent
    let dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-tester-'));
    let a = await open(dir, { tester: false });
    await a.page.evaluate(() => document.querySelector('#openSettings').click());
    check('no Testing group without the flag', await a.page.$eval('#testGroup', (g) => g.hidden));
    await a.page.keyboard.press('Escape');
    await session(a.page, 25);
    await a.page.waitForTimeout(4000);
    const t1 = await a.page.evaluate(() => window.pageTurner.tester);
    check('nothing taped without the flag', !t1.on && !t1.status && !t1.taping);
    check('nothing reached the test box', (await (await box('')).json()).sessions.length === 0);
    errors.push(...a.errors);
    await a.ctx.close();

    // 2. a tester build with the password: the session arrives whole
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-tester-'));
    a = await open(dir);
    await a.page.evaluate(() => document.querySelector('#openSettings').click());
    check('the Testing group shows in a tester build', !(await a.page.$eval('#testGroup', (g) => g.hidden)));
    await a.page.keyboard.press('Escape');
    await session(a.page, 40);
    await a.page.waitForFunction(() => { const s = window.pageTurner.tester.status; return s && s.last && !s.waiting; }, null, { timeout: 30000 }).catch(() => {});
    let list = await sessions();
    check('one session arrived', list.length === 1, `${list.length}`);
    const s = list[0] || { files: [] };
    const names = s.files.map((f) => f.name);
    check('it has sound parts, the timeline and the sheet music', names.includes('session.json') && names.some((n) => /^sound\.wav\.\d{3}$/.test(n)) && names.some((n) => /^sheet-music\./.test(n)), names.join(' '));
    const json = s.id ? await (await box(`/${s.id}/files/session.json`)).json() : {};
    const tl = json.timeline || {};
    const n = (tl.t || []).length;
    const snd = json.sound || {};
    const span = n ? tl.t[n - 1] - tl.t[0] : 0;
    check('the timeline has a sample every 0.1 s, from the start of the sound to its end', n > 0 && Math.abs(n - span * 10) < span && tl.t[0] - snd.startTime < 3 && snd.startTime + snd.seconds - tl.t[n - 1] < 1.5,
      `${n} samples over ${span.toFixed(1)} s, sound ${snd.startTime && snd.startTime.toFixed(1)}+${snd.seconds && snd.seconds.toFixed(1)} s, timeline ${n && tl.t[0].toFixed(1)}–${n && tl.t[n - 1].toFixed(1)}`);
    check('it knows the piece and settings', json.context && json.context.pages === 4 && json.context.sheetMusic && json.context.sheetMusic.measures > 0 && json.context.settings, json.context && json.context.piece);
    const pics = names.filter((n) => /^pic-\d{3}-.+\.jpg$/.test(n));
    check('pictures of the screen, at the start and at a page turn', pics.some((n) => /start/.test(n)) && pics.some((n) => /turn/.test(n)), pics.join(' '));
    const pic = pics.length ? new Uint8Array(await (await box(`/${s.id}/files/${pics[0]}`)).arrayBuffer()) : new Uint8Array(0);
    check('the pictures are JPEGs', pic[0] === 0xff && pic[1] === 0xd8, `${pic.length} bytes`);
    const parts = names.filter((n) => /^sound\.wav\./.test(n)).sort();
    const bufs = [];
    for (const p of parts) bufs.push(Buffer.from(await (await box(`/${s.id}/files/${p}`)).arrayBuffer()));
    const wav = Buffer.concat(bufs);
    const rate = wav.length > 44 ? wav.readUInt32LE(24) : 0, secs = wav.length > 44 ? (wav.length - 44) / 2 / rate : 0;
    check('the sound joins into one WAV as long as the session', wav.slice(0, 4).toString() === 'RIFF' && Math.abs(secs - snd.seconds) < 0.1 && Math.abs(s.seconds - secs) < 1, `${secs.toFixed(1)} s at ${rate} Hz`);
    check('nothing left waiting on the device', (await waiting(a.page)) === 0);
    if (s.id) await box(`/${s.id}`, KEY, { method: 'DELETE' });
    errors.push(...a.errors);
    await a.ctx.close();

    // 3. offline at Stop: kept, then sent after a reload once online
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-tester-'));
    a = await open(dir, { offline: true });
    await session(a.page, 25);
    await a.page.waitForTimeout(5000);
    check('offline: kept on the device', (await waiting(a.page)) === 1 && (await sessions()).length === 0);
    errors.push(...a.errors);
    await a.ctx.close();
    a = await open(dir);
    await a.page.waitForFunction(() => { const s = window.pageTurner.tester.status; return s && s.last && !s.waiting; }, null, { timeout: 30000 }).catch(() => {});
    list = await sessions();
    check('sent after a reload', list.length === 1 && (await waiting(a.page)) === 0, `${list.length} on the box`);
    for (const x of list) await box(`/${x.id}`, KEY, { method: 'DELETE' });
    errors.push(...a.errors);
    await a.ctx.close();

    // 4. the wrong password: stays waiting, with a message
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-tester-'));
    a = await open(dir, { key: "someone else's password" });
    await session(a.page, 25);
    await a.page.waitForFunction(() => { const s = window.pageTurner.tester.status; return s && s.error; }, null, { timeout: 30000 }).catch(() => {});
    const st = await a.page.evaluate(() => window.pageTurner.tester.status);
    check('wrong password: stays waiting', st.waiting === 1 && (await sessions()).length === 0);
    await a.page.evaluate(() => document.querySelector('#openSettings').click());
    await a.page.waitForFunction(() => /accept/.test(document.querySelector('#testStatus').textContent), null, { timeout: 10000 }).catch(() => {});
    const shown = await a.page.$eval('#testStatus', (e) => e.textContent);
    check('Settings says the test box refuses this password', /doesn't accept this password/.test(shown), shown);
    // Show lets the pianist see what they typed
    await a.page.click('#testShow');
    check('Show shows the password', (await a.page.$eval('#testKey', (e) => e.type)) === 'text' && (await a.page.$eval('#testShow', (e) => e.textContent)) === 'Hide');
    await a.page.click('#testShow');
    check('Hide hides it again', (await a.page.$eval('#testKey', (e) => e.type)) === 'password');
    // too short: told at once, nothing claimed
    await a.page.click('#testKey');
    await a.page.keyboard.press('ControlOrMeta+a');
    await a.page.keyboard.press('Backspace');
    await a.page.keyboard.type('ninechars');
    await a.page.keyboard.press('Tab');
    await a.page.waitForFunction(() => /12 to 200/.test(document.querySelector('#testStatus').textContent), null, { timeout: 10000 }).catch(() => {});
    const short = await a.page.$eval('#testStatus', (e) => e.textContent);
    check('a password under 12 characters is refused at once', /12 to 200/.test(short), short);
    // fixed in Settings: sent
    // typed key by key, as on the iPad's keyboard (fill() skips the keys, which hid a bug: the pedal handler ate them)
    await a.page.click('#testKey');
    await a.page.keyboard.press('ControlOrMeta+a');
    await a.page.keyboard.press('Backspace');
    const pageBefore = await a.page.evaluate(() => window.pageTurner.page);
    await a.page.keyboard.type(KEY + ' x');
    await a.page.keyboard.press('Backspace');
    await a.page.keyboard.press('Backspace');
    check('the password box takes typing (spaces too)', (await a.page.$eval('#testKey', (e) => e.value)) === KEY);
    check('typing a password turns no pages', (await a.page.evaluate(() => window.pageTurner.page)) === pageBefore);
    await a.page.keyboard.press('Tab'); // leaving the box saves it
    await a.page.waitForFunction(() => /accepts it/.test(document.querySelector('#testStatus').textContent), null, { timeout: 10000 }).catch(() => {});
    const okText = await a.page.$eval('#testStatus', (e) => e.textContent);
    check('Settings says the test box accepts the right password', /Password saved: the test box accepts it/.test(okText), okText);
    await a.page.waitForFunction(() => { const s = window.pageTurner.tester.status; return s && s.last && !s.waiting; }, null, { timeout: 30000 }).catch(() => {});
    check('sent once the password is right', (await sessions()).length === 1);
    errors.push(...a.errors);
    await a.ctx.close();
  } finally {
    reader.kill();
    server.close();
  }
  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log(results.join('\n'));
  process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
})();
