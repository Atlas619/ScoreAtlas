// Clefs the reader missed, found from the notes played (engine/clefs.js), in the real browser: the Warm-ups sample served
// with one line's right hand read in bass clef (treble is printed), its recording through the fake microphone and a
// stand-in Transkun giving the recording's notes. One time through proves nothing; once the bars were heard often enough
// the line is put right, the bars and what was learned stay, it is still there after a reload, and Forget undoes it.
//   NODE_PATH="$(npm root -g)" node tests/clefs.cjs   (needs tests/output/scores/warmups_play.wav and .bp.json)
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const { serve } = require('./serve.cjs');

const ROOT = path.resolve(__dirname, '..');
const WAV = path.join(__dirname, 'output/scores/warmups_play.wav');

const BP = JSON.parse(fs.readFileSync(path.join(__dirname, 'output/scores/warmups_play.bp.json'), 'utf8'));
function standIn(failStart) {
  return [({ notes, failStart }) => {
    const tk = (window.__tk = { pushed: 0, sent: 0, looks: 0, resets: 0, started: 0 });
    const P = {
      async start() { tk.started++; if (failStart) throw new Error('test: no Neural Engine'); return { seconds: 0.2, loadSeconds: 1, fft: 'vDSP', build: 'test build', steps: [0.05, 0.1, 0.05] }; },
      async push({ samples }) { const n = atob(samples).length / 2; tk.pushed += n; tk.sent += n; const at = window.pageTurner.audioTime; if (tk.first == null) tk.first = { at, sent: tk.sent }; tk.last = { at, sent: tk.sent }; },
      async reset() { tk.resets++; tk.pushed = 0; },
      async listen() {
        tk.looks++;
        const end = tk.pushed / 44100 + (tk.firstAt == null ? 0 : tk.firstAt), from = end - 16, out = [];
        for (const n of notes) if (n[0] >= from && n[0] < end) out.push(n[0] - from, n[1], n[2]);
        return { notes: out, end: tk.pushed, seconds: 0.2, steps: [0.04, 0.12, 0.03] };
      },
    };
    window.Capacitor = { isNativePlatform: () => true, convertFileSrc: (u) => u, Plugins: { Transkun: P } };
    // the clip's place in the recording: the engine's clock when the first samples were pushed
    const push = P.push;
    P.push = async (a) => { if (tk.firstAt == null) tk.firstAt = Math.max(0, ((window.pageTurner && window.pageTurner.audioTime) || 0) - atob(a.samples).length / 2 / 44100); return push(a); };
  }, { notes: BP, failStart }];
}


// the sample with measures 5-8 of the right hand (part 1) 12 staff steps down, as a missed treble clef reads them
const FROM = 5, TO = 8;
const misread = (() => {
  const xml = fs.readFileSync(path.join(ROOT, 'samples/warm-ups.musicxml'), 'utf8'), L = 'CDEFGAB';
  let part = 0, bar = 0, n = 0;
  const out = xml.replace(/<part id=|<measure\b|<step>([A-G])<\/step>((?:\s*<alter>[^<]*<\/alter>)?)(\s*)<octave>(\d)<\/octave>/g, (m, step, alter, sp, oct) => {
    if (m.startsWith('<part')) { part++; bar = 0; return m; }
    if (m.startsWith('<measure')) { bar++; return m; }
    if (part !== 1 || bar < FROM || bar > TO) return m;
    n++;
    const i = +oct * 7 + L.indexOf(step) - 12;
    return `<step>${L[i % 7]}</step>${alter}${sp}<octave>${Math.floor(i / 7)}</octave>`;
  });
  return { out, n };
})();

async function open(dir, extra = {}) {
  const ctx = await chromium.launchPersistentContext(dir, {
    viewport: { width: 1032, height: 1376 }, serviceWorkers: 'block',
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${WAV}%noloop`],
  });
  await ctx.route('**/samples/warm-ups.musicxml', (r) => r.fulfill({ body: misread.out, contentType: 'application/xml' }));
  await ctx.addInitScript((x) => {
    try {
      localStorage.setItem('pt-test-sample', '1');
      if (!localStorage.getItem('pt-settings')) localStorage.setItem('pt-settings', JSON.stringify({ notes: true }));
      for (const [k, v] of Object.entries(x)) localStorage.setItem(k, v);
    } catch {}
  }, extra);
  await ctx.addInitScript(...standIn(false));
  const page = ctx.pages()[0] || (await ctx.newPage()), errors = [];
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
  await page.click('#followBtn');
  await page.waitForFunction(() => window.pageTurner.mode === 'idle');
}
const clefs = (page) => page.evaluate(() => window.pageTurner.clefs);
const bars = (c) => [...new Set(c.fixes.map((f) => f.measure + 1))];

(async () => {
  const server = await serve(ROOT), results = [];
  const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  (' + extra + ')' : ''}`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-clefs-')), errors = [];
  check('the sample is served misread', misread.n > 8, `${misread.n} notes`);

  // 1. once through: evidence kept, nothing changed
  let a = await open(dir);
  await session(a.page, 40);
  await a.page.waitForFunction(() => window.pageTurner.clefs.last, null, { timeout: 60000 }).catch(() => {});
  let c = await clefs(a.page);
  check('the notes heard are kept with the session', c.heard >= 50 && c.last && c.last.heard >= 50, `${c.heard} notes`);
  check('once through changes nothing', c.fixes.length === 0);
  const store = await a.page.evaluate(async () => { const s = await import('./store.js'); const k = window.pageTurner.clefs.key, x = await s.loadLesson(`${k}|clefs`); return x && { n: Object.keys(x.evidence).length, line: Object.entries(x.evidence).filter(([k]) => k.split('|')[0] >= 3 && k.split('|')[0] <= 8 && k.includes('|0.1|')) }; });
  if (process.env.VERBOSE) console.log(JSON.stringify(store));
  check('the evidence is kept on the device', store && store.n >= 8, JSON.stringify(store && store.n));
  // as after two more sessions like it
  await a.page.evaluate(async () => { const s = await import('./store.js'); const k = `${window.pageTurner.clefs.key}|clefs`, x = await s.loadLesson(k); for (const e of Object.values(x.evidence)) for (let i = 0; i < 4; i++) e[i] *= 3; await s.saveLesson(k, x); });

  if (process.env.STOP) { console.log(JSON.stringify(await a.page.evaluate(() => window.pageTurner.clefHeard))); process.exit(0); }
  // 2. the next session puts the line right
  await a.page.waitForFunction(() => !window.pageTurner.takes.learning, null, { timeout: 240000 }).catch(() => {});
  const before = await a.page.evaluate(() => window.pageTurner.tempo.taughtAt);
  await a.page.reload();
  await a.page.waitForFunction(() => /Sheet music: 64 measures/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 60000 });
  await a.page.keyboard.press('Escape');
  await session(a.page, 12);
  await a.page.waitForFunction(() => window.pageTurner.clefs.fixes.length > 0, null, { timeout: 240000 }).catch(() => {});
  if (process.env.VERBOSE) console.log(JSON.stringify(await a.page.evaluate(async () => { const s = await import('./store.js'); const x = await s.loadLesson(`${window.pageTurner.clefs.key}|clefs`); return { last: window.pageTurner.clefs.last, heard: window.pageTurner.clefs.heard, tag: x && x.tag, line: x && Object.entries(x.evidence).filter(([k]) => +k.split('|')[0] >= 3 && +k.split('|')[0] <= 8 && k.includes('|0.1|')) }; })));
  c = await clefs(a.page);
  check('the misread line is put right, and only it', bars(c).length >= 3 && bars(c).every((b) => b >= FROM && b <= TO) && c.fixes.every((f) => f.staff === '0.1' && f.steps === 12), `bars ${bars(c).join(', ')}`);
  await a.page.waitForFunction(() => /missed a clef/.test(document.querySelector('#toast').textContent), null, { timeout: 10000 }).catch(() => {}); // (once it is saved)
  const said = await a.page.evaluate(() => [...document.querySelectorAll('#toast, .toast')].map((e) => e.textContent).join(' '));
  check('a message says so', /missed a clef/.test(said), said.trim());
  const info = await a.page.evaluate(() => ({ text: document.querySelector('#lessonInfo').textContent, at: window.pageTurner.tempo.taughtAt, forget: !document.querySelector('#forgetLearnedBtn').hidden, takes: window.pageTurner.takes.takes }));
  check('the sheet music was made again with the same bars', /64 measures/.test(info.text) && info.at !== before, info.text.slice(0, 60));
  errors.push(...a.errors);
  await a.page.waitForTimeout(1500);
  await a.ctx.close();

  // 3. still there after closing the app; Forget undoes it
  a = await open(dir);
  c = await clefs(a.page);
  check('kept after closing the app', bars(c).length >= 3);
  await a.page.evaluate(() => document.querySelector('#forgetLearnedBtn').click());
  await a.page.waitForFunction(() => window.pageTurner.clefs.fixes.length === 0, null, { timeout: 120000 }).catch(() => {});
  c = await clefs(a.page);
  const left = await a.page.evaluate(async () => { const s = await import('./store.js'); return !!(await s.loadLesson(`${window.pageTurner.clefs.key}|clefs`)); });
  check('Forget what it learned undoes it', c.fixes.length === 0 && !left);
  errors.push(...a.errors);
  await a.ctx.close();

  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log(results.join('\n'));
  server.close();
  process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
