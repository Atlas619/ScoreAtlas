// The one follower's estimate (engine/onebelief.js) on a made-up piece: 3 pages of 12 bars, 4 bars a line, 8 coarse
// places a bar; page 3 is a written copy of page 1. The evidence is a row that fits the true place (0.2 of the
// background) and nothing else (1), or two places alike (copies).
//   node tests/onebelief-unit.js
import { OneBelief } from "../engine/onebelief.js";

const results = [];
const check = (name, ok, extra = "") => results.push(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  (" + extra + ")" : ""}`);

const PER = 8, FACTOR = 4;
function piece({ bars = 36, perPage = 12, taught = false } = {}) {
  const M = bars * PER, frames = M * FACTOR;
  const se = { coarse: { length: M, sound: new Uint8Array(M).fill(1) }, endFrame: new Int32Array(M), first: new Int32Array(M), factor: FACTOR };
  for (let c = 0; c < M; c++) se.endFrame[c] = c * FACTOR + FACTOR - 1;
  const lesson = { pageAt: new Int16Array(frames), played: new Int16Array(frames).fill(-1), startOf: new Int32Array(frames) };
  for (let f = 0; f < frames; f++) {
    const k = Math.floor(f / (PER * FACTOR));
    lesson.pageAt[f] = 1 + Math.floor(k / perPage);
    if (!taught) lesson.played[f] = k;
  }
  if (!taught) {
    lesson.order = Array.from({ length: bars }, (_, k) => k);
    lesson.layout = lesson.order.map((k) => { const line = Math.floor((k % perPage) / 4); return { page: 1 + Math.floor(k / perPage), x0: (k % 4) * 0.25, x1: (k % 4) * 0.25 + 0.25, y0: line * 0.3, y1: line * 0.3 + 0.2 }; });
  }
  return { se, lesson, M };
}
// a row fitting coarse places `at` (each ±1)
const rowAt = (M, ...at) => { const r = new Float64Array(M).fill(1); for (const a of at) for (let d = -1; d <= 1; d++) if (a + d >= 0 && a + d < M) r[a + d] = 0.2; return r; };
const barOf = (c) => Math.floor(c / PER);
// play: the true place moves `speed` coarse places per update (25 frames = 6.25 places at the written tempo)
function play(B, M, from, updates, speed, copyOffset = null) {
  let x = from, est = null;
  for (let i = 0; i < updates; i++) {
    x = Math.min(M - 1, x + speed);
    const at = Math.round(x);
    est = B.update({ frames: 25, row: copyOffset === null ? rowAt(M, at) : rowAt(M, at, at + copyOffset), background: 1 });
  }
  return { est, x: Math.round(x) };
}

{ // forward at the written tempo, then at twice it
  const { se, lesson, M } = piece();
  const B = new OneBelief(se, lesson);
  let r = play(B, M, 0, 20, 6.25);
  check("forward at the tempo: the estimate keeps up", Math.abs(barOf(r.est.coarse) - barOf(r.x)) <= 1 && r.est.tempo === 1, `bar ${barOf(r.est.coarse)} vs ${barOf(r.x)}, tempo ${r.est.tempo}`);
  const B2 = new OneBelief(se, lesson);
  r = play(B2, M, 0, 20, 12.5);
  check("twice as fast: it keeps up and learns the tempo", Math.abs(barOf(r.est.coarse) - barOf(r.x)) <= 1 && r.est.tempo === 2, `bar ${barOf(r.est.coarse)} vs ${barOf(r.x)}, tempo ${r.est.tempo}`);
}
{ // back four bars without a pause
  const { se, lesson, M } = piece();
  const B = new OneBelief(se, lesson);
  play(B, M, 0, 13, 6.25); // to about bar 10
  const r = play(B, M, 6 * PER - 6.25, 4, 6.25); // jumps to the start of bar 6, 2 s
  check("back four bars: found within 2 s", Math.abs(barOf(r.est.coarse) - barOf(r.x)) <= 1, `bar ${barOf(r.est.coarse)} vs ${barOf(r.x)}`);
}
{ // the start of the line after a pause
  const { se, lesson, M } = piece();
  const B = new OneBelief(se, lesson);
  play(B, M, 0, 12, 6.25); // bar ~9 (line 3: bars 8-11)
  B.pause();
  const r = play(B, M, 8 * PER - 6.25, 2, 6.25);
  check("the start of the line after a pause: found within 1 s", Math.abs(barOf(r.est.coarse) - barOf(r.x)) <= 1, `bar ${barOf(r.est.coarse)} vs ${barOf(r.x)}`);
}
{ // copies: the one right after where they were
  const { se, lesson, M } = piece();
  const B = new OneBelief(se, lesson);
  play(B, M, 0, 5, 6.25); // bars 0-3 (only page 1 fits: before bar 4 the copy... both fit)
  const r = play(B, M, 4 * PER, 6, 6.25, 24 * PER);
  check("written copies: the one right after where they were", barOf(r.est.coarse) < 12, `bar ${barOf(r.est.coarse)}`);
  B.flip(3);
  const r2 = play(B, M, 0, 6, 6.25, 24 * PER); // they start at the top of page 3, which sounds like the top of page 1
  check("the pianist turns to the copy's page: the estimate goes there within 3 s", barOf(r2.est.coarse) >= 24, `bar ${barOf(r2.est.coarse)}`);
}
{ // copies share their evidence: a copy read a little better elsewhere doesn't pull the estimate away
  const run = (share) => {
    const { se, lesson, M } = piece();
    const B = new OneBelief(se, lesson, { copyShare: share ? 1 : 0 });
    const groups = {}; for (let k = 0; k < 12; k++) { groups[k] = [k + 24]; groups[k + 24] = [k]; }
    B.setCopies(groups);
    B.flip(1); // they start on page 1 (the page showing)
    play(B, M, 0, 4, 6.25); // bars 0-3 on page 1 (the copy fits equally there)
    let x = 25, est;
    for (let i = 0; i < 10; i++) { // then the copy on page 3 fits clearly better than where they are
      x += 6.25; const at = Math.round(x), r = new Float64Array(M).fill(1);
      for (let d = -1; d <= 1; d++) { r[at + d] = 0.5; r[at + 24 * PER + d] = 0.2; }
      est = B.update({ frames: 25, row: r, background: 1 });
    }
    return barOf(est.coarse);
  };
  const without = run(false), withShare = run(true);
  check("copies read differently: without sharing the estimate jumps to the better-read copy", without >= 24, `bar ${without}`);
  check("... with copies sharing their evidence it stays where they are playing", withShare < 12, `bar ${withShare}`);
}
{ // copyHold: after a pause the copies don't share for a few seconds (a restart may go to either copy)
  const run = (hold) => {
    const { se, lesson, M } = piece();
    const B = new OneBelief(se, lesson, { copyHold: hold });
    const groups = {}; for (let k = 0; k < 12; k++) { groups[k] = [k + 24]; groups[k + 24] = [k]; }
    B.setCopies(groups);
    B.flip(1);
    play(B, M, 0, 4, 6.25); // bars 0-3 on page 1
    B.pause(); // then a restart: the copy on page 3 fits clearly better
    let x = 25, est;
    for (let i = 0; i < 6; i++) {
      x += 6.25; const at = Math.round(x), r = new Float64Array(M).fill(1);
      for (let d = -1; d <= 1; d++) { r[at + d] = 0.5; r[at + 24 * PER + d] = 0.2; }
      est = B.update({ frames: 25, row: r, background: 1 });
    }
    return barOf(est.coarse);
  };
  const always = run(0), held = run(6);
  check("copyHold 0: copies share right after a pause too (stays on page 1)", always < 12, `bar ${always}`);
  check("copyHold 6: right after a pause the better-read copy wins", held >= 24, `bar ${held}`);
}
{ // silence: nothing moves, nothing fades
  const { se, lesson, M } = piece();
  const B = new OneBelief(se, lesson);
  const r = play(B, M, 0, 10, 6.25);
  let e = r.est;
  for (let i = 0; i < 30; i++) e = B.update({ frames: 0, row: rowAt(M, 200), background: 1 });
  check("silence keeps the estimate", e.coarse === r.est.coarse && e.conf >= 0.9 * r.est.conf, `${e.coarse} vs ${r.est.coarse}, conf ${e.conf.toFixed(2)} vs ${r.est.conf.toFixed(2)}`);
}
{ // flat and zero rows
  const { se, lesson, M } = piece();
  const B = new OneBelief(se, lesson);
  const e1 = B.update({ frames: 25, row: new Float64Array(M), background: 0 });
  const e2 = B.update({ frames: 25, row: new Float64Array(M).fill(1e6), background: 1 });
  const ok = (e) => e && Number.isFinite(e.coarse) && Number.isFinite(e.conf) && e.conf > 0;
  check("flat and zero rows: no NaN, an estimate", ok(e1) && ok(e2) && [...B.b].every(Number.isFinite));
}
{ // a taught lesson (no bars): back by seconds
  const { se, lesson, M } = piece({ taught: true });
  const B = new OneBelief(se, lesson);
  play(B, M, 0, 20, 6.25); // to place 125 (16 s at 6.25 a update... 10 s)
  B.pause();
  const back = 125 - Math.round((5 * 50) / FACTOR); // 5 s back
  const r = play(B, M, back - 6.25, 4, 6.25);
  check("taught lesson: back 5 s after a pause found within 2 s", Math.abs(r.est.coarse - r.x) <= PER, `${r.est.coarse} vs ${r.x}`);
}
{ // the notes count too
  const { se, lesson, M } = piece();
  const B = new OneBelief(se, lesson);
  play(B, M, 0, 6, 6.25);
  const flat = new Float64Array(M).fill(1);
  const notesRow = new Float64Array(M).fill(1); for (let d = -2; d <= 2; d++) notesRow[30 * PER + d] = 0;
  B.pause();
  let e;
  for (let i = 0; i < 3; i++) e = B.update({ frames: 25, row: flat, background: 1, notes: { row: notesRow, lowest: 0 } });
  check("notes alone can place it (bar 30)", Math.abs(barOf(e.coarse) - 30) <= 1, `bar ${barOf(e.coarse)}`);
}
{ // "I'm here"
  const { se, lesson, M } = piece();
  const B = new OneBelief(se, lesson);
  play(B, M, 0, 6, 6.25);
  B.tellPlace(20 * PER);
  const e = B.update({ frames: 25, row: new Float64Array(M).fill(1), background: 1 });
  check("I'm here: the estimate is there", Math.abs(barOf(e.coarse) - 20) <= 1, `bar ${barOf(e.coarse)}`);
}
{ // the size of the Henle: 6000 places
  const { se, lesson, M } = piece({ bars: 750, perPage: 18 });
  const B = new OneBelief(se, lesson);
  const row = rowAt(M, 100);
  const t0 = process.hrtime.bigint();
  for (let i = 0; i < 200; i++) B.update({ frames: 25, row, background: 1 });
  const ms = Number(process.hrtime.bigint() - t0) / 1e6 / 200;
  check("6000 places: an update in under 2 ms", ms < 2, `${ms.toFixed(2)} ms`);
}

{ // notes arrive late (a transcriber needs sound after a note): with their lag the estimate doesn't trail by it
  const run = (lag) => {
    const { se, lesson, M } = piece();
    const B = new OneBelief(se, lesson);
    let x = 0, est = null;
    for (let i = 0; i < 24; i++) {
      x += 6.25;
      const then = Math.round(x - 30 / FACTOR), row = new Float64Array(M).fill(0.3); // the notes describe 30 frames ago
      for (let d = -1; d <= 1; d++) if (then + d >= 0) row[then + d] = 0;
      est = B.update({ frames: 25, row: null, notes: { row, lowest: 0, lag } });
    }
    return est.coarse - Math.round(x);
  };
  const off = run(0), on = run(30);
  check("late notes without their lag: the estimate trails", off <= -5, `${off} places`);
  check("... with it: on the place", Math.abs(on) <= 2, `${on} places`);
}

console.log(results.join("\n"));
process.exit(results.some((r) => r.startsWith("FAIL")) ? 1 : 0);
