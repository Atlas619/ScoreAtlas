// What went wrong when the app was attacked on purpose (2026-12-24), so that it can't come back: broken files, a storage
// that is cut off or never answers, music shared by somebody else, two windows, low windows. About 40 seconds.
//   NODE_PATH="$(npm root -g)" node tests/trouble.cjs
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const { serve } = require('./serve.cjs');

const ROOT = path.resolve(__dirname, '..'), PORT = Number(process.env.PORT || 8765), URL_ = `http://localhost:${PORT}/`;
const ABA = [path.join(__dirname, 'fixtures/aba_dc.pdf'), path.join(__dirname, 'fixtures/aba_dc.mxl')];
const results = [], check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra !== '' ? '  (' + extra + ')' : ''}`);

// a small PDF made on the spot
function pdf(text, pages = 1) {
  const o = ['<</Type/Catalog/Pages 2 0 R>>', `<</Type/Pages/Count ${pages}/Kids[${Array.from({ length: pages }, (_, i) => `${3 + 2 * i} 0 R`).join(' ')}]>>`];
  for (let i = 0; i < pages; i++) {
    const st = `BT /F1 24 Tf 40 700 Td (${text} ${i + 1}) Tj ET`;
    o.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents ${4 + 2 * i} 0 R/Resources<</Font<</F1<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>>>>>>>`, `<</Length ${st.length}>>stream\n${st}\nendstream`);
  }
  let out = '%PDF-1.4\n';
  const at = o.map((s, i) => { const p = out.length; out += `${i + 1} 0 obj\n${s}\nendobj\n`; return p; }), x = out.length;
  return Buffer.from(`${out}xref\n0 ${o.length + 1}\n0000000000 65535 f \n${at.map((a) => String(a).padStart(10, '0') + ' 00000 n \n').join('')}trailer<</Size ${o.length + 1}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`, 'latin1');
}
const file = (name, buffer) => ({ name, mimeType: 'application/octet-stream', buffer });

(async () => {
  const server = await serve(ROOT, PORT), browser = await chromium.launch();
  const open = async (init, size = { width: 820, height: 1180 }) => {
    const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: size, serviceWorkers: 'block' }), p = await ctx.newPage();
    p.errors = [];
    p.on('pageerror', (e) => p.errors.push(e.message));
    if (init) await p.addInitScript(init);
    await p.goto(URL_);
    await p.waitForFunction(() => /\d \/ \d/.test(document.querySelector('#pageNum').textContent), null, { timeout: 15000 }).catch(() => {});
    return p;
  };
  const add = async (p, files, until) => { await p.setInputFiles('#fileInput', files); if (until) await p.waitForFunction(until, null, { timeout: 15000 }).catch(() => {}); };
  const names = (p) => p.evaluate(async () => (await (await import('./store.js')).listMeta()).map((m) => m.name).sort().join(', '));
  const says = (p, re) => p.waitForFunction((r) => new RegExp(r).test(document.body.innerText), re.source, { timeout: 25000 }).then(() => true, () => false);
  const file_ = (p, t) => p.waitForFunction((x) => document.querySelector('#fileName').textContent === x, t, { timeout: 8000 }).then(() => true, () => false);
  const line = async (p, y) => { await p.bringToFront(); await p.click('#markBtn'); await p.click('[data-tool="pen"]'); await p.waitForTimeout(500); await p.mouse.move(250, y); await p.mouse.down(); await p.mouse.move(420, y + 30, { steps: 5 }); await p.mouse.up(); await p.click('#markDone'); await p.waitForTimeout(700); };
  const strokes = (p) => p.evaluate(async () => (await (await import('./store.js')).entries('lessons')).filter(([k]) => /\|marks$/.test(k)).reduce((n, [, v]) => n + Object.values(v.pages).flat().length, 0));

  const parts = {
    async files() {
      const p = await open();
      const before = await p.textContent('#fileName');
      await add(p, [file('none.pdf', pdf('x', 0))]);
      check('a PDF without pages is refused, the open piece stays', (await says(p, /Couldn’t open none\.pdf/)) && (await p.textContent('#fileName')) === before);
      await add(p, [file('broken.scoreatlas', Buffer.from('PKzzz')), file('good.pdf', pdf('good'))]);
      check('a broken file doesn’t keep the good one out, and is named', (await file_(p, 'good')) && (await says(p, /Couldn’t add broken\.scoreatlas/)));
      await add(p, [file('.pdf', pdf('nameless'))]);
      check('a file without a name gets one', await file_(p, 'Untitled'));
      const mxl = fs.readFileSync(ABA[1]);
      await add(p, [file('夜曲.pdf', pdf('night', 2)), file('月光.pdf', pdf('moon')), file('夜曲.mxl', mxl)]);
      check('names in other alphabets: the sheet music goes to its own PDF', (await says(p, /1 with sheet music/)) && await p.evaluate(async () => { const s = await import('./store.js'), l = Object.fromEntries((await s.listMeta()).map((m) => [m.name, m.key])); return !!(await s.loadLesson(l['夜曲'])) && !(await s.loadLesson(l['月光'])); }));
      check('no errors', !p.errors.length, p.errors.join('; '));
    },
    // "Couldn’t open ..." stays to be read: until 2026-12-28 it was gone at once when the page behind it was drawn after it, or sheet music was being prepared
    async told() {
      const up = (p) => p.evaluate(() => /Couldn’t open none\.pdf/.test(document.querySelector('#statusText').textContent) && !document.querySelector('#status').hidden), none = [file('none.pdf', pdf('x', 0))];
      // the first page's drawing is held back from the moment its number shows until the message is up
      const p = await open(() => { const raf = window.requestAnimationFrame.bind(window), held = []; let hold = false; window.requestAnimationFrame = (f) => (hold ? held.push(f) : raf(f)); window.GO = () => { hold = false; held.forEach((f) => raf(f)); return held.length; };
        document.addEventListener('DOMContentLoaded', () => { const n = document.querySelector('#pageNum'), o = new MutationObserver(() => { if (/\d \/ \d/.test(n.textContent)) { hold = true; o.disconnect(); } }); o.observe(n, { childList: true, characterData: true, subtree: true }); }); });
      await add(p, none); for (let i = 0; i < 100 && !(await up(p)); i++) await p.waitForTimeout(100);
      const first = await up(p), held = await p.evaluate(() => GO()); await p.waitForFunction(() => document.querySelector('#sheet canvas'), null, { timeout: 15000 }); await p.waitForTimeout(500);
      check('“Couldn’t open” stays when the page behind it is drawn after it', first && held > 0 && (await up(p)), `${first}, ${held} held back, then ${await up(p)}`);
      const q = await open(), music = Buffer.from(`<?xml version="1.0"?><score-partwise version="3.1"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">${Array.from({ length: 96 }, (_, i) => `<measure number="${i + 1}">${i && i % 4 === 0 ? '<print new-page="yes"/>' : ''}${i ? '' : '<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>'}<note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note></measure>`).join('')}</part></score-partwise>`);
      await add(q, [file('long.pdf', pdf('long', 24))]); await file_(q, 'long');
      await q.evaluate(() => { window.SAID = []; new MutationObserver(() => SAID.push(document.querySelector('#statusText').textContent)).observe(document.querySelector('#statusText'), { childList: true, characterData: true, subtree: true }); });
      await q.setInputFiles('#scoreInput', [file('long.musicxml', music)]); await q.waitForFunction(() => /page 2 of/.test(document.querySelector('#statusText').textContent), null, { timeout: 30000 });
      await add(q, none); await q.waitForFunction(() => /96 measures/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 60000 });
      const after = await q.evaluate(() => SAID.slice(SAID.findIndex((x) => /Couldn’t open/.test(x)) + 1));
      check('... and while sheet music is being prepared', (await q.evaluate(() => SAID.some((x) => /Couldn’t open/.test(x)))) && (!after.length || after[0] === '' ), after.slice(0, 2).join(' | '));
    },
    // sheet music that takes a while to prepare, and another piece opened (or the pianist playing) meanwhile: until 2026-12-24 it replaced the other piece's own
    async switched() {
      const p = await open(), music = (pages, step) => Buffer.from(`<?xml version="1.0"?><score-partwise version="3.1"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">${Array.from({ length: pages * 4 }, (_, i) => `<measure number="${i + 1}">${i && i % 4 === 0 ? '<print new-page="yes"/>' : ''}${i ? '' : '<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>'}${[0, 1, 2, 3].map((k) => `<note><pitch><step>${step}</step><octave>${3 + ((i + k) % 3)}</octave></pitch><duration>1</duration><type>quarter</type></note>`).join('')}</measure>`).join('')}</part></score-partwise>`);
      const kept = () => p.evaluate(async () => { const s = await import('./store.js'), out = {}; for (const m of await s.listMeta()) { const l = await s.loadLesson(m.key); out[m.name.replace('.pdf', '')] = (l ? l.sections : []).map((x) => x.measures).join(); } return out; });
      const page = (n) => p.waitForFunction((k) => document.querySelector('#statusText').textContent.includes(`page ${k} of`), n, { timeout: 30000 }), bars = (n) => p.waitForFunction((k) => document.querySelector('#lessonInfo').textContent.includes(`${k} measures`), n, { timeout: 60000 });
      const card = async (name) => { await p.click('#libraryBtn'); await p.click(`.lib-piece[data-piece="${name}"] .lib-name`); await file_(p, name); };
      await add(p, [file('one.pdf', pdf('one', 14))]); await file_(p, 'one'); await p.setInputFiles('#scoreInput', [file('one.musicxml', music(14, 'C'))]); await bars(56);
      await add(p, [file('two.pdf', pdf('two', 14))]); await file_(p, 'two'); await p.setInputFiles('#scoreInput', [file('two.musicxml', music(12, 'E'))]); await page(3);
      await card('one'); const both = async () => { for (let i = 0; i < 120 && !(await kept()).two; i++) await p.waitForTimeout(500); };
      check('another piece opened while sheet music is prepared: it is finished all the same', await says(p, /The sheet music for “two” is ready/));
      const k = await kept(); check('... for the piece it was added to', k.one === '56' && k.two === '48' && (await p.textContent('#lessonInfo')).includes('56 measures'), JSON.stringify(k));
      await card('two'); await bars(48); check('... and is there when that one is opened again', true);
      // a reading from the server, put in place when its piece is opened
      const reading = (n, step) => p.evaluate(async ([n, bytes]) => { const s = await import('./store.js'), m = (await s.listMeta()).find((x) => x.name.startsWith('two')); await s.saveLesson(m.key, null); await s.saveLesson(`${m.key}|read`, { bytes: new Uint8Array(bytes), name: 'two.musicxml' }); }, [n, [...music(n, step)]]);
      await card('one'); await bars(56); await reading(11, 'E'); await card('two'); await page(3); await card('one'); await both(); const k2 = await kept();
      check('... a reading from the server too', k2.one === '56' && k2.two === '44', JSON.stringify(k2));
      // Edit pages prepares it again for the new pages
      await bars(56); for (let i = 0; i < 8 && (await p.isHidden('#pagesPanel')); i++) { if (await p.isHidden('#card')) await p.click('#helpBtn'); await p.click('#editPagesBtn'); await p.waitForTimeout(700); }
      await p.click('.pe-page:nth-child(14)'); await p.click('.pe-tools [data-do="out"]'); await p.click('.pe-save'); await page(3); await card('two'); await bars(44); await says(p, /Saved: 13 pages/);
      await card('one'); await bars(56); const k3 = await kept(); check('... and Edit pages', k3.one === '56' && k3.two === '44' && (await p.evaluate(() => document.querySelector('#pageNum').value)).endsWith('/ 13'), JSON.stringify(k3));
      // the pianist plays meanwhile: it waits
      await card('two'); await bars(44); await p.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream; });
      const was = await p.evaluate(() => window.pageTurner.tempo.taughtAt), now = () => p.evaluate(() => window.pageTurner.tempo.taughtAt); await p.setInputFiles('#scoreInput', [file('new.musicxml', music(13, 'G'))]); await page(3); await p.click('#followBtn');
      await p.waitForTimeout(5000); check('Follow started meanwhile: the sheet music being followed stays', (await now()) === was);
      await p.click('#followBtn'); await bars(52); check('... and the new one comes after it', (await kept()).two === '52');
      // made again by the app itself (here: its bars were found by an older version), and removed meanwhile: it stays removed
      await p.evaluate(async () => { const s = await import('./store.js'), m = (await s.listMeta()).find((x) => x.name.startsWith('two')), l = await s.loadLesson(m.key); l.sections[0].layoutVersion = 1; await s.saveLesson(m.key, l); });
      await card('one'); await bars(56); await card('two'); await page(3); await p.evaluate(() => { for (let i = 0; i < 2; i++) document.querySelector('#forgetBtn').click(); });
      await p.waitForTimeout(6000); check('sheet music removed while it is made again: it stays removed', !(await kept()).two, JSON.stringify(await kept()));
      // its bars found again (an older version found them): what was learned from playing stays, and belongs to the piece made again
      await card('one'); await bars(56); const take = (put) => p.evaluate(async (put) => { const s = await import('./store.js'), m = (await s.listMeta()).find((x) => x.name.startsWith('one')), l = await s.loadLesson(m.key), sec = l.sections[0];
        if (put) { sec.layoutVersion = 1; await s.saveLesson(m.key, l); await s.saveLesson(`${m.key}|own`, { scoreTag: sec.taughtAt, takes: [{ start: 0, end: 1 }] }); } const o = await s.loadLesson(`${m.key}|own`); return { v: sec.layoutVersion, n: o?.takes?.length, same: o?.scoreTag === sec.taughtAt, at: sec.taughtAt }; }, put);
      const old = await take(true); await card('two'); await card('one'); let now2 = old; for (let i = 0; i < 40 && now2.v === 1; i++) { await p.waitForTimeout(500); now2 = await take(false); }
      await p.waitForTimeout(500); now2 = await take(false); check('bars found again: what was learned from playing stays', now2.v > 1 && now2.at !== old.at && now2.n === 1 && now2.same, JSON.stringify(now2)); await card('two');
      // Forget what it learned, tapped while it is made again: what was learned is gone all the same
      await card('one'); await bars(56);
      await p.evaluate(async () => { const s = await import('./store.js'), m = (await s.listMeta()).find((x) => x.name.startsWith('one')), l = await s.loadLesson(m.key); Object.assign(l.sections[0], { layoutVersion: 1, tempoScale: 0.8 }); await s.saveLesson(m.key, l); });
      await card('two'); await card('one'); await page(3); await p.evaluate(() => document.querySelector('#forgetLearnedBtn').click());
      const said = await says(p, /Forgot what it learned/), pace = await p.evaluate(async () => { const s = await import('./store.js'), m = (await s.listMeta()).find((x) => x.name.startsWith('one')); return (await s.loadLesson(m.key)).sections[0].tempoScale || 1; });
      check('Forget what it learned while it is made again: forgotten', said && pace === 1, `${said} ${pace}`);
      // a newer reading that comes while the one before is put in place is used
      await p.evaluate(async ([a, b]) => { const s = await import('./store.js'), m = (await s.listMeta()).find((x) => x.name.startsWith('two')); window.newer = () => s.saveLesson(`${m.key}|read`, { bytes: new Uint8Array(b), name: 'two.musicxml' }); await s.saveLesson(`${m.key}|read`, { bytes: new Uint8Array(a), name: 'two.musicxml' }); }, [[...music(11, 'E')], [...music(12, 'E')]]);
      await card('two'); await page(3); await p.evaluate(() => window.newer()); await bars(48).catch(() => {});
      check('a newer reading that comes meanwhile is used', (await kept()).two === '48', JSON.stringify(await kept()));
      // Edit pages saved while new sheet music is prepared: it comes along
      await p.setInputFiles('#scoreInput', [file('new.musicxml', music(13, 'G'))]); await page(2);
      for (let i = 0; i < 8 && (await p.isHidden('#pagesPanel')); i++) { if (await p.isHidden('#card')) await p.click('#helpBtn'); await p.click('#editPagesBtn'); await p.waitForTimeout(700); }
      await p.click('.pe-page:nth-child(13)'); await p.click('.pe-tools [data-do="out"]'); await p.click('.pe-save'); await says(p, /Saved: 13 pages/); await bars(52).catch(() => {});
      check('Edit pages saved while sheet music is prepared: it comes along', (await kept()).two === '52', JSON.stringify(await kept()));
      // ... and when another piece is opened before it is saved, nothing is saved, and above all not over that piece
      const edit = async (n) => { for (let i = 0; i < 8 && (await p.isHidden('#pagesPanel')); i++) { if (await p.isHidden('#card')) await p.click('#helpBtn'); await p.click('#editPagesBtn'); await p.waitForTimeout(700); } await p.click(`.pe-page:nth-child(${n})`); await p.click('.pe-tools [data-do="out"]'); };
      const pieces = () => p.evaluate(async () => (await (await import('./store.js')).listMeta()).map((m) => `${m.name} ${m.pages}`).sort().join(', ')), had = await pieces();
      await p.setInputFiles('#scoreInput', [file('new.musicxml', music(12, 'G'))]); await page(2); await edit(12); await p.click('.pe-save'); await card('one'); await bars(56); await both(); await p.waitForTimeout(3000);
      check('another piece opened while Edit pages saves: it stays as it was', /^one 13, two 1[23]$/.test(await pieces()) && (await kept()).one === '56', // (saved before the other opened: two has 12)
        `${had} / ${await pieces()}`);
      // several added, and Follow tapped after the first: the playing isn't cut off
      await p.setInputFiles('#fileInput', [file('one.musicxml', music(13, 'D')), file('two.musicxml', music(11, 'D'))]); await page(2);
      const at = () => p.evaluate(() => `${document.querySelector('#fileName').textContent} ${window.pageTurner.mode}`); await p.click('#followBtn'); await p.waitForTimeout(4000);
      check('sheet music for several added, and Follow tapped meanwhile: it goes on', (await at()) === 'one follow', await at());
      await p.click('#followBtn'); const told = await says(p, /Added sheet music to 2 pieces/); await both(); const k9 = await kept();
      check('... and the rest comes after it', told && k9.one === '52' && k9.two === '44', JSON.stringify(k9));
      check('... no page errors', !p.errors.length, p.errors[0] || '');
    },
    async storage() {
      const p = await open(() => { const o = IDBFactory.prototype.open; window.dbs = []; IDBFactory.prototype.open = function (...a) { const r = o.apply(this, a); r.addEventListener('success', () => window.dbs.push(r.result)); return r; }; });
      await p.evaluate(() => window.dbs.forEach((d) => d.close()));
      await add(p, [file('after.pdf', pdf('after'))], () => document.querySelector('#fileName').textContent === 'after');
      for (let i = 0; i < 20 && !/after/.test(await names(p)); i++) await p.waitForTimeout(300);
      check('the iPad cut the storage off: the next piece is kept all the same', /after/.test(await names(p)), await names(p));
      const q = await open(() => { IDBFactory.prototype.open = () => ({}); });
      check('a storage that never answers: the app starts without it', /\d \/ \d/.test(await q.textContent('#pageNum')));
    },
    async shared() {
      const p = await open();
      await add(p, [file('mine.pdf', pdf('mine'))], () => document.querySelector('#fileName').textContent === 'mine');
      await p.waitForTimeout(500);
      await line(p, 500);
      const bytes = await p.evaluate(async () => {
        const { makeBackup } = await import('./share.js'), { unzipSync, zipSync, strFromU8, strToU8 } = await import('./vendor/fflate/fflate.js');
        const files = unzipSync(new Uint8Array(await (await makeBackup({ keys: [(await (await import('./store.js')).listMeta()).find((m) => m.name === 'mine').key] })).file.arrayBuffer())), d = JSON.parse(strFromU8(files['scoreatlas.json']));
        const marks = d.stores.lessons.find(([k]) => /\|marks$/.test(k))[1], pg = Object.keys(marks.pages)[0], theirs = JSON.parse(JSON.stringify(marks.pages[pg][0]));
        theirs.color = '#c62828';
        marks.pages[pg] = [theirs];
        d.settings = { 'pt-reader-url': 'https://example.com' };
        files['scoreatlas.json'] = strToU8(JSON.stringify(d));
        return [...zipSync(files)];
      });
      await add(p, [file('from-a-friend.scoreatlas', Buffer.from(bytes))]);
      await p.waitForTimeout(1500);
      check('music shared by somebody else: their markings are added, one’s own stay', (await strokes(p)) === 2, await strokes(p));
      check('and it can’t change the settings', (await p.evaluate(() => localStorage.getItem('pt-reader-url'))) === null);
      // the same file on another piece's page 2: nothing of that piece is in it, so it stays where it is
      await add(p, [file('other.pdf', pdf('other', 3))], () => document.querySelector('#fileName').textContent === 'other');
      await p.waitForTimeout(500);
      await p.keyboard.press('ArrowRight'); await p.waitForTimeout(400);
      const at = await p.textContent('#pageNum');
      const set = await p.evaluate(async (b) => { // the same as a setlist
        const { unzipSync, zipSync, strFromU8, strToU8 } = await import('./vendor/fflate/fflate.js'), files = unzipSync(new Uint8Array(b));
        files['scoreatlas.json'] = strToU8(JSON.stringify({ ...JSON.parse(strFromU8(files['scoreatlas.json'])), shared: 'Choir' }));
        return [...zipSync(files)];
      }, bytes);
      await add(p, [file('from-a-friend.scoreatlas', Buffer.from(set))]);
      await p.waitForTimeout(1500);
      check('a shared setlist without the open piece: its page stays', /^2 /.test(at) && (await p.textContent('#pageNum')) === at, `${at}, then ${await p.textContent('#pageNum')}`);
      await add(p, [file('from-a-friend.scoreatlas', Buffer.from(bytes))]);
      await p.waitForTimeout(1500);
      check('one piece sent alone opens', (await p.textContent('#fileName')) === 'mine', await p.textContent('#fileName'));
      await add(p, [file('mine.pdf', pdf('mine'))], () => document.querySelector('#fileName').textContent === 'mine');
      await p.waitForTimeout(500);
      await line(p, 800);
      check('the next line drawn keeps all of them', (await strokes(p)) === 3, await strokes(p));
      const whole = await p.evaluate(async () => [...new Uint8Array(await (await (await import('./share.js')).makeBackup()).file.arrayBuffer())]);
      const less = await p.evaluate(async (b) => { // the backup without one of its PDFs
        const { unzipSync, zipSync } = await import('./vendor/fflate/fflate.js'), files = unzipSync(new Uint8Array(b));
        delete files[Object.keys(files).filter((k) => k.startsWith('bin/')).pop()];
        return [...zipSync(files)];
      }, whole);
      const kept = () => p.evaluate(async () => { const st = await import('./store.js'); return JSON.stringify([...await st.entries('files'), ...await st.entries('lessons')].map(([k, v]) => [k, v?.bytes ? v.bytes.length : v])); });
      const had = await kept();
      const restore = (bytes) => p.evaluate(async (b) => { try { return (await (await import('./share.js')).restoreBackup(new Uint8Array(b))).pieces; } catch (e) { return e.message; } }, [...bytes]);
      check('a damaged backup says so and changes nothing', /damaged/.test(await restore(less)) && (await kept()) === had);
      const partner = await p.evaluate(async () => {
        const { makeBackup, restoreBackup } = await import('./share.js'), k = 'pt-partner', was = localStorage.getItem(k);
        localStorage.setItem(k, '{"one":"alone"}'); const b = new Uint8Array(await (await makeBackup()).file.arrayBuffer());
        localStorage.setItem(k, '{"two":"partner"}'); await restoreBackup(b); const both = localStorage.getItem(k);
        localStorage.removeItem(k); await restoreBackup(b); const alone = localStorage.getItem(k);
        if (was) localStorage.setItem(k, was); else localStorage.removeItem(k); return both + alone;
      });
      check('with a partner or alone: in the backup, for every piece', partner === '{"two":"partner","one":"alone"}{"one":"alone"}', partner);
      check('half a backup isn’t taken for one', /isn’t a ScoreAtlas backup/.test(await restore(whole.slice(0, whole.length / 2))) && (await kept()) === had);
      check('a whole one puts everything back as it was', (await restore(whole)) === 2 && (await kept()) === had);
    },
    async windows() {
      const p = await open();
      await add(p, [file('both.pdf', pdf('both'))], () => document.querySelector('#fileName').textContent === 'both');
      await p.waitForTimeout(600);
      const q = await p.context().newPage();
      await q.goto(URL_);
      await q.waitForFunction(() => document.querySelector('#fileName').textContent === 'both', null, { timeout: 15000 }).catch(() => {});
      await q.waitForTimeout(500);
      await line(p, 500); await line(q, 800);
      check('the same piece in two windows: both windows’ markings are kept', (await strokes(p)) === 2, await strokes(p));
      const chosen = () => p.isVisible('#markEdit');
      await p.bringToFront(); await p.click('#markBtn'); await p.click('[data-tool="move"]'); await p.waitForTimeout(500);
      const at = await p.evaluate(() => { const m = Object.values(window.pageTurner.marks().pages).flat()[0].p, i = 3 * Math.floor(m.length / 6), r = document.querySelector('#sheet .page canvas').getBoundingClientRect(); return [r.x + m[i] * r.width, r.y + m[i + 1] * r.height]; });
      await p.mouse.click(...at); await p.waitForTimeout(300);
      const before = await chosen();
      await line(q, 950);
      await p.waitForTimeout(500);
      check('a marking picked in one window isn’t left behind when the other saves', before && !(await chosen()), `${before}, then ${await chosen()}`);
    },
    async low() {
      const p = await open(null, { width: 844, height: 390 });
      const onTop = (sel) => p.evaluate((s) => { const e = document.querySelector(s); e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!h && e.contains(h); }, sel);
      await p.click('#practiceBtn'); await p.waitForTimeout(350);
      check('a low window: the Practice menu lies over the player', await onTop('#historyBtn'));
      await p.keyboard.press('Escape');
      await add(p, [file('low.pdf', pdf('low', 24))], () => document.querySelector('#fileName').textContent === 'low');
      await p.waitForTimeout(500);
      await p.evaluate(() => document.querySelector('#editPagesBtn').click());
      await p.waitForSelector('#pagesPanel .pe-page', { timeout: 8000 }); await p.waitForTimeout(400);
      const card = await p.evaluate(() => { const e = document.querySelector('.pe-page'); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
      const top0 = await p.evaluate(() => document.querySelector('#pagesPanel').scrollTop);
      await p.mouse.move(...card); await p.mouse.down(); await p.mouse.move(card[0], 300, { steps: 4 }); await p.mouse.move(card[0], 380, { steps: 4 }); for (let i = 0; i < 16; i++) { await p.waitForTimeout(250); if (i && await p.evaluate((t) => document.querySelector('#pagesPanel').scrollTop > t + 50, top0)) break; } await p.mouse.up();
      const top1 = await p.evaluate(() => document.querySelector('#pagesPanel').scrollTop);
      check('a low window: a page dragged to the edge takes the pages along', top1 > top0 + 50, `${top0.toFixed(0)}, then ${top1.toFixed(0)}`);
      await p.mouse.move(400, 250); await p.mouse.wheel(0, 9000); await p.waitForTimeout(300); // (as a finger scrolls: not scrollIntoView, which also moves what a finger can’t)
      check('a low window: Save in Edit pages can be reached', await p.evaluate(() => { const b = [...document.querySelectorAll('.pe-actions .btn')].pop(), r = b.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!h && b.contains(h); }));
    },
  };
  await Promise.all(Object.entries(parts).map(([name, run]) => run().catch((e) => check(name, false, e.message.split('\n')[0]))));
  console.log(results.join('\n'));
  await browser.close(); server.close();
  process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
})();
