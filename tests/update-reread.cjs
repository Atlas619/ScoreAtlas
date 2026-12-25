// An update from the App Store's 1.0 to 1.1 (owner, 2026-12-15): a library made with the real 1.0 app (its code taken
// from git, commit 2ff6fc9) is opened with this version in the same browser profile. Everything is kept (pieces, their
// sheet music, markings, bookmarks, setlists, practice history, takes, tempo, settings); What's new shows once; pieces
// the reader made are read again by themselves with today's reader (a stand-in Audiveris): a failed reading and a
// clearly worse one keep the old sheet music, nothing starts offline, a new reading is put in place when its piece is
// opened (also after a reload), what was learned stays when the bars are the same and starts afresh (with a word) when
// they change; sheet music the pianist added is never read again; Listen for notes is on for those who never touched
// it; the setting turns re-reading off.
//   NODE_PATH="$(npm root -g)" [OLD=784deb8] node tests/update-reread.cjs      (about 2 minutes; OLD: from the App Store's 1.1)
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const { spawn, execSync } = require('child_process');
const { serve } = require('./serve.cjs');

const ROOT = path.resolve(__dirname, '..');
const VERSION = /VERSION = "(\d+)"/.exec(fs.readFileSync(path.join(ROOT, 'server/reader.mjs'), 'utf8'))[1]; // the reader's number today
const ORIGIN = `http://localhost:${process.env.PORT || 8765}`;
const READER = 'http://localhost:8794';
const OLD = process.env.OLD || '2ff6fc9'; // (784deb8: the App Store's 1.1)
const W = 'Sample: Warm-ups'; // the sample's name in the library // ScoreAtlas 1.0 (build 18), the App Store version

const errors = [];
(async () => {
  const results = [];
  const check = (name, ok, extra = '') => { const line = `${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  (' + extra + ')' : ''}`; results.push(line); if (process.env.VERBOSE) console.log(line); };
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-update-'));
  // the 1.0 app, as it was
  const oldRoot = path.join(tmp, 'v1.0');
  fs.mkdirSync(oldRoot);
  execSync(`git -C "${ROOT}" archive ${OLD} | tar -x -C "${oldRoot}"`);
  // the stand-in reader: what it reads (and whether it fails) is set by two files the test changes as it goes
  const mxlFile = path.join(tmp, 'mxl'), failFile = path.join(tmp, 'fail');
  fs.writeFileSync(mxlFile, ''); fs.writeFileSync(failFile, '');
  const readerProc = spawn(process.execPath, [path.join(ROOT, 'server/reader.mjs')], {
    env: { ...process.env, PORT: '8794', DATA: fs.mkdtempSync(path.join(os.tmpdir(), 'reader-')), AUDIVERIS: path.join(__dirname, 'fake-audiveris.sh'), FAKE_SLOW: '0.2', FAKE_MXL_FILE: mxlFile, FAKE_FAIL_FILE: failFile, TRUST_PROXY: '0', WORKERS: '1', DAILY_JOBS: '100', DAILY_PAGES: '2000' },
    stdio: 'ignore',
  });
  process.on('exit', () => { try { readerProc.kill(); } catch {} }); // also when the test stops early
  await new Promise((r) => setTimeout(r, 700));
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-profile-'));
  const fixture = (f) => path.join(__dirname, 'fixtures', f);

  // ---------------- 1.0: a library ----------------
  let server = await serve(oldRoot);
  let ctx = await chromium.launchPersistentContext(profile, { reducedMotion: 'reduce', viewport: { width: 1032, height: 1376 } });
  await ctx.addInitScript((u) => { try { localStorage.setItem('pt-reader-url', u); localStorage.setItem('pt-test-read', '1'); localStorage.setItem('pt-read-always', '1'); localStorage.setItem('pt-test-sample', '1'); } catch {} }, READER);
  let page = ctx.pages()[0] || (await ctx.newPage());
  page.on('pageerror', (e) => errors.push(`1.0: ${e.message}`));
  await page.goto(`${ORIGIN}/`);
  await page.waitForFunction(() => /\d+ \/ \d+/.test(document.querySelector('#pageNum').value));
  const sampleReady = await page.waitForFunction(() => /Sheet music/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 60000 }).then(() => true, () => false);
  check('1.0: the sample is in the library with its sheet music', sampleReady);
  for (const f of ['scan-test.pdf', 'aba_dc.pdf']) {
    await page.setInputFiles('#fileInput', [fixture(f)]);
    const read = await page.waitForFunction((n) => window.pageTurner.key && /Sheet music: 16 measures/.test(document.querySelector('#lessonInfo').textContent) && document.querySelector('#fileName').textContent === n, f.replace('.pdf', ''), { timeout: 120000 }).then(() => true, () => false);
    check(`1.0: ${f} read by the reader`, read, await page.textContent('#lessonInfo'));
    await page.waitForTimeout(800);
  }
  // (the sheet music is saved on the device a moment after it shows)
  let saved = false;
  for (let t = 0; t < 120 && !saved; t++) {
    saved = await page.evaluate(async () => { const st = await import('/store.js'); const m = await st.listMeta(); const ls = await Promise.all(m.map((x) => st.loadLesson(x.key))); return m.length === 3 && ls.every((l) => l && l.sections && l.sections.some((s) => s.fromScore)); });
    if (!saved) await page.waitForTimeout(500);
  }
  check('1.0: all three pieces saved with their sheet music', saved);
  // what a pianist has after using 1.0: markings, bookmarks, a setlist, practice history, takes and a tempo learned
  // (the takes and tempo as the app keeps them: tagged with the sheet music they belong to), and settings
  await page.evaluate(async (W) => {
    const st = await import('/store.js');
    const metas = await st.listMeta();
    const keyOf = (n) => metas.find((m) => m.name === n).key;
    const setlist = [{ id: 'sun', name: 'Sunday', items: [keyOf('aba_dc'), keyOf(W), keyOf('scan-test')] }];
    await st.saveSetlists(setlist);
    for (const name of ['aba_dc', 'scan-test']) {
      const key = keyOf(name);
      const read = await st.loadLesson(key); // (1.1 writes down which reader it was: an older one than today's)
      for (const x of read.sections) if (x.readerVersion) x.readerVersion = '13';
      await st.saveLesson(key, read);
      const lesson = await st.loadLesson(key);
      if (!lesson) throw new Error(`no lesson for ${name}: ${key}; lessons: ${(await st.entries('lessons')).map((e) => e[0]).join(' ')}; metas: ${metas.map((m) => m.name + '=' + m.key).join(' ')}`);
      const sec = lesson.sections.find((s) => s.fromScore);
      await st.saveLesson(`${key}|marks`, { v: 1, pages: { 1: [{ t: 'stamp', k: 'pp', x: 0.5, y: 0.3, c: '#1d1b18', z: 1 }, { t: 'note', s: `${name}: breathe`, x: 0.2, y: 0.6, c: '#b3261e', z: 1 }] } });
      await st.saveLesson(`${key}|bookmarks`, { list: [{ page: 2, name: 'Coda' }] });
      await st.saveLesson(`${key}|practice`, { sessions: [{ date: Date.now() - 86400000, seconds: 600, measures: { 1: 3, 2: 4 } }] });
      const N = 40;
      await st.saveLesson(`${key}|own`, { scoreTag: sec.taughtAt, takes: [{ length: N, chroma: new Float32Array(12 * N), onset: new Float32Array(12 * N), sound: new Uint8Array(N).fill(1), played: new Int16Array(N), measure: new Int16Array(N), from: 0, to: 0 }] });
      await st.saveLesson(`${key}|tempo`, { scoreTag: sec.taughtAt, history: [{ pace: 1.4, scale: 1, at: Date.now() }] });
    }
    localStorage.setItem('pt-settings', JSON.stringify({ turnShift: 0.5, highlight: true, tapTurns: false, awake: true, theme: 'dark', learn: true }));
    localStorage.setItem('pt-pen', JSON.stringify({ color: '#b3261e', size: 1.5, hl: 'rgba(255, 214, 0, 0.35)', tool: 'pen', stamp: 'pp' }));
    localStorage.setItem('pt-view', JSON.stringify({ twoUp: false, halfTurns: true, crop: false, darkPages: false }));
  }, W);
  // everything kept on the device, as 1.0 left it
  const snapshot = () => page.evaluate(async () => {
    const st = await import('/store.js');
    const enc = (v) => { // a stable text form of a stored value (typed arrays as their bytes)
      if (v instanceof Uint8Array || ArrayBuffer.isView(v)) { const b = new Uint8Array(v.buffer, v.byteOffset, v.byteLength); let h = 0; for (let i = 0; i < b.length; i++) h = (h * 31 + b[i]) >>> 0; return `<${v.constructor.name} ${v.length} ${h}>`; }
      if (Array.isArray(v)) return `[${v.map(enc).join(',')}]`;
      if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${k}:${enc(v[k])}`).join(',')}}`;
      return JSON.stringify(v);
    };
    const out = {};
    for (const store of ['files', 'lessons']) for (const [k, v] of await st.entries(store)) out[`${store}/${k}`] = enc(v);
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); out[`ls/${k}`] = localStorage.getItem(k); }
    return out;
  });
  const before = await snapshot();
  const keys = await page.evaluate(async () => { const st = await import('/store.js'); const m = await st.listMeta(); return Object.fromEntries(m.map((x) => [x.name, x.key])); });
  check('1.0: three pieces kept', Object.keys(keys).length === 3, Object.keys(keys).join(', '));
  await ctx.close();
  await new Promise((r) => server.close(r));

  // ---------------- 1.1: the update ----------------
  server = await serve(ROOT);
  fs.writeFileSync(failFile, 'fail'); // the first reading again fails
  ctx = await chromium.launchPersistentContext(profile, { reducedMotion: 'reduce', viewport: { width: 1032, height: 1376 } });
  await ctx.addInitScript((u) => { try { localStorage.setItem('pt-reader-url', u); localStorage.setItem('pt-test-whatsnew', '1'); localStorage.setItem('pt-test-reread', '1'); localStorage.setItem('pt-test-notes-default', '1'); } catch {} }, READER);
  page = ctx.pages()[0] || (await ctx.newPage());
  page.on('pageerror', (e) => errors.push(`1.1: ${e.message}`));
  if (process.env.VERBOSE) page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`console: ${m.text()}`); });
  await page.goto(`${ORIGIN}/`);
  await page.waitForFunction(() => /\d+ \/ \d+/.test(document.querySelector('#pageNum').value));
  const wn = await page.waitForSelector('#whatsNew:not([hidden])', { timeout: 5000 }).then(() => true, () => false);
  check("What's new shows by itself after the update", wn);
  check("... it mentions the pieces read again, with the switch on", /read my pieces again/i.test(await page.textContent("#wnBody")) && await page.isChecked('#wnReread'));
  // nothing is sent before the pianist has seen it
  await page.waitForTimeout(1500);
  check('... nothing is read again while it is open', !Object.keys((await page.evaluate(() => window.pageTurner.reread)).pieces || {}).length);
  // everything kept: every stored value from 1.0 is still there and the same (a piece's own lesson may gain what 1.1
  // adds to it on opening, e.g. its written notes for Listen for notes: its sheet music must be the same file)
  const after = await snapshot();
  const missing = [], changed = [];
  for (const [k, v] of Object.entries(before)) {
    if (k === 'ls/pt-settings') continue; // checked below
    if (!(k in after)) missing.push(k);
    // (takes and tempo carry the tag of the sheet music they belong to: when 1.1 makes the open piece's sheet music
    // again on opening, the tag follows it; what they hold must be the same)
    else if (/\|(own|tempo)$/.test(k) && after[k].replace(/scoreTag:\d+/, '') === v.replace(/scoreTag:\d+/, '')) continue;
    else if (after[k] !== v && !/^lessons\/[^|]+$/.test(k)) changed.push(k);
  }
  check('every piece, marking, bookmark, setlist, practice session, take and tempo is kept', !missing.length && !changed.length, [...missing.map((k) => 'missing ' + k), ...changed.map((k) => 'changed ' + k)].join('; ').slice(0, 300));
  const scoreFiles = await page.evaluate(async (ks) => { const st = await import('/store.js'); const out = {}; for (const [n, k] of Object.entries(ks)) { const l = await st.loadLesson(k); const s = l && l.sections.find((x) => x.fromScore); out[n] = s ? { len: s.scoreFile.length, readByApp: !!s.readByApp, taughtAt: s.taughtAt } : null; } return out; }, keys);
  check('... each piece keeps its sheet music', scoreFiles['aba_dc'] && scoreFiles['scan-test'] && scoreFiles[W] && scoreFiles['aba_dc'].readByApp && !scoreFiles[W].readByApp, JSON.stringify(scoreFiles));
  const s11 = await page.evaluate(() => window.pageTurner.settings);
  check('settings kept (dark, turn earlier, no tap turns)', s11.theme === 'dark' && s11.turnShift === 0.5 && s11.tapTurns === false && (await page.getAttribute('html', 'data-theme')) === 'dark');
  check('Listen for notes is on (never touched in 1.0)', s11.notes === true);
  check('the library lists all three pieces', (await page.evaluate(async () => (await (await import('/store.js')).listMeta()).length)) === 3);
  check('the setlist is kept', (await page.evaluate(async () => (await (await import('/store.js')).loadSetlists())[0].items.length)) === 3);

  // keep the second reader-made piece out of the way until later, then close What's new: the first reading starts
  const state = (k) => page.evaluate((key) => (window.pageTurner.reread.pieces || {})[key] || null, k);
  const setRecord = (k, rec) => page.evaluate(([key, r]) => { const st = JSON.parse(localStorage.getItem('pt-reread') || '{}'); st.pieces = st.pieces || {}; st.pieces[key] = r; localStorage.setItem('pt-reread', JSON.stringify(st)); }, [k, rec]);
  await setRecord(keys['scan-test'], { v: VERSION, result: 'skip', at: Date.now() });
  await page.click('#wnDone');
  check("What's new closes and is marked as seen", await page.isHidden('#whatsNew') && (await page.evaluate(() => window.pageTurner.whatsNew.seen)));
  const waitResult = (k, re, ms = 60000) => page.waitForFunction(([key, r]) => { const p = (window.pageTurner.reread.pieces || {})[key]; return p && new RegExp(r).test(p.result); }, [k, re], { timeout: ms }).then(() => true, () => false);
  const failed = await waitResult(keys['aba_dc'], '^failed$');
  check('a reading that fails ...', failed, JSON.stringify(await state(keys['aba_dc'])));
  const r1 = await page.evaluate(() => window.pageTurner.reading);
  check('... keeps the old sheet music', r1 && r1.taughtAt === scoreFiles['aba_dc'].taughtAt && (r1.readerVersion === null || r1.readerVersion === '13'), JSON.stringify(r1));

  // a clearly worse reading (6 bars on one page instead of 16 on two): the old one stays
  fs.writeFileSync(failFile, '');
  fs.writeFileSync(mxlFile, fixture('aba_dc_short.mxl'));
  await setRecord(keys['aba_dc'], { v: VERSION, result: 'failed', tries: 1, at: 0 });
  await page.evaluate(() => window.pageTurner.rereadNow());
  const kept = await waitResult(keys['aba_dc'], '^kept$');
  const rk = await state(keys['aba_dc']);
  check('a clearly worse reading is thrown away, and the old one kept', kept && /\b(pages?|bars?|notes?) read instead of\b/.test(rk.why || '') && (await page.evaluate(() => window.pageTurner.reading.taughtAt)) === scoreFiles['aba_dc'].taughtAt, JSON.stringify(rk));

  // offline: nothing starts; back online, the reading goes ahead
  fs.writeFileSync(mxlFile, fixture('aba_dc.mxl'));
  await page.click('#libraryBtn');
  await page.waitForSelector('#library:not([hidden]) .lib-piece', { timeout: 5000 }).catch(() => {});
  await page.click('.lib-piece[data-piece="Sample: Warm-ups"] .lib-name');
  await page.waitForFunction(() => document.querySelector('#fileName').textContent === 'Sample: Warm-ups', null, { timeout: 10000 }).catch(() => {});
  await setRecord(keys['aba_dc'], { v: VERSION, result: 'failed', tries: 1, at: 0 });
  await ctx.setOffline(true);
  await page.evaluate(() => window.pageTurner.rereadNow());
  await page.waitForTimeout(2500);
  check('offline, nothing is sent', (await state(keys['aba_dc'])).result === 'failed');
  await ctx.setOffline(false);
  const ready = await waitResult(keys['aba_dc'], '^ready$', 60000);
  check('back online, the piece is read again and waits to be opened', ready, JSON.stringify(await state(keys['aba_dc'])));
  check('... the closed piece still has its old sheet music', (await page.evaluate(async (k) => { const l = await (await import('/store.js')).loadLesson(k); return l.sections.find((s) => s.fromScore).taughtAt; }, keys['aba_dc'])) === scoreFiles['aba_dc'].taughtAt);

  // after a reload, opening the piece puts the new reading in place: the same bars, so takes and tempo stay
  await page.reload();
  await page.waitForFunction(() => /\d+ \/ \d+/.test(document.querySelector('#pageNum').value));
  await page.click('#libraryBtn');
  await page.waitForSelector('#library:not([hidden]) .lib-piece', { timeout: 5000 }).catch(() => {});
  await page.click('.lib-piece[data-piece="aba_dc"] .lib-name');
  const updated = await waitResult(keys['aba_dc'], '^updated$', 60000);
  const r2 = await page.evaluate(() => window.pageTurner.reading);
  check('after a reload, opening the piece puts the new reading in place', updated && r2.readerVersion === VERSION && r2.source === 'own' && r2.taughtAt !== scoreFiles['aba_dc'].taughtAt, JSON.stringify(r2));
  const toast = await page.textContent('#toast');
  check('... with a notice', /read again with the new reader/.test(toast), toast);
  const learned = await page.evaluate(async ([k, tag]) => { const st = await import('/store.js'); const [own, tempo, marks] = await Promise.all([st.loadLesson(`${k}|own`), st.loadLesson(`${k}|tempo`), st.loadLesson(`${k}|marks`)]); return { own: own && own.scoreTag === tag && own.takes.length, tempo: tempo && tempo.scoreTag === tag && tempo.history.length, marks: marks && marks.pages[1].length }; }, [keys['aba_dc'], r2.taughtAt]);
  check('... the same bars: takes and tempo kept with it, markings as they were', learned.own === 1 && learned.tempo === 1 && learned.marks === 2, JSON.stringify(learned));

  // the bars change (a bar more): what was learned starts afresh, and the notice says so
  fs.writeFileSync(mxlFile, fixture('aba_dc_more.mxl'));
  await page.click('#libraryBtn');
  await page.waitForSelector('#library:not([hidden]) .lib-piece', { timeout: 5000 }).catch(() => {});
  await page.click('.lib-piece[data-piece="scan-test"] .lib-name');
  await page.waitForFunction(() => document.querySelector('#fileName').textContent === 'scan-test', null, { timeout: 10000 }).catch(() => {});
  await setRecord(keys['scan-test'], null);
  await page.evaluate(() => { const st = JSON.parse(localStorage.getItem('pt-reread') || '{}'); st.budget = null; localStorage.setItem('pt-reread', JSON.stringify(st)); });
  await page.evaluate(() => window.pageTurner.rereadNow());
  const upd2 = await waitResult(keys['scan-test'], '^updated$', 60000);
  const toast2 = await page.textContent('#toast');
  check('an open piece is updated as soon as its new reading arrives', upd2 && (await page.evaluate(() => window.pageTurner.reading.measures)) === 17, JSON.stringify(await state(keys['scan-test'])));
  check('... its bars changed: takes and tempo start afresh, and the notice says so', /starts afresh/.test(toast2) && (await page.evaluate(async (k) => { const st = await import('/store.js'); return !(await st.loadLesson(`${k}|own`)) && !(await st.loadLesson(`${k}|tempo`)); }, keys['scan-test'])), toast2);
  check('... its markings stay', (await page.evaluate(async (k) => (await (await import('/store.js')).loadLesson(`${k}|marks`)).pages[1].length, keys['scan-test'])) === 2);

  // sheet music the pianist added is never read again; the Settings line says what happened
  await page.evaluate(() => window.pageTurner.rereadNow());
  await page.waitForTimeout(1500);
  const wu = await state(keys[W]);
  check('sheet music the pianist added is never read again', !wu || wu.result === 'skip', JSON.stringify(wu));
  // a piece read from a cleaner copy before 1.1 (the copy wasn't kept) is left alone and named in Settings
  await page.evaluate(() => { const st = JSON.parse(localStorage.getItem('pt-reread') || '{}'); st.pieces = st.pieces || {}; st.pieces['cleaner-test|9'] = { v: '8', result: 'cleaner', name: 'Concerto from a cleaner copy', at: Date.now() }; localStorage.setItem('pt-reread', JSON.stringify(st)); });
  await page.click('#viewBtn'); await page.click('#openSettings');
  check('Settings → Reading your music shows what happened, with the switch on', await page.isVisible('#rereadStatus') && /read again/.test(await page.textContent('#rereadStatus')) && await page.isChecked('#setReread'), await page.textContent('#rereadStatus'));
  check('... and names a piece read from a cleaner copy that was left alone', /1 read from a cleaner copy left as it is \(“Concerto from a cleaner copy”\)/.test(await page.textContent('#rereadStatus')), await page.textContent('#rereadStatus'));
  check('... and Listen for notes on', await page.isChecked('#setNotes'));
  // the switch turns it off (kept after a reload)
  await page.uncheck('#setReread');
  check('the switch turns re-reading off', !(await page.evaluate(() => window.pageTurner.rereadAllowed)));
  await page.reload();
  await page.waitForFunction(() => /\d+ \/ \d+/.test(document.querySelector('#pageNum').value));
  check('... and stays off after a reload; What\'s new doesn\'t show again', !(await page.evaluate(() => window.pageTurner.rereadAllowed)) && await page.isHidden('#whatsNew'));
  // What's new any time from Settings → About and Help
  await page.evaluate(() => document.querySelector('#helpNew').click());
  check("What's new opens again from Help", await page.isVisible('#whatsNew'));
  await page.keyboard.press('Escape');
  check('... and Escape closes it', await page.isHidden('#whatsNew'));
  // Listen for notes: turned off by the pianist, it stays off
  await page.click('#viewBtn'); await page.click('#openSettings');
  check('... still off in Settings', !(await page.isChecked('#setReread')));
  await page.uncheck('#setNotes');
  await page.reload();
  await page.waitForFunction(() => /\d+ \/ \d+/.test(document.querySelector('#pageNum').value));
  check('Listen for notes turned off by the pianist stays off', (await page.evaluate(() => window.pageTurner.settings.notes)) === false);
  check('no errors on the page', !errors.length, errors.slice(0, 3).join(' | '));
  await ctx.close();

  // a brand-new pianist: the welcome tour, no What's new, Listen for notes on
  const fresh = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'pt-fresh-')), { reducedMotion: 'reduce', viewport: { width: 1032, height: 1376 } });
  await fresh.addInitScript(() => { try { localStorage.setItem('pt-test-whatsnew', '1'); localStorage.setItem('pt-test-notes-default', '1'); } catch {} });
  const fp = fresh.pages()[0] || (await fresh.newPage());
  await fp.goto(`${ORIGIN}/`);
  await fp.waitForFunction(() => /\d+ \/ \d+/.test(document.querySelector('#pageNum').value)).catch(() => {});
  await fp.waitForTimeout(1200);
  check("a new pianist doesn't get What's new (the tour is theirs), and it counts as seen", await fp.isHidden('#whatsNew') && (await fp.evaluate(() => window.pageTurner.whatsNew.seen)));
  check('... Listen for notes is on', (await fp.evaluate(() => window.pageTurner.settings.notes)) === true);
  await fresh.close();

  await new Promise((r) => server.close(r));
  readerProc.kill();
  for (const r of results) console.log(r);
  const failedN = results.filter((r) => r.startsWith('FAIL')).length;
  console.log(`\n${results.length - failedN} passed, ${failedN} failed`);
  process.exit(failedN ? 1 : 0);
})().catch((e) => { console.error(e); console.error(errors.join('\n')); process.exit(1); });
