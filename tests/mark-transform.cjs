// Mark mode, Select: pick a marking (stamp, number, note, pen or highlighter stroke) to change its color and size, turn it
// (quarter turns, the round knob, two fingers twisting; landing on right angles), Straighten it, line it up with another
// marking while moving it, change a note's words, delete it; Undo; kept after a reload.
//   NODE_PATH="$(npm root -g)" node tests/mark-transform.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { serve } = require('./serve.cjs');

const ROOT = path.resolve(__dirname, '..');
const ORIGIN = `http://localhost:${process.env.PORT || 8765}`;

(async () => {
  const server = await serve(ROOT);
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'pt-mt-')), { viewport: { width: 820, height: 1180 } });
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.abort());
  await ctx.route('https://fonts.gstatic.com/**', (r) => r.abort());
  const page = ctx.pages()[0] || (await ctx.newPage());
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const results = [];
  const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  (' + extra + ')' : ''}`);
  const pt = (fn, arg) => page.evaluate(fn, arg);
  const allMarks = () => pt(() => Object.values(window.pageTurner.marks().pages).flat());
  const handles = () => pt(() => window.pageTurner.markHandles());
  const unitBox = () => page.$eval('#sheet .page canvas', (c) => { const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  const panelShown = () => page.evaluate(() => !document.querySelector('#markEdit').hidden); // (it fades out)
  const drag = async (from, to, hold = null) => {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 10 });
    const during = hold ? await hold() : null;
    await page.mouse.up();
    return during;
  };
  // where the turning knob goes for an angle (deg, clockwise from straight up) around the middle
  const knobAt = (h, deg) => {
    const R = Math.hypot(h.turn.x - h.center.x, h.turn.y - h.center.y), t = ((deg - 90) * Math.PI) / 180;
    return { x: h.center.x + R * Math.cos(t), y: h.center.y + R * Math.sin(t) };
  };
  const touches = (pairs, id) => pt(({ pairs, id }) => { // two fingers moving through [[ax, ay, bx, by], ...]
    const [ax, ay, bx, by] = pairs[0];
    const target = document.elementFromPoint((ax + bx) / 2, (ay + by) / 2) || document.querySelector('#sheet .page canvas');
    const ev = (type, pid, x, y) => target.dispatchEvent(new PointerEvent(type, { pointerId: pid, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, isPrimary: pid === id }));
    ev('pointerdown', id, ax, ay); ev('pointerdown', id + 1, bx, by);
    for (const [a1, a2, b1, b2] of pairs.slice(1)) { ev('pointermove', id, a1, a2); ev('pointermove', id + 1, b1, b2); }
    const [ex, ey, fx, fy] = pairs[pairs.length - 1];
    ev('pointerup', id, ex, ey); ev('pointerup', id + 1, fx, fy);
  }, { pairs, id });
  const twist = (cx, cy, R0, R1, deg0, deg1, id) => {
    const pairs = [];
    for (let k = 0; k <= 10; k++) {
      const R = R0 + ((R1 - R0) * k) / 10, t = ((deg0 + ((deg1 - deg0) * k) / 10) * Math.PI) / 180;
      pairs.push([cx - R * Math.cos(t), cy - R * Math.sin(t), cx + R * Math.cos(t), cy + R * Math.sin(t)]);
    }
    return touches(pairs, id);
  };

  await page.goto(`${ORIGIN}/`);
  await page.waitForFunction(() => document.querySelector('#pageNum').value === '1 / 4');
  await page.setInputFiles('#fileInput', [path.join(__dirname, 'fixtures/aba_dc.pdf'), path.join(__dirname, 'fixtures/aba_dc.mxl')]);
  await page.waitForFunction(() => /Sheet music: 16 measures/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 30000 });
  if (await page.isVisible('#card')) await page.click('#cardClose');
  await page.click('#markBtn');
  await page.waitForTimeout(500); // (the page steps clear of the toolbar)
  let u = await unitBox();

  // ---------- a stamp: picked, recolored, turned, resized ----------
  await page.click('[data-tool="stamp"]');
  await page.click('#stampRow [data-stamp="mf"]');
  await page.mouse.click(u.x + u.w * 0.4, u.y + u.h * 0.5);
  await page.click('[data-tool="move"]');
  check('the tool is called Select', (await page.getAttribute('[data-tool="move"]', 'title')) === 'Select');
  await page.mouse.click(u.x + u.w * 0.4, u.y + u.h * 0.5);
  check('a tap on a stamp with Select picks it: its panel shows', await panelShown());
  check('... at 0°', (await page.textContent('#meAngle')) === '0°');
  await page.click('#meColors [data-c="#c62828"]');
  let st = (await allMarks()).find((s) => s.t === 'stamp');
  check('a color in the panel recolors it', st.c === '#c62828');
  await page.click('#markUndo');
  st = (await allMarks()).find((s) => s.t === 'stamp');
  check('Undo takes the color back, and it stays picked', st.c !== '#c62828' && (await panelShown()));
  await page.click('#meRight');
  st = (await allMarks()).find((s) => s.t === 'stamp');
  check('Turn right: a quarter turn', st.r === 90 && (await page.textContent('#meAngle')) === '90°');
  await page.click('#meLeft');
  st = (await allMarks()).find((s) => s.t === 'stamp');
  check('Turn left: back to 0°', st.r === 0);
  let h = await handles();
  await drag(h.turn, knobAt(h, 40));
  st = (await allMarks()).find((s) => s.t === 'stamp');
  check('dragging the round knob turns it freely (40°)', Math.abs(st.r - 40) < 1.5, `${st.r}°`);
  h = await handles();
  const guidesWhileTurning = await drag(h.turn, knobAt(h, 85), () => handles());
  st = (await allMarks()).find((s) => s.t === 'stamp');
  check('near a right angle it lands on it (85° -> 90°)', st.r === 90, `${st.r}°`);
  check('... with alignment lines shown while it snaps', guidesWhileTurning && guidesWhileTurning.guides > 0);
  h = await handles();
  await drag(h.turn, knobAt(h, 118));
  st = (await allMarks()).find((s) => s.t === 'stamp');
  check('turned on to 118°', Math.abs(st.r - 118) < 1.5, `${st.r}°`);
  await page.click('#meStraight');
  st = (await allMarks()).find((s) => s.t === 'stamp');
  check('Straighten: onto the nearest right angle (90°)', st.r === 90 && (await page.isDisabled('#meStraight')));
  h = await handles();
  const z0 = st.z || 1;
  await drag(h.size, { x: h.center.x + (h.size.x - h.center.x) * 1.5, y: h.center.y + (h.size.y - h.center.y) * 1.5 });
  st = (await allMarks()).find((s) => s.t === 'stamp');
  check('dragging the square corner resizes it (1.5x)', Math.abs(st.z / z0 - 1.5) < 0.06, `${(st.z / z0).toFixed(2)}x`);
  check('... keeping its middle in place', Math.hypot((st.x - 0.4) * u.w, (st.y - 0.5) * u.h) < 2);
  await page.$eval('#meSize', (el) => { el.value = '2'; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
  st = (await allMarks()).find((s) => s.t === 'stamp');
  check('the size slider sets its size', Math.abs(st.z - 2) < 0.01);
  await page.click('#markUndo');
  st = (await allMarks()).find((s) => s.t === 'stamp');
  check('... as one Undo step', Math.abs(st.z / z0 - 1.5) < 0.06, `${st.z}`);

  // ---------- a pen stroke: picked, recolored, turned, pinched, twisted ----------
  await page.click('[data-tool="pen"]');
  check('another tool lets go of the picked marking', !(await panelShown()));
  await drag({ x: u.x + u.w * 0.2, y: u.y + u.h * 0.3 }, { x: u.x + u.w * 0.5, y: u.y + u.h * 0.3 });
  const span = (s) => { let x0 = 1, x1 = 0, y0 = 1, y1 = 0; for (let i = 0; i < s.p.length; i += 3) { x0 = Math.min(x0, s.p[i]); x1 = Math.max(x1, s.p[i]); y0 = Math.min(y0, s.p[i + 1]); y1 = Math.max(y1, s.p[i + 1]); } return { w: (x1 - x0) * u.w, h: (y1 - y0) * u.h, cx: ((x0 + x1) / 2) * u.w, cy: ((y0 + y1) / 2) * u.h }; };
  let pen = (await allMarks()).find((s) => s.t === 'pen');
  const sp0 = span(pen);
  check('a pen line is drawn', pen && sp0.w > 200 && sp0.h < 4, `${sp0.w.toFixed(0)} x ${sp0.h.toFixed(0)} px`);
  await page.click('[data-tool="move"]');
  await page.mouse.click(u.x + u.w * 0.35, u.y + u.h * 0.3);
  check('a tap on a pen line with Select picks it', await panelShown());
  await page.click('#meColors [data-c="#1f5fc4"]');
  pen = (await allMarks()).find((s) => s.t === 'pen');
  check('a pen line can be recolored', pen.c === '#1f5fc4');
  await page.click('#meRight');
  pen = (await allMarks()).find((s) => s.t === 'pen');
  let sp = span(pen);
  check('a quarter turn stands the line upright, around its middle', sp.h > 200 && sp.w < 4 && Math.hypot(sp.cx - sp0.cx, sp.cy - sp0.cy) < 2, `${sp.w.toFixed(0)} x ${sp.h.toFixed(0)} px`);
  await touches([0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => { const d = 60 + (60 * k) / 8; return [u.x + sp.cx, u.y + sp.cy - d / 2, u.x + sp.cx, u.y + sp.cy + d / 2]; }), 61);
  pen = (await allMarks()).find((s) => s.t === 'pen');
  sp = span(pen);
  check('two fingers on the picked line make it twice as long', Math.abs(sp.h / sp0.w - 2) < 0.08, `${(sp.h / sp0.w).toFixed(2)}x`);
  check('... and thicker in proportion', Math.abs(pen.w / 0.0022 - 2) < 0.1);
  const z1 = await pt(() => window.pageTurner.zoom.z);
  check('... without zooming the page', z1 < 1.01);
  await twist(u.x + sp.cx, u.y + sp.cy, 80, 80, 90, 135, 71);
  pen = (await allMarks()).find((s) => s.t === 'pen');
  check('two fingers twisting turn it (90° -> 135°)', Math.abs(pen.r - 135) < 2, `${pen.r}°`);
  sp = span(pen);
  await twist(u.x + sp.cx, u.y + sp.cy, 80, 80, 135, 176, 81);
  pen = (await allMarks()).find((s) => s.t === 'pen');
  sp = span(pen);
  check('twisting near a right angle lands on it (176° -> 180°): level again', pen.r === 180 && sp.h < 4, `${pen.r}°, ${sp.h.toFixed(1)} px high`);

  // ---------- a highlighter stroke recolored with highlighter colors ----------
  await page.click('[data-tool="highlight"]');
  await drag({ x: u.x + u.w * 0.2, y: u.y + u.h * 0.12 }, { x: u.x + u.w * 0.45, y: u.y + u.h * 0.12 });
  await page.click('[data-tool="move"]');
  await page.mouse.click(u.x + u.w * 0.3, u.y + u.h * 0.12);
  check('a picked highlight offers highlighter colors', await page.isVisible('#meColors [data-c="#7ed957"]'));
  await page.click('#meColors [data-c="#7ed957"]');
  check('... and takes one', (await allMarks()).find((s) => s.t === 'hl').c === '#7ed957');

  // ---------- lining up while moving ----------
  await page.click('[data-tool="stamp"]');
  await page.click('#stampRow [data-stamp="p"]');
  await page.mouse.click(u.x + u.w * 0.25, u.y + u.h * 0.8);
  await page.click('#stampRow [data-stamp="f"]');
  await page.mouse.click(u.x + u.w * 0.7, u.y + u.h * 0.75);
  await page.click('[data-tool="move"]');
  const guides = await drag({ x: u.x + u.w * 0.7, y: u.y + u.h * 0.75 }, { x: u.x + u.w * 0.65, y: u.y + u.h * 0.8 - 4 }, () => handles());
  const pS = (await allMarks()).find((s) => s.t === 'stamp' && s.k === 'p'), fS = (await allMarks()).find((s) => s.t === 'stamp' && s.k === 'f');
  check('moved near another marking\'s line, it lines up with it exactly', Math.abs(fS.y - pS.y) < 1e-9, `${((fS.y - pS.y) * u.h).toFixed(2)} px`);
  check('... showing the line while moving', guides && guides.guides > 0);

  // ---------- a text note: picked, words changed from the panel, turned, deleted ----------
  await page.click('[data-tool="text"]');
  await page.mouse.click(u.x + u.w * 0.15, u.y + u.h * 0.62);
  await page.waitForSelector('#noteInput:not([hidden])');
  await page.fill('#noteText', 'lean in');
  await page.click('#noteOk');
  await page.click('[data-tool="move"]');
  let note = (await allMarks()).find((s) => s.t === 'note');
  await page.mouse.click(u.x + (note.x + 0.02) * u.w, u.y + (note.y + 0.008) * u.h);
  check('a picked note has Edit words', await page.isVisible('#meWords'));
  await page.click('#meWords');
  await page.waitForSelector('#noteInput:not([hidden])');
  check('Edit words opens its words', (await page.inputValue('#noteText')) === 'lean in');
  await page.fill('#noteText', 'lean in, then lift');
  await page.click('#noteOk');
  note = (await allMarks()).find((s) => s.t === 'note');
  check('... and changes them', note.s === 'lean in, then lift');
  await page.mouse.click(u.x + (note.x + 0.02) * u.w, u.y + (note.y + 0.008) * u.h);
  await page.click('#meLeft');
  note = (await allMarks()).find((s) => s.t === 'note');
  check('a note turns too (270°)', note.r === -90 && (await page.textContent('#meAngle')) === '270°', `${note.r}`);
  await page.click('#meDelete');
  check('Delete removes the picked marking and its panel', !(await allMarks()).some((s) => s.t === 'note') && !(await panelShown()));
  await page.click('#markUndo');
  check('Undo brings it back', (await allMarks()).some((s) => s.t === 'note' && s.r === -90));

  // ---------- letting go ----------
  await page.mouse.click(u.x + u.w * 0.4, u.y + u.h * 0.5);
  check('a tap on a marking picks it again', await panelShown());
  await page.mouse.click(u.x + u.w * 0.9, u.y + u.h * 0.95);
  check('a tap on an empty spot lets go', !(await panelShown()));
  check('none of it turned the page', (await page.textContent('#pageNum')) === '1 / 2');
  await page.click('#markDone');
  check('Done hides the panel', !(await panelShown()));

  // kept after a reload
  await page.waitForTimeout(700);
  await page.reload();
  await page.waitForFunction(() => window.pageTurner && Object.values(window.pageTurner.marks().pages).flat().length >= 6, null, { timeout: 20000 });
  const after = await allMarks();
  check('angles, sizes and colors are kept after a reload', after.some((s) => s.t === 'stamp' && s.r === 90 && Math.abs(s.z / z0 - 1.5) < 0.06) && after.some((s) => s.t === 'pen' && s.c === '#1f5fc4' && s.r === 180) && after.some((s) => s.t === 'hl' && s.c === '#7ed957'));
  check('no page errors', errors.length === 0, errors.join('; ').slice(0, 300));

  console.log(results.join('\n'));
  await ctx.close();
  server.close();
  process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
})();
