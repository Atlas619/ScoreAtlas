// Mark mode: pinch a placed stamp, finger number or text note to resize it; tap a text note to change its words.
//   NODE_PATH="$(npm root -g)" node tests/mark-edit.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { serve } = require('./serve.cjs');

const ROOT = path.resolve(__dirname, '..');
const ORIGIN = `http://localhost:${process.env.PORT || 8765}`;

(async () => {
  const server = await serve(ROOT);
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'pt-me-')), { viewport: { width: 820, height: 1180 } });
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.abort());
  await ctx.route('https://fonts.gstatic.com/**', (r) => r.abort());
  const page = ctx.pages()[0] || (await ctx.newPage());
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const results = [];
  const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  (' + extra + ')' : ''}`);
  const pt = (fn, arg) => page.evaluate(fn, arg);
  const allMarks = () => pt(() => Object.values(window.pageTurner.marks().pages).flat());
  const unitBox = () => page.$eval('#sheet .page canvas', (c) => { const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  // two fingers, starting d0 px apart around (cx, cy), ending d1 px apart (pointer ids from `id`)
  const pinch = (cx, cy, d0, d1, id) => pt(({ cx, cy, d0, d1, id }) => {
    const target = document.elementFromPoint(cx, cy) || document.querySelector('#sheet .page canvas');
    const ev = (type, pid, x, y) => target.dispatchEvent(new PointerEvent(type, { pointerId: pid, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, isPrimary: pid === id }));
    ev('pointerdown', id, cx - d0 / 2, cy); ev('pointerdown', id + 1, cx + d0 / 2, cy);
    for (let k = 1; k <= 8; k++) { const d = d0 + ((d1 - d0) * k) / 8; ev('pointermove', id, cx - d / 2, cy); ev('pointermove', id + 1, cx + d / 2, cy); }
    ev('pointerup', id, cx - d1 / 2, cy); ev('pointerup', id + 1, cx + d1 / 2, cy);
  }, { cx, cy, d0, d1, id });

  await page.goto(`${ORIGIN}/`);
  await page.waitForFunction(() => document.querySelector('#pageNum').value === '1 / 4');
  await page.setInputFiles('#fileInput', [path.join(__dirname, 'fixtures/aba_dc.pdf'), path.join(__dirname, 'fixtures/aba_dc.mxl')]);
  await page.waitForFunction(() => /Sheet music: 16 measures/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 30000 });
  if (await page.isVisible('#card')) await page.click('#cardClose');
  await page.click('#markBtn');

  // ---------- a stamp, pinched bigger ----------
  await page.click('[data-tool="stamp"]');
  await page.click('#stampRow [data-stamp="mf"]');
  await page.waitForTimeout(500); // (the page steps clear of the toolbar)
  let u = await unitBox();
  await page.mouse.click(u.x + u.w * 0.4, u.y + u.h * 0.5);
  const stamp = (await allMarks()).find((s) => s.t === 'stamp');
  check('a tap places a stamp', !!stamp);
  await pinch(u.x + u.w * 0.4, u.y + u.h * 0.5, 40, 100, 21);
  let st = (await allMarks()).find((s) => s.t === 'stamp');
  const z1 = await pt(() => window.pageTurner.zoom.z);
  check('two fingers around a stamp make it bigger (40 to 100 px apart: 2.5x)', st && Math.abs(st.z / (stamp.z || 1) - 2.5) < 0.05, st && `${(st.z / (stamp.z || 1)).toFixed(2)}x`);
  check('... and don\'t zoom the page or move the stamp', z1 < 1.01 && Math.abs(st.x - stamp.x) < 1e-6 && Math.abs(st.y - stamp.y) < 1e-6, `zoom ${z1.toFixed(2)}`);
  await pinch(u.x + u.w * 0.4, u.y + u.h * 0.5, 100, 50, 23);
  st = (await allMarks()).find((s) => s.t === 'stamp');
  check('pinching in makes it smaller again', Math.abs(st.z / (stamp.z || 1) - 1.25) < 0.05, `${(st.z / (stamp.z || 1)).toFixed(2)}x`);
  await page.click('#markUndo');
  st = (await allMarks()).find((s) => s.t === 'stamp');
  check('Undo takes back one resize at a time', Math.abs(st.z / (stamp.z || 1) - 2.5) < 0.05, `${(st.z / (stamp.z || 1)).toFixed(2)}x`);

  // ---------- a finger number, pinched with one finger on it ----------
  await page.click('[data-tool="finger"]');
  await page.mouse.click(u.x + u.w * 0.7, u.y + u.h * 0.2);
  const digit = (await allMarks()).find((s) => s.t === 'text');
  await pt(({ x, y }) => {
    const t = document.querySelector('#sheet .page canvas');
    const ev = (type, pid, cx, cy) => t.dispatchEvent(new PointerEvent(type, { pointerId: pid, pointerType: 'touch', clientX: cx, clientY: cy, bubbles: true, isPrimary: pid === 31 }));
    ev('pointerdown', 31, x, y); ev('pointerdown', 32, x + 120, y + 40);
    for (let k = 1; k <= 6; k++) ev('pointermove', 32, x + 120 + 20 * k, y + 40);
    ev('pointerup', 31, x, y); ev('pointerup', 32, x + 240, y + 40);
  }, { x: u.x + u.w * 0.7, y: u.y + u.h * 0.2 });
  const dg = (await allMarks()).find((s) => s.t === 'text');
  check('a finger number with one finger on it grows too', dg && dg.z > (digit.z || 1) * 1.6, dg && `${(dg.z / (digit.z || 1)).toFixed(2)}x`);

  // ---------- a text note: typed, changed, resized, deleted ----------
  await page.click('[data-tool="text"]');
  await page.mouse.click(u.x + u.w * 0.2, u.y + u.h * 0.75);
  await page.waitForSelector('#noteInput:not([hidden])');
  check('a new note opens an empty box with Add, no Delete', (await page.inputValue('#noteText')) === '' && (await page.textContent('#noteOk')) === 'Add' && !(await page.isVisible('#noteDelete')));
  await page.fill('#noteText', 'breathe here');
  await page.click('#noteOk');
  let note = (await allMarks()).find((s) => s.t === 'note');
  check('the note is placed', note && note.s === 'breathe here');
  u = await unitBox();
  await page.mouse.click(u.x + (note.x + 0.03) * u.w, u.y + (note.y + 0.01) * u.h); // on the note, with Text
  await page.waitForSelector('#noteInput:not([hidden])');
  check('tapping the note with Text opens its words, with Save and Delete', (await page.inputValue('#noteText')) === 'breathe here' && (await page.textContent('#noteOk')) === 'Save' && (await page.isVisible('#noteDelete')));
  await page.fill('#noteText', 'breathe, then soft');
  await page.click('#noteOk');
  let notes = (await allMarks()).filter((s) => s.t === 'note');
  check('Save changes the words (no second note)', notes.length === 1 && notes[0].s === 'breathe, then soft');
  await page.click('#markUndo');
  notes = (await allMarks()).filter((s) => s.t === 'note');
  check('Undo brings the old words back', notes.length === 1 && notes[0].s === 'breathe here');
  note = notes[0];
  // the box a note fills on the page (as marks.js measures it): its middle stays put when pinched
  const A = u.h / u.w; // the page's height for its width (a note's height is measured in widths)
  const mid = (n) => { const w = 0.011 * (n.z || 1) * n.s.length; return [n.x + w / 2, n.y + (0.012 * (n.z || 1)) / A]; };
  const m0 = mid(note);
  await pinch(u.x + m0[0] * u.w, u.y + m0[1] * u.h, 60, 120, 41);
  const big = (await allMarks()).find((s) => s.t === 'note');
  const m1 = mid(big);
  check('a pinch around the note makes it twice as big', Math.abs(big.z / (note.z || 1) - 2) < 0.05, `${(big.z / (note.z || 1)).toFixed(2)}x`);
  check('... keeping its middle in place', Math.hypot((m1[0] - m0[0]) * u.w, (m1[1] - m0[1]) * u.h) < 2);
  // Select: a tap on the note picks it, and Edit words opens them; Delete removes it, Undo brings it back
  await page.click('[data-tool="move"]');
  await page.mouse.click(u.x + m1[0] * u.w, u.y + m1[1] * u.h);
  await page.click('#meWords');
  await page.waitForSelector('#noteInput:not([hidden])');
  check('a tap on the note with Select, then Edit words, opens its words', (await page.inputValue('#noteText')) === 'breathe here');
  await page.click('#noteDelete');
  check('Delete removes the note', !(await allMarks()).some((s) => s.t === 'note') && (await page.evaluate(() => document.querySelector('#noteInput').hidden)));
  await page.click('#markUndo');
  check('Undo brings a deleted note back', (await allMarks()).some((s) => s.t === 'note' && s.s === 'breathe here'));
  // a pinch away from every marking still zooms the page
  await pinch(u.x + u.w * 0.85, u.y + u.h * 0.88, 40, 120, 51);
  const z2 = await pt(() => window.pageTurner.zoom.z);
  check('a pinch on an empty part of the page still zooms', z2 > 2, `${z2.toFixed(2)}x`);
  await page.click('#zoomReset');
  check('none of it turned the page', (await page.textContent('#pageNum')) === '1 / 2');
  await page.click('#markDone');

  // kept after a reload
  await page.waitForTimeout(700);
  await page.reload();
  await page.waitForFunction(() => window.pageTurner && Object.values(window.pageTurner.marks().pages).flat().length >= 3, null, { timeout: 20000 });
  const after = await allMarks();
  check('sizes and words are kept after a reload', after.some((s) => s.t === 'stamp' && s.z > (stamp.z || 1) * 2.4) && after.some((s) => s.t === 'note' && s.s === 'breathe here' && s.z > 1.9));
  check('no page errors', errors.length === 0, errors.join('; ').slice(0, 300));

  console.log(results.join('\n'));
  await ctx.close();
  server.close();
  process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
})();
