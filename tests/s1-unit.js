// Following by notes, from the owner's first tester session (2026-12-17): a passage that returns with its bars in another
// order counts as a copy (notes.nearOrder), no note move while it's quiet (notes.quiet), and a strong note start far
// from the page shown at the start moves that page's hold (notes.reanchor).
// node tests/s1-unit.js
import fs from "node:fs";
import { readScore } from "../engine/score.js";
import { scoreSection } from "../engine/scorelesson.js";
import { Follower, FOLLOW_SETTINGS } from "../engine/follower.js";

let fails = 0;
const check = (name, ok, detail = "") => { if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`); };

// A (8 bars, page 1), B (8 bars, page 2), then A again on page 3 with its bars in another order: 1 2 4 3 6 5 7 8
const src = readScore(fs.readFileSync(new URL("./fixtures/aba_dc.mxl", import.meta.url)));
const plain = (m, i, page, shift = false) => ({ ...m, number: String(i + 1), page, system: 1 + Math.floor((i % 8) / 4), forward: false, backward: false, ending: null, dacapo: false, alFine: false, fine: false, finalBar: i === 23, doubleBar: false, words: [],
  // (the return read a little differently, as a reader might: every note a little later, so not an exact copy)
  notes: m.notes.map((n) => { const q = m.quarters || 4, st = shift ? Math.min(q - 0.25, n.start * 0.9 + 0.1) : n.start; return { ...n, start: st, length: Math.min(n.length, q - st), measure: i }; }) });
const order = [0, 1, 3, 2, 5, 4, 6, 7];
const measures = [];
for (let i = 0; i < 16; i++) measures.push(plain(src.measures[i], i, i < 8 ? 1 : 2));
order.forEach((k, j) => measures.push(plain(src.measures[k], 16 + j, 3, true)));
const score = { ...src, measures, pages: 3 };
const sec = scoreSection(score, { sampleRate: 22050, leadBeats: 1 });
const lesson = { version: 2, sections: [sec] };
const make = (notes = {}, page = 3) => new Follower(lesson, { page, settings: { ...FOLLOW_SETTINGS, notes: { ...FOLLOW_SETTINGS.notes, ...notes } } });

const off = make({ nearOrder: 0 }), on = make({ nearOrder: 3, nearPairs: 3 });
check("bars in another order: not a copy bar by bar", !off.nearCopy(18, 3) && !off.nearCopy(19, 2));
check("... but a copy as a passage", on.nearCopy(18, 3) && on.nearCopy(19, 2) && on.nearCopy(21, 4));
check("A and B are still not copies", ![1, 2, 3, 4, 5, 6].some((k) => on.nearCopy(8 + k, k)));
check("nor bars close to each other", !on.nearCopy(4, 6) && !on.nearCopy(18, 20));

const L = on.lesson, frameOf = (bar) => { const a = L.measure.indexOf(bar); let b = a; while (L.measure[b + 1] === bar) b++; return Math.round((a + b) / 2); };
// a note look that puts the whole belief at `there` while the follower is at `here`
const look = (fol, here, there, setup = () => {}) => {
  const se = fol.searcher, ct = se.coarseIndex(there);
  const cost = new Float64Array(se.endFrame.length).fill(1); cost[ct] = 0.1;
  fol.status = "following"; fol.position = here; fol.page = fol.pageAt[here]; fol.clock = 60 * 50; fol.anchor = null; fol.flip = null;
  fol.recent = new Array(125).fill({ sounding: true }); fol.silentRun = 0;
  fol.noteBelief = { best: () => ({ coarse: ct, mass: 1 }), estimateFrame: () => there, cost, massNear: () => 0, restarted: false, setPage: () => {} };
  fol.cfg = { ...fol.cfg, notes: { ...fol.cfg.notes, chromaFit: 0 } };
  setup(fol);
  let moved = null; const orig = fol.moveTo.bind(fol); fol.moveTo = (f, why) => { moved = f; orig(f, why); };
  fol.noteStep(fol.clock / 50);
  return moved;
};
check("passage copies: the notes don't jump to the other copy", look(make({ nearOrder: 3 }), frameOf(18), frameOf(3)) === null);
check("off: they do", look(make({ nearOrder: 0 }), frameOf(18), frameOf(3)) !== null);

// quiet: a minute of silence, or only a moment of sound after one
check("quiet off: a note move after a silence", look(make({ quiet: 0 }), frameOf(9), frameOf(3), (f) => { f.silentRun = 3000; }) !== null);
check("quiet 2: no note move in a silence", look(make({ quiet: 2 }), frameOf(9), frameOf(3), (f) => { f.silentRun = 3000; }) === null);
check("... but in a short rest, or with sound going on, it moves", look(make({ quiet: 2 }), frameOf(9), frameOf(3), (f) => { f.silentRun = 50; }) !== null && look(make({ quiet: 2 }), frameOf(9), frameOf(3)) !== null);

// reanchor: started on page 1, the notes find the pianist on page 3 with the whole belief
const start = (notes) => {
  const f = make(notes, 1), se = f.searcher, there = frameOf(18), ct = se.coarseIndex(there);
  const cost = new Float64Array(se.endFrame.length).fill(1); cost[ct] = 0.1;
  f.status = "searching"; f.clock = 3 * 50; f.recent = new Array(125).fill({ sounding: true }); f.silentRun = 0;
  f.noteBelief = { best: () => ({ coarse: ct, mass: 1 }), estimateFrame: () => there, cost, massNear: () => 0, restarted: false, setPage: () => {} };
  f.noteStep(f.clock / 50);
  return f;
};
const r0 = start({ reanchor: false }), r1 = start({ reanchor: true });
check("a strong note start two pages from the start page moves there", r0.pageAt[r0.position] === 3 && r1.pageAt[r1.position] === 3);
check("reanchor off: the start page still holds", r0.anchor && r0.anchor.page === 1);
check("reanchor on: the hold moves with it", r1.anchor && r1.anchor.page === 3 && !r1.anchor.seen);
check("every move says what made it", r1.lastMove && r1.lastMove.why === "notes-start");

// the shipped defaults (2026-12-18): passages in another order and the moving hold on, the quiet rule off
check("defaults: nearOrder 3, reanchor on, quiet off", FOLLOW_SETTINGS.notes.nearOrder === 3 && FOLLOW_SETTINGS.notes.reanchor === true && FOLLOW_SETTINGS.notes.quiet === 0);

console.log(fails ? `${fails} FAILED` : "all pass");
process.exit(fails ? 1 : 0);
