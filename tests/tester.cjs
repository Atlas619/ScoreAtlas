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

async function open(dir, { tester = true, key = KEY, offline = false, background = false, flushEvery = 0, keepSound = 0, sound = WAV } = {}) {
  const ctx = await chromium.launchPersistentContext(dir, {
    viewport: { width: 1032, height: 1376 },
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${sound}%noloop`],
  });
  await ctx.addInitScript(([url, key, notes]) => {
    try {
      localStorage.setItem('pt-test-sample', '1');
      localStorage.setItem('pt-reader-url', url);
      if (key !== null) localStorage.setItem('pt-test-key', key);
      const s = JSON.parse(localStorage.getItem('pt-settings') || '{}');
      s.notes = notes; s.learn = false; // no look back after Stop: the test is about the session package
      localStorage.setItem('pt-settings', JSON.stringify(s));
    } catch {}
  }, [BOX, key, background]);
  // a stand-in for iOS's background sender (native/plugins/tester-upload): it sends the manifest first (?wait=1) and the
  // files last to first, after the page handed them over, as the system would on its own time
  if (background) await ctx.addInitScript(() => {
    const files = {}, log = (window.__bg = { added: [], submitted: [], sent: [] });
    const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
    window.Capacitor = { Plugins: { TesterUpload: {
      async status() { return { enabled: true, sessions: [], sent: log.sent }; },
      async add({ id, name, data }) { (files[id] ||= {})[name] = b64(data); log.added.push(name); },
      async setKey() {},
      async submit({ id, url, key, manifest }) {
        log.submitted.push(id);
        setTimeout(async () => {
          const h = { 'X-ScoreAtlas-Test': key };
          await fetch(`${url}/${id}/done?wait=1`, { method: 'POST', headers: h, body: manifest });
          for (const [name, bytes] of Object.entries(files[id]).reverse()) await fetch(`${url}/${id}/files/${name}`, { method: 'PUT', headers: h, body: bytes });
          log.sent.push({ id, at: Date.now(), seconds: JSON.parse(manifest).seconds });
        }, 500);
      },
    }, Transkun: { // (and for the iPad's note listener, finding thirty notes in every listen)
      async start() { return { window: 6 }; }, async push() {}, async reset() {},
      async listen() { return { notes: Array.from({ length: 30 }, (_, i) => [i * 0.2, 30 + i, 0.1]).flat() }; },
    } } };
  });
  const page = ctx.pages()[0] || (await ctx.newPage());
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${process.env.PORT || 8765}/`);
  await page.waitForFunction(() => /Sheet music: 64 measures/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 60000 });
  await page.keyboard.press('Escape');
  if (flushEvery) await page.evaluate((s) => import('./engine/testsession.js').then((m) => { m.TEST_SETTINGS.flushEvery = s; }), flushEvery);
  if (keepSound) await page.evaluate((s) => import('./engine/testsession.js').then((m) => { m.TEST_SETTINGS.keepSound = s; }), keepSound);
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
  const check = (name, ok, extra = '') => { const line = `${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  (' + extra + ')' : ''}`; results.push(line); if (process.env.VERBOSE) console.error(line); };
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

    // 4. the app stopped while following (here the page crashes): what was saved each minute (here every 10 s) is
    // recovered at the next start and sent, marked as not finished
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-tester-'));
    a = await open(dir, { offline: true, flushEvery: 10 });
    await a.page.click('#followBtn');
    await a.page.waitForFunction(() => window.pageTurner.mode === 'follow');
    await a.page.waitForFunction(() => window.pageTurner.audioTime > 34, null, { timeout: 200000 });
    await a.page.waitForTimeout(1500);
    // the browser killed outright, as iOS stops an app: no Stop, no events
    require('child_process').execSync(`pkill -9 -f -- "user-data-dir=[${dir[0]}]${dir.slice(1)}" || true`); // ([/]: not this shell itself)
    await Promise.race([a.ctx.close().catch(() => {}), new Promise((r) => setTimeout(r, 5000))]);
    await new Promise((r) => setTimeout(r, 1000));
    a = await open(dir);
    await a.page.waitForFunction(() => { const s = window.pageTurner.tester.status; return s && s.last && !s.waiting; }, null, { timeout: 30000 }).catch(() => {});
    list = await sessions();
    let rec = null;
    if (list.length === 1) {
      rec = JSON.parse(Buffer.from(await (await box(`/${list[0].id}/files/session.json`)).arrayBuffer()).toString());
    }
    check('a session cut off while following is recovered and sent', list.length === 1 && rec && rec.finished === false && rec.sound.seconds >= 20 && rec.sound.parts.length >= 2, rec ? `${rec.sound.seconds.toFixed(1)} s in ${rec.sound.parts.length} parts` : `${list.length} on the box`);
    const shownRec = await a.page.evaluate(() => { document.querySelector('#openSettings').click(); return document.querySelector('#testStatus').textContent; });
    check('Settings says it was sent', /Last sent/.test(shownRec), shownRec);
    for (const x of list) await box(`/${x.id}`, KEY, { method: 'DELETE' });
    errors.push(...a.errors);
    await a.ctx.close();

    // 4b. the owner's case: leaving the app while following (Follow pauses), and Stop on coming back; the session is kept whole and sent
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-tester-'));
    a = await open(dir, { flushEvery: 10 });
    await a.page.click('#followBtn');
    await a.page.waitForFunction(() => window.pageTurner.mode === 'follow');
    await a.page.waitForFunction(() => window.pageTurner.audioTime > 34, null, { timeout: 200000 });
    await a.page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    check('leaving the app pauses Follow', await a.page.evaluate(() => window.pageTurner.mode === 'follow' && window.pageTurner.paused));
    await a.page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await a.page.click('#followBtn');
    await a.page.waitForFunction(() => { const s = window.pageTurner.tester.status; return s && s.last && !s.waiting; }, null, { timeout: 30000 }).catch(() => {});
    list = await sessions();
    rec = null;
    if (list.length === 1) rec = JSON.parse(Buffer.from(await (await box(`/${list[0].id}/files/session.json`)).arrayBuffer()).toString());
    check('a session left and then stopped is sent whole', list.length === 1 && rec && rec.finished !== false && rec.sound.seconds >= 30, rec ? `${rec.sound.seconds.toFixed(1)} s, finished ${rec.finished}` : `${list.length} on the box`);
    for (const x of list) await box(`/${x.id}`, KEY, { method: 'DELETE' });
    errors.push(...a.errors);
    await a.ctx.close();

    // 4c. a long session (2026-12-18: the owner's 45 minutes arrived as 30): a tester session records past the old
    // 30-minute cap and keeps only the last part in memory, letting go of sound already saved; shrunk here to seconds
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-tester-'));
    a = await open(dir, { flushEvery: 5, keepSound: 8 });
    await a.page.click('#followBtn');
    await a.page.waitForFunction(() => window.pageTurner.mode === 'follow');
    await a.page.waitForFunction(() => window.pageTurner.audioTime > 36, null, { timeout: 200000 });
    const mid = await a.page.evaluate(() => window.pageTurner.recording().now);
    check('memory holds only the last part while recording', mid && mid.seconds > 30 && mid.kept < 16, mid ? `${mid.seconds.toFixed(1)} s heard, ${mid.kept.toFixed(1)} s in memory` : 'no recorder');
    await a.page.click('#followBtn');
    await a.page.waitForFunction(() => window.pageTurner.mode === 'idle');
    const last = await a.page.evaluate(() => window.pageTurner.recording().last);
    check('Listen back keeps the last part', last && last.seconds >= 8 && last.seconds < 20 && Math.abs(last.samples - last.seconds) < 0.01, last ? `${last.seconds.toFixed(1)} s` : 'none');
    await a.page.waitForFunction(() => { const s = window.pageTurner.tester.status; return s && s.last && !s.waiting; }, null, { timeout: 30000 }).catch(() => {});
    list = await sessions();
    rec = null;
    let wavBytes = 0;
    if (list.length === 1) {
      rec = JSON.parse(Buffer.from(await (await box(`/${list[0].id}/files/session.json`)).arrayBuffer()).toString());
      for (const name of rec.sound.parts) wavBytes += (await (await box(`/${list[0].id}/files/${name}`)).arrayBuffer()).byteLength;
    }
    const sentSeconds = (wavBytes - 44) / 2 / 16000;
    check('the whole session\'s sound is sent', rec && rec.sound.seconds > 34 && Math.abs(sentSeconds - rec.sound.seconds) < 0.01, rec ? `${rec.sound.seconds.toFixed(1)} s listed, ${sentSeconds.toFixed(1)} s of sound` : `${list.length} on the box`);
    if (list.length === 1) {
      // the parts join into one recording with no gap: the sound let go from memory was saved first
      const all = [];
      for (const name of rec.sound.parts) all.push(Buffer.from(await (await box(`/${list[0].id}/files/${name}`)).arrayBuffer()));
      const pcm = Buffer.concat(all).subarray(44);
      let silent = 0, run = 0;
      for (let i = 0; i + 1 < pcm.length; i += 2) { if (pcm.readInt16LE(i) === 0) { run++; silent = Math.max(silent, run); } else run = 0; }
      check('no hole in the sent sound', silent < 16000, `longest run of zeros ${(silent / 16000).toFixed(2)} s`);
    }
    for (const x of list) await box(`/${x.id}`, KEY, { method: 'DELETE' });
    errors.push(...a.errors);
    await a.ctx.close();

    // 5. background sending: the session is handed to the system's sender and leaves the page's queue; the test box
    // lists it once every file has arrived, whatever the order. In a silent room where notes are heard all the same: which notes, and what the listener got
    const hush = path.join(DATA, 'hush.wav'), pcm = Buffer.alloc(44 + 48000 * 2 * 60); (await import('../engine/testsession.js').then((m) => pcm.set(m.wavHeader(48000, pcm.length - 44))));
    for (let i = 44; i < pcm.length; i += 2) pcm.writeInt16LE(Math.round(Math.random() * 4 - 2), i);
    fs.writeFileSync(hush, pcm);
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-tester-'));
    a = await open(dir, { background: true, sound: hush });
    await session(a.page, 25);
    await a.page.waitForFunction(() => window.__bg.sent.length === 1, null, { timeout: 30000 }).catch(() => {});
    const bg = await a.page.evaluate(() => window.__bg);
    list = await sessions();
    check('handed to background sending, every file', bg.submitted.length === 1 && bg.added.includes('session.json') && bg.added.some((n) => /^sound\.wav\./.test(n)), bg.added.join(' '));
    const looks = list[0] ? (await (await box(`/${list[0].id}/files/session.json`)).json()).events.filter((e) => e.kind === 'listen') : [], got = list[0] ? Buffer.from(await (await box(`/${list[0].id}/files/listened.wav`)).arrayBuffer()) : Buffer.alloc(44);
    check('the notes of every listen: found in silence, so none handed on; the whole listen every 30 s', looks.length > 3 && looks.every((e) => e.rec === 'Transkun' && e.heard.length % 2 === 0) && looks.every((e) => !e.heard.length) && looks[0].all.length === 60 && looks.filter((e) => e.all).length <= 2, JSON.stringify(looks[1]));
    check('the sound the listener got, once', got.length === 44 + 6 * 44100 * 2 && got.readUInt32LE(24) === 44100 && [...Array(1000).keys()].some((i) => got.readInt16LE(got.length - 2 - 2 * i)), `${got.length} bytes`);
    check('nothing left in the page\'s own queue', (await waiting(a.page)) === 0);
    check('the test box lists it (manifest first, files after)', list.length === 1 && list[0].files.length === bg.added.length, `${list.length}`);
    for (const x of list) await box(`/${x.id}`, KEY, { method: 'DELETE' });
    errors.push(...a.errors);
    await a.ctx.close();

    // 6. the wrong password: stays waiting, with a message
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-tester-'));
    a = await open(dir, { key: "someone else's password" });
    await session(a.page, 25);
    await a.page.waitForFunction(() => { const s = window.pageTurner.tester.status; return s && s.error; }, null, { timeout: 30000 }).catch(() => {});
    const st = await a.page.evaluate(() => window.pageTurner.tester.status);
    check('wrong password: stays waiting', st.waiting === 1 && (await sessions()).length === 0);
    await a.page.evaluate(() => document.querySelector('#openSettings').click());
    await a.page.waitForFunction(() => /accept/.test(document.querySelector('#testStatus').textContent), null, { timeout: 10000 }).catch(() => {});
    const shown = await a.page.$eval('#testStatus', (e) => e.textContent);
    check('Settings says the test box refuses this password', /doesn’t accept this password/.test(shown), shown);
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
