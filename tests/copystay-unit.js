// Staying on the copy of a passage on the page showing (2026-12-19, from the owner's lesson sessions):
// - copyStay: a move made from the sound (lookups, the belief, the periodic check) to another page goes to the copy of
//   that bar on the page showing, once the follower has tracked well on this page for copyStay seconds;
// - copyMemory: right after a wrong move took the follower off a page it was sure of, that page still counts for this
//   many seconds (the sound's and the notes' copy rules both use it);
// - notes.copyBridge: bars the reading got differently in the middle of a long returning passage still count as that
//   passage's copies;
// - notes.minSound: no note move while little of the last seconds sounded like music (talking, near silence).
// node tests/copystay-unit.js
import fs from "node:fs";
import { readScore } from "../engine/score.js";
import { scoreSection } from "../engine/scorelesson.js";
import { Follower, FOLLOW_SETTINGS } from "../engine/follower.js";

let fails = 0;
const check = (name, ok, detail = "") => { if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`); };

const S = FOLLOW_SETTINGS;
check("shipped defaults (2026-12-19): copyStay 5, copyMemory 30, notes.copyBridge 6, notes.minSound 0.2",
  S.copyStay === 5 && S.copyMemory === 30 && S.notes.copyBridge === 6 && S.notes.minSound === 0.2,
  JSON.stringify([S.copyStay, S.copyMemory, S.notes.copyBridge, S.notes.minSound]));
// the checks below set each switch themselves
const OFF = { copyStay: 0, copyMemory: 0 };

// 24 bars, 12 a page. Bar k of page 1 holds a chord pattern of its own (code k); page 2 returns page 1's bars in order,
// except bars 16-20 (0-based 15-19), which the "reading" got differently (codes 50-54).
const src = readScore(fs.readFileSync(new URL("./fixtures/aba_dc.mxl", import.meta.url)));
const notesOf = (code, i) => [40 + code, 55 + ((code * 5) % 12), 67 + ((code * 3) % 11), 80 + (code % 7)].map((midi, q) =>
  ({ midi, start: q, length: 1, measure: i, part: 0, staff: midi < 60 ? 2 : 1 }));
const codes = [];
for (let i = 0; i < 24; i++) codes.push(i < 12 ? i : i >= 15 && i <= 19 ? 50 + i - 15 : i - 12);
const measures = codes.map((c, i) => ({ ...src.measures[0], number: String(i + 1), page: i < 12 ? 1 : 2, system: 1 + Math.floor((i % 12) / 4),
  forward: false, backward: false, ending: null, dacapo: false, alFine: false, fine: false, finalBar: i === 23, doubleBar: false, words: [],
  quarters: 4, notes: notesOf(c, i) }));
const score = { ...src, measures, pages: 2 };
const sec = scoreSection(score, { sampleRate: 22050, leadBeats: 1 });
const lesson = { version: 2, sections: [sec] };
const make = (top = {}, notes = {}) => new Follower(lesson, { page: 2, settings: { ...S, ...OFF, ...top, notes: { ...S.notes, nearOrder: 3, copyBridge: 0, minSound: 0, ...notes } } });
const frameOf = (L, bar) => { const a = L.measure.indexOf(bar); let b = a; while (L.measure[b + 1] === bar) b++; return Math.round((a + b) / 2); };

// copyBridge: bar 18 (0-based 17) was read differently from bar 6 (5), but the bars around both return 12 bars apart
{
  const off = make(), on = make({}, { copyBridge: 6 }), L = off.lesson;
  const a = frameOf(L, 5), b = frameOf(L, 17), c = frameOf(L, 9);
  check("bars 6 and 18 are not copies by their own notes (bridge off)", !off.copyOf(a, b), "");
  check("copyBridge 6: bar 18 is bar 6's copy (inside a returning passage)", on.copyOf(a, b), "");
  check("... but not bar 6 and bar 22 (another distance)", !on.copyOf(a, frameOf(L, 21)), "");
  check("... nor bar 10 and bar 18", !on.copyOf(c, b), "");
  check("... a bar returning by its own notes is still a copy (bar 3 and bar 15)", on.copyOf(frameOf(L, 2), frameOf(L, 14)), "");
}

// copyStay: the follower is in bar 22 (0-based 21) on page 2, tracked well there for `good` seconds; a sound move asks
// for bar 3 (page 1), whose copy on page 2 is bar 15. Returns [bar moved to (0-based), why] or null.
const soundMove = (fol, { to = 2, good = 6, flip = 0, from = 21, status = "following", lastSure = null, clock = 90 * 50 }) => {
  const L = fol.lesson;
  fol.status = status; fol.position = frameOf(L, from); fol.page = 2; fol.clock = clock;
  fol.flip = flip ? { page: flip, clock: fol.clock } : null;
  fol.pageGoodPage = 2; fol.pageGood = good * 50; fol.lastSure = lastSure;
  let moved = null; fol.moveTo = (f, why) => { moved = [L.measure[f], why]; };
  fol.soundMove(frameOf(L, to), "lookup");
  return moved;
};
const st = (r) => JSON.stringify(r);
check("copyStay off: the move goes to bar 3 itself", st(soundMove(make(), {})) === st([2, "lookup"]), st(soundMove(make(), {})));
check("copyStay 5, tracked well 6 s: the copy on the page showing (bar 15)", st(soundMove(make({ copyStay: 5 }), {})) === st([14, "lookup-copy"]), st(soundMove(make({ copyStay: 5 }), {})));
check("... tracked well only 2 s: bar 3 itself", st(soundMove(make({ copyStay: 5 }), { good: 2 })) === st([2, "lookup"]));
check("... the pianist turned to page 1: bar 3 itself", st(soundMove(make({ copyStay: 5 }), { flip: 1 })) === st([2, "lookup"]));
check("... a target on the page showing is untouched (bar 23)", st(soundMove(make({ copyStay: 5 }), { to: 22 })) === st([22, "lookup"]));
check("... a bar with no copy on the page showing (bar 5): itself", st(soundMove(make({ copyStay: 5 }), { to: 4 })) === st([4, "lookup"]));
check("... following and the copy is where the follower already is: no move", soundMove(make({ copyStay: 5 }), { from: 14 }) === null);

// copyMemory: a wrong move just took the follower to page 2 (not tracked well there yet); it had been sure of page 1
// 10 s before. A sound move to bar 15 (page 2's copy of bar 3) goes back to bar 3 on page 1.
const back = (fol, ago, page = 3) => {
  const L = fol.lesson;
  // page 3 stands for the page a wrong move went to (this piece has two pages; a move to page 2 leaves it)
  fol.status = "following"; fol.position = frameOf(L, 21); fol.page = page; fol.clock = 200 * 50; fol.flip = null;
  fol.pageGoodPage = 2; fol.pageGood = 0; fol.lastSure = { page: 1, clock: fol.clock - ago * 50 };
  let moved = null; fol.moveTo = (f, why) => { moved = [L.measure[f], why]; };
  fol.soundMove(frameOf(L, 14), "belief");
  return moved;
};
check("copyMemory 30: sure of page 1 10 s ago, the move keeps page 1's copy (bar 3)", st(back(make({ copyStay: 5, copyMemory: 30 }), 10)) === st([2, "belief-copy"]), st(back(make({ copyStay: 5, copyMemory: 30 }), 10)));
check("... 40 s ago: too long, bar 15 itself", st(back(make({ copyStay: 5, copyMemory: 30 }), 40)) === st([14, "belief"]));
check("copyMemory off: bar 15 itself", st(back(make({ copyStay: 5 }), 10)) === st([14, "belief"]));
check("... a move that stays on the page showing confirms the place: bar 15 itself", st(back(make({ copyStay: 5, copyMemory: 30 }), 10, 2)) === st([14, "belief"]));
{
  const fol = make({ copyStay: 5, copyMemory: 30 });
  fol.page = 1; fol.pageGoodPage = 1; fol.pageGood = 4 * 50; fol.clock = 77 * 50;
  // track() records the page once it has been tracked well copyStay seconds; mimic its rule
  fol.pageGood = 5 * 50; if (fol.cfg.copyMemory > 0 && fol.pageGood >= fol.cfg.copyStay * 50) fol.lastSure = { page: fol.page, clock: fol.clock };
  check("copyHome: the page showing once tracked well", fol.copyHome(5, 2) === 1);
}

// minSound: a note look that would move the follower is ignored while the last 2.5 s hardly sounded like music
{
  const look = (fol, sounding) => {
    const L = fol.lesson, here = frameOf(L, 21), there = frameOf(L, 8), se = fol.searcher, ct = se.coarseIndex(there);
    const n = Math.round(2.5 * 50), bits = new Uint8Array(n);
    for (let i = 0; i < Math.round(sounding * n); i++) bits[i] = 1;
    fol.soundRing = { bits, at: 0, sum: bits.reduce((x, y) => x + y, 0), n };
    const cost = new Float64Array(se.endFrame.length).fill(1); cost[ct] = 0.1;
    fol.status = "searching"; fol.position = here; fol.page = 2; fol.clock = 90 * 50; fol.anchor = null; fol.flip = null; fol.steady = 0;
    fol.typicalCost = 1; fol.recentCost = 0.95; fol.pageGoodPage = 2; fol.pageGood = 0;
    fol.noteBelief = { best: () => ({ coarse: ct, mass: 1 }), estimateFrame: () => there, cost, massNear: () => 0, restarted: false };
    fol.cfg = { ...fol.cfg, notes: { ...fol.cfg.notes, chromaFit: 0 } };
    let moved = null; fol.moveTo = (f) => { moved = L.measure[f]; };
    fol.noteStep(fol.clock / 50);
    return moved;
  };
  check("minSound 0.2: 10% of the last 2.5 s sounded, no note move", look(make({}, { minSound: 0.2 }), 0.1) === null);
  check("... 60% sounded: the note move happens (bar 9)", look(make({}, { minSound: 0.2 }), 0.6) === 8);
  check("minSound off: the note move happens", look(make(), 0.1) === 8);
  // the ring itself: push() counts sounding frames that aren't speech
  const fol = make({}, { minSound: 0.2 });
  const fr = (s, sp) => ({ chroma: new Float32Array(12), onset: new Float32Array(12), sounding: s, speech: sp, time: 0 });
  for (let i = 0; i < 100; i++) { try { fol.push(fr(true, i < 60), i / 50); } catch {} }
  check("push(): the ring counts sounding frames, talking not", fol.soundRing && fol.soundRing.sum === 40, fol.soundRing && fol.soundRing.sum);
}

console.log(fails ? `${fails} FAILED` : "all passed");
process.exit(fails ? 1 : 0);
