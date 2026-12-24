// Bars the reader got badly wrong, learned from what is played there (engine/learnbars.js), in the real browser: the
// Warm-ups sample served with two bars of nonsense, its recording through the fake microphone and a stand-in Transkun
// giving the recording's notes. Once through changes nothing; heard often enough the bars are learned for following
// only (the reading stays), kept after closing the app, and Forget undoes it.
//   NODE_PATH="$(npm root -g)" node tests/learnbars.cjs   (needs tests/output/scores/warmups_play.wav and .bp.json)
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


// the sample with measures 6 and 7 read as nonsense (every note a very high C)
const FROM = 6, TO = 7;
const misread = (() => {
  const xml = fs.readFileSync(path.join(ROOT, 'samples/warm-ups.musicxml'), 'utf8');
  let bar = 0, n = 0;
  const out = xml.replace(/<part id=|<measure\b|<step>[A-G]<\/step>(?:\s*<alter>[^<]*<\/alter>)?\s*<octave>\d<\/octave>/g, (m) => {
    if (m.startsWith('<part')) { bar = 0; return m; }
    if (m.startsWith('<measure')) { bar++; return m; }
    if (bar < FROM || bar > TO) return m;
    n++;
    return '<step>C</step><octave>7</octave>';
  });
  return { out, n };
})();

async function open(dir, extra = {}) {
  const ctx = await chromium.launchPersistentContext(dir, {
    viewport: { width: 1032, height: 1376 }, serviceWorkers: 'block',
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${WAV}%noloop`],
  });
  await ctx.route((u) => u.pathname.endsWith('/samples/warm-ups.musicxml') && !u.search, (r) => r.fulfill({ body: misread.out, contentType: 'application/xml' }));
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
const bars = (c) => c.bars.map((f) => f.measure + 1);

(async () => {
  const server = await serve(ROOT), results = [];
  const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  (' + extra + ')' : ''}`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-bars-')), errors = [];
  check('the sample is served misread', misread.n > 8, `${misread.n} notes`);

  // 1. once through: evidence kept, nothing changed
  let a = await open(dir);
  await session(a.page, 40);
  await a.page.waitForFunction(() => window.pageTurner.clefs.last, null, { timeout: 60000 }).catch(() => {});
  let c = await clefs(a.page);
  check('the notes heard are kept with the session', c.heard >= 50 && c.last && c.last.heard >= 50, `${c.heard} notes`);
  if (process.env.DUMP) { require('fs').writeFileSync(process.env.DUMP, JSON.stringify(await a.page.evaluate(() => ({ spans: window.pageTurner.clefs.last.spans, heard: window.pageTurner.clefHeard })))); process.exit(0); }
  check('once through changes nothing', c.bars.length === 0 && c.fixes.length === 0);
  const store = await a.page.evaluate(async () => { const s = await import('./store.js'); const k = window.pageTurner.clefs.key, x = await s.loadLesson(`${k}|clefs`); return x && { n: Object.keys(x.evidence).length, line: Object.entries(x.evidence).filter(([k]) => k.split('|')[0] >= 3 && k.split('|')[0] <= 8 && k.includes('|0.1|')) }; });
  if (process.env.VERBOSE) console.log(JSON.stringify(store));
  check('the evidence is kept on the device', store && store.n >= 8, JSON.stringify(store && store.n));
  // as after two more sessions like it
  const once = await a.page.evaluate(async () => { const s = await import('./store.js'); const k = `${window.pageTurner.clefs.key}|clefs`, x = await s.loadLesson(k); const had = Object.keys(x.bars).map((b) => +b + 1); for (const e of Object.values(x.bars)) { e.n *= 3; for (const h of Object.values(e.h)) { h[0] *= 3; h[1] *= 3; } } await s.saveLesson(k, x); window.__kept = structuredClone(x); x.trills = { n: { 7: 3, 11: 3 }, h: { '7:55:2:2': 3, '7:43:2:2': 1, '11:61:2:2': 3 } }; await s.saveLesson(k, x);
    // (bar 12's long D corrected to a C sharp from playing: its trill is on the corrected note)
    const l = await s.loadLesson(window.pageTurner.clefs.key), sec = l.sections.find((q) => q.fromScore); sec.options = { ...sec.options, fixes: [{ measure: 11, beat: 2, midi: 62, to: 61 }] }; await s.saveLesson(window.pageTurner.clefs.key, l); return had; });
  const rests = await a.page.evaluate(() => window.__kept); // (what two more sessions would leave: used again in 4)
  check('what was played in the misread bars is kept', once.includes(6) && once.includes(7), `bars ${once}`);

  // 2. the next session puts the line right
  await a.page.waitForFunction(() => !window.pageTurner.takes.learning, null, { timeout: 240000 }).catch(() => {});
  const before = await a.page.evaluate(() => window.pageTurner.tempo.taughtAt);
  await a.page.reload();
  await a.page.waitForFunction(() => /Sheet music: 64 measures/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 60000 });
  await a.page.keyboard.press('Escape');
  await session(a.page, 12);
  await a.page.waitForFunction(() => window.pageTurner.clefs.bars.length > 0, null, { timeout: 240000 }).catch(() => {});
  if (process.env.VERBOSE) console.log(JSON.stringify(await a.page.evaluate(async () => { const s = await import('./store.js'); const x = await s.loadLesson(`${window.pageTurner.clefs.key}|clefs`); return { last: window.pageTurner.clefs.last, heard: window.pageTurner.clefs.heard, tag: x && x.tag, line: x && Object.entries(x.evidence).filter(([k]) => +k.split('|')[0] >= 3 && +k.split('|')[0] <= 8 && k.includes('|0.1|')) }; })));
  c = await clefs(a.page);
  check('the two misread bars are learned, and only they', bars(c).join() === '6,7' && c.fixes.length === 0, `bars ${bars(c).join(', ')}`);
  check('so are the trills the reader left out (engine/learntrills.js), also on a corrected note, and no other', c.trills.map((t) => `${t.measure}:${t.low}`).join() === '7:55,11:61', JSON.stringify(c.trills));
  const right = await a.page.evaluate(async () => { const { readScore } = await import('./engine/score.js'); const ok = readScore(new Uint8Array(await (await fetch('/samples/warm-ups.musicxml?real=1')).arrayBuffer())); return window.pageTurner.clefs.bars.map((f) => { const W = new Set(ok.measures[f.measure].notes.map((n) => n.midi)), H = new Set(f.notes.map((n) => n.midi)); let k = 0; for (const x of H) if (W.has(x)) k++; return Math.round((200 * k) / (W.size + H.size)); }); });
  check('with the notes that are printed there', right.length === 2 && right.every((x) => x >= 75), `${right}% match`);
  const said = await a.page.evaluate(() => [...document.querySelectorAll('#toast, .toast')].map((e) => e.textContent).join(' '));
  check('a message says so', /Learned 2 bars the reader got wrong/.test(said) && /Learned the trills you play in bars 8, 12/.test(said), said.trim());
  const info = await a.page.evaluate(() => ({ text: document.querySelector('#lessonInfo').textContent, at: window.pageTurner.tempo.taughtAt, forget: !document.querySelector('#forgetLearnedBtn').hidden, takes: window.pageTurner.takes.takes }));
  check('the sheet music was made again with the same bars', /64 measures/.test(info.text) && info.at !== before, info.text.slice(0, 60));
  errors.push(...a.errors);
  await a.page.waitForTimeout(1500);
  await a.ctx.close();

  // 3. still there after closing the app; Forget undoes it
  a = await open(dir);
  c = await clefs(a.page);
  check('kept after closing the app', bars(c).length === 2 && c.trills.length === 2);
  // the four other followers that vote go by the same notes on the same pages, or they would outvote what was learned
  await a.page.click('#followBtn');
  await a.page.waitForFunction(() => window.pageTurner.followers.length === 5, null, { timeout: 60000 }).catch(() => {});
  const trill = await a.page.evaluate(() => window.pageTurner.followers.map((F) => Array.from(F.lesson.written.midi).filter((m) => m === 57 || m === 63).length));
  check('and the trill, written out', trill.length === 5 && trill.every((n) => n >= 16), `${trill} notes`);
  const music = await a.page.evaluate(() => window.pageTurner.followers.map((F) => JSON.stringify([Array.from(F.lesson.written.midi).sort(), [...new Set(Array.from(F.lesson.played, (p, j) => `${p}:${F.pageAt[j]}`))]])));
  check('all five followers have the learned bars', music.length === 5 && music.every((m) => m === music[0]), `${music.length} followers, ${new Set(music).size} kinds of music`);
  await a.page.click('#followBtn');
  await a.page.waitForFunction(() => window.pageTurner.mode === 'idle');
  // Edit pages gives the piece a new key: what the learned bars rest on goes along, or the next session would take them back
  const oldKey = c.key, learned = c.bars;
  for (let i = 0; i < 8 && (await a.page.isHidden('#pagesPanel')); i++) {
    if (await a.page.isHidden('#card')) await a.page.click('#helpBtn');
    await a.page.click('#editPagesBtn');
    await a.page.waitForTimeout(700);
  }
  await a.page.waitForFunction(() => document.querySelectorAll('.pe-page img').length === 4, null, { timeout: 15000 }).catch(() => {});
  await a.page.click('.pe-page:nth-child(4)');
  await a.page.click('.pe-tools [aria-label="Move earlier"]');
  await a.page.click('.pe-save');
  const saved = await a.page.waitForFunction(() => /Saved: 4 pages/.test(document.querySelector('#toast').textContent), null, { timeout: 60000 }).then(() => true, () => false);
  const moved = await a.page.evaluate(async () => { const s = await import('./store.js'), c = window.pageTurner.clefs, x = await s.loadLesson(`${c.key}|clefs`); return { key: c.key, bars: c.bars.length, kept: x && x.bars ? Object.keys(x.bars).map((b) => +b + 1) : [] }; });
  check('Edit pages keeps the learned bars and what they rest on', saved && moved.key !== oldKey && moved.bars === 2 && moved.kept.includes(6) && moved.kept.includes(7), JSON.stringify(moved).slice(0, 160));
  await a.page.evaluate(async () => { const s = await import('./store.js'), k = window.pageTurner.clefs.key, l = await s.loadLesson(k), sec = l.sections.find((x) => x.fromScore); sec.options = { ...sec.options, printedCounts: {} }; await s.saveLesson(k, l); });
  await a.page.reload();
  await a.page.waitForFunction(() => /Sheet music: 64 measures/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 60000 });
  const apply = async (starts) => { const at = await a.page.evaluate(() => window.pageTurner.tempo.taughtAt); await a.page.evaluate((v) => { document.querySelector('#barsInput').value = v; document.querySelector('#applyBtn').click(); }, starts); await a.page.waitForFunction((t) => window.pageTurner.tempo.taughtAt !== t, at, { timeout: 60000 }).catch(() => {}); return (await clefs(a.page)).bars.length; };
  const same = await apply('');
  check('Apply with nothing changed keeps the learned bars', same === 2, `${same}`);
  await a.page.evaluate(() => document.querySelector('#forgetLearnedBtn').click());
  await a.page.waitForFunction(() => window.pageTurner.clefs.bars.length === 0, null, { timeout: 120000 }).catch(() => {});
  c = await clefs(a.page);
  const left = await a.page.evaluate(async () => { const s = await import('./store.js'); return !!(await s.loadLesson(`${window.pageTurner.clefs.key}|clefs`)); });
  check('Forget what it learned undoes it', c.bars.length === 0 && c.trills.length === 0 && !left);
  await a.page.evaluate(async (bars) => { const s = await import('./store.js'), k = window.pageTurner.clefs.key, l = await s.loadLesson(k), sec = l.sections.find((x) => x.fromScore); sec.options = { ...sec.options, printedCounts: {}, bars }; await s.saveLesson(k, l); }, learned);
  await a.page.reload();
  await a.page.waitForFunction(() => window.pageTurner.clefs.bars.length === 2, null, { timeout: 60000 });
  await a.page.evaluate(async () => { const s = await import('./store.js'); await s.saveLesson(`${window.pageTurner.clefs.key}|evidence`, { evidence: { test: 1 } }); });
  const other = await apply('17, 33, 49');
  check('page starts typed, so bars counted another way: the learned bars go', other === 0, `${other}`);
  check('... and what corrected notes rest on goes too', !(await a.page.evaluate(async () => { const s = await import('./store.js'); return !!(await s.loadLesson(`${window.pageTurner.clefs.key}|evidence`)); })));
  errors.push(...a.errors);
  await a.ctx.close();

  // 4. bars found after a session wait for the look back over it: what happens meanwhile counts
  const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-bars2-'));
  a = await open(dir2);
  await a.page.evaluate(async () => { const s = await import('./store.js'), k = window.pageTurner.clefs.key, l = await s.loadLesson(k), sec = l.sections.find((x) => x.fromScore); sec.options = { ...sec.options, printedCounts: {} }; await s.saveLesson(k, l); });
  for (const [name, what] of [['page starts typed meanwhile: the bars found are not put on other bars', () => { document.querySelector('#barsInput').value = '17, 33, 49'; document.querySelector('#applyBtn').click(); }], ['Forget tapped meanwhile: nothing comes back', () => document.querySelector('#forgetLearnedBtn').click()]]) {
    await a.page.reload();
    await a.page.waitForFunction(() => /Sheet music: 64 measures/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 60000 });
    await a.page.keyboard.press('Escape');
    await a.page.evaluate(async (x) => { const s = await import('./store.js'); await s.saveLesson(`${window.pageTurner.clefs.key}|clefs`, x); }, rests);
    await session(a.page, 40); // (long enough for a look back worth waiting for)
    const found = await a.page.waitForFunction(() => { const l = window.pageTurner.clefs.last; return l && l.bars.length === 2 && { waiting: window.pageTurner.takes.learning && window.pageTurner.clefs.bars.length === 0 }; }, null, { timeout: 60000, polling: 20 }).then((h) => h.jsonValue(), () => null);
    await a.page.evaluate(what);
    await a.page.waitForFunction(() => !window.pageTurner.takes.learning, null, { timeout: 240000 }).catch(() => {});
    await a.page.waitForTimeout(3000);
    const after = await a.page.evaluate(async () => { const s = await import('./store.js'), c = window.pageTurner.clefs; return { bars: c.bars.length, kept: !!(await s.loadLesson(`${c.key}|clefs`)) }; });
    check(name, found && found.waiting && after.bars === 0 && !after.kept, JSON.stringify({ found, after }));
    await a.page.evaluate(() => { document.querySelector('#barsInput').value = ''; document.querySelector('#applyBtn').click(); });
    await a.page.waitForTimeout(2500);
  }
  errors.push(...a.errors);
  await a.ctx.close();

  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log(results.join('\n'));
  server.close();
  process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
