// Near copies for following by notes (1.2.6; 0.7 of the pitches since 1.2.6.1): a passage's return that the reading got a
// little differently (rhythm misread, notes missed) still counts as a copy of the bar the follower is in, so the notes
// don't jump between them.
// node tests/nearcopy-unit.js
import fs from "node:fs";
import { readScore, sameBars } from "../engine/score.js";
import { scoreSection } from "../engine/scorelesson.js";
import { Follower, FOLLOW_SETTINGS } from "../engine/follower.js";

let fails = 0;
const check = (name, ok, detail = "") => { if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`); };

// A (8 bars, page 1), B (8 bars, page 2), then A written out again (page 3) as a reader might get it: every note a
// little later in its bar (a misread rhythm), three of twelve notes missed in bar 19 and one in bar 22. No repeats: the
// bars are played in order.
const src = readScore(fs.readFileSync(new URL("./fixtures/aba_dc.mxl", import.meta.url)));
const plain = (m, i, page, notes) => ({ ...m, number: String(i + 1), page, system: 1 + Math.floor((i % 8) / 4), forward: false, backward: false, ending: null, dacapo: false, alFine: false, fine: false, finalBar: i === 23, doubleBar: false, words: [], notes: notes.map((n) => ({ ...n, measure: i })) });
const measures = [];
for (let i = 0; i < 16; i++) measures.push(plain(src.measures[i], i, i < 8 ? 1 : 2, src.measures[i].notes));
for (let k = 0; k < 8; k++) {
  const m = src.measures[k], q = m.quarters || 4;
  let notes = m.notes.map((n) => ({ ...n, start: Math.min(q - 0.25, n.start * 0.9 + 0.1), length: Math.min(n.length, q - Math.min(q - 0.25, n.start * 0.9 + 0.1)) }));
  if (k === 5) notes = notes.slice(1); // bar 22 (index 21): one note missed
  if (k === 2) notes = notes.slice(3); // bar 19 (index 18): three of its twelve notes missed (0.75 in common)
  measures.push(plain(m, 16 + k, 3, notes));
}
const score = { ...src, measures, pages: 3 };
const same = sameBars(score);
check("the reading's return isn't an exact copy (sameBars)", [...Array(8).keys()].every((k) => same[16 + k] !== same[k]));

const sec = scoreSection(score, { sampleRate: 22050, leadBeats: 1 });
const lesson = { version: 2, sections: [sec] };
const on = new Follower(lesson, { page: 3, settings: FOLLOW_SETTINGS });
const off = new Follower(lesson, { page: 3, settings: { ...FOLLOW_SETTINGS, notes: { ...FOLLOW_SETTINGS.notes, nearCopy: 0 } } });
const at08 = new Follower(lesson, { page: 3, settings: { ...FOLLOW_SETTINGS, notes: { ...FOLLOW_SETTINGS.notes, nearCopy: 0.8, nearOrder: 0, copyBridge: 0, copyExtend: 0 } } });
check("shipped default: near copies at 0.7 (1.2.6.1)", FOLLOW_SETTINGS.notes.nearCopy === 0.7, `${FOLLOW_SETTINGS.notes.nearCopy}`);
check("the return's bars are near copies of A's", [1, 2, 3, 4, 6, 7].every((k) => on.nearCopy(16 + k, k)), [1, 2, 3, 4, 6, 7].filter((k) => !on.nearCopy(16 + k, k)).join(","));
check("also the bar with a note missed", on.nearCopy(21, 5));
check("and the bar with three of twelve notes missed", on.nearCopy(18, 2));
check("which 1.2.6's 0.8 didn't count", !at08.nearCopy(18, 2));
check("either way round", on.nearCopy(3, 19));
check("not A and B", ![1, 2, 3, 4, 5, 6, 7].some((k) => on.nearCopy(8 + k, k)));
check("not bars next to each other", !on.nearCopy(4, 5) && !on.nearCopy(4, 6));
check("off: nothing is a near copy", !off.nearCopy(19, 3));

// A note look that puts the whole belief on bar 4 (page 1) while the follower is in its return, bar 20 (page 3): with
// near copies on the follower stays; off, the notes move it.
const L = on.lesson, frameOf = (bar) => { const a = L.measure.indexOf(bar); let b = a; while (L.measure[b + 1] === bar) b++; return Math.round((a + b) / 2); };
const look = (fol) => {
  const here = frameOf(19), there = frameOf(3), se = fol.searcher, ct = se.coarseIndex(there);
  const cost = new Float64Array(se.endFrame.length).fill(1); cost[ct] = 0.1;
  fol.status = "following"; fol.position = here; fol.page = 3; fol.clock = 60 * 50; fol.anchor = null; fol.flip = null;
  fol.noteBelief = { best: () => ({ coarse: ct, mass: 1 }), estimateFrame: () => there, cost, massNear: () => 0, restarted: false };
  fol.cfg = { ...fol.cfg, notes: { ...fol.cfg.notes, chromaFit: 0 } };
  let moved = null; fol.moveTo = (f) => { moved = f; };
  fol.noteStep(fol.clock / 50);
  return moved;
};
check("on: the notes don't jump to the near copy", look(on) === null);
check("off: they do (the rule is what stops it)", look(off) !== null);

console.log(fails ? `${fails} FAILED` : "all passed");
process.exit(fails ? 1 : 0);
