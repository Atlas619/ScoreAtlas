// Note moves and the page showing (App Store 1.1): with Listen for notes, a note move to another page goes to the copy
// of that bar on the page showing (notes.pageCopy: once the follower has tracked well on this page for a while), and no
// note move goes to another page at all once the follower has tracked well on the page showing for longer
// (notes.pageHold). The sound's own lookups still leave the page when the pianist really moved.
// node tests/notepage-unit.js
import fs from "node:fs";
import { readScore } from "../engine/score.js";
import { scoreSection } from "../engine/scorelesson.js";
import { Follower, FOLLOW_SETTINGS } from "../engine/follower.js";

let fails = 0;
const check = (name, ok, detail = "") => { if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`); };

// Page 1: bars 1-8 (A); page 2: bars 9-16, the same notes again (a written-out copy of A)
const src = readScore(fs.readFileSync(new URL("./fixtures/aba_dc.mxl", import.meta.url)));
const plain = (m, i, page) => ({ ...m, number: String(i + 1), page, system: 1 + Math.floor((i % 8) / 4), forward: false, backward: false, ending: null, dacapo: false, alFine: false, fine: false, finalBar: i === 15, doubleBar: false, words: [], notes: m.notes.map((n) => ({ ...n, measure: i })) });
const measures = [];
for (let i = 0; i < 16; i++) measures.push(plain(src.measures[i % 8], i, i < 8 ? 1 : 2));
const score = { ...src, measures, pages: 2 };
const sec = scoreSection(score, { sampleRate: 22050, leadBeats: 1 });
const lesson = { version: 2, sections: [sec] };
const shipped = FOLLOW_SETTINGS.notes;
check("shipped default: notes.pageCopy 5, pageHold off (1.1)", shipped.pageCopy === 5 && !(shipped.pageHold > 0), `${shipped.pageCopy} ${shipped.pageHold}`);
const make = (notes = {}) => new Follower(lesson, { page: 2, settings: { ...FOLLOW_SETTINGS, notes: { ...shipped, ...notes } } });
check("bars 9-16 are written copies of bars 1-8", sec.sameAs && sec.sameAs[11] === 3, JSON.stringify(sec.sameAs));

const frameOf = (L, bar) => { const a = L.measure.indexOf(bar); let b = a; while (L.measure[b + 1] === bar) b++; return Math.round((a + b) / 2); };
// One note look whose belief sits wholly on `to` (a 0-based bar) while the follower is in bar `from` on page 2, having
// tracked well on page 2 for `good` seconds; returns the bar it moved to (0-based), or null
const look = (fol, { status = "following", from = 14, to = 3, good = 0, flip = 0 }) => {
  const L = fol.lesson, here = frameOf(L, from), there = frameOf(L, to), se = fol.searcher, ct = se.coarseIndex(there);
  const cost = new Float64Array(se.endFrame.length).fill(1); cost[ct] = 0.1;
  fol.status = status; fol.position = here; fol.page = 2; fol.clock = 90 * 50; fol.anchor = null; fol.flip = flip ? { page: flip, clock: fol.clock } : null; fol.steady = 0;
  fol.typicalCost = 1; fol.recentCost = 0.95;
  fol.pageGoodPage = 2; fol.pageGood = good * 50;
  fol.noteBelief = { best: () => ({ coarse: ct, mass: 1 }), estimateFrame: () => there, cost, massNear: () => 0, restarted: false };
  fol.cfg = { ...fol.cfg, notes: { ...fol.cfg.notes, chromaFit: 0 } };
  let moved = null; fol.moveTo = (f) => { moved = L.measure[f]; };
  fol.noteStep(fol.clock / 50);
  return moved;
};
// pageHold: bar 15 (page 2) -> bar 2 (page 1), not a copy of the place (bar 15 is a copy of bar 7, near copies reach
// a bar either side). The passage rule (nearOrder) is off here: it links bars a few apart inside a repeated passage, so
// it would leave this move to the tracker (checked below)
const H = { pageHold: 8, pageCopy: 0, nearOrder: 0 };
check("pageHold: settled on this page (10 s), no note move to another page", look(make(H), { from: 14, to: 1, good: 10 }) === null);
check("... not settled yet (3 s): the note move happens", look(make(H), { from: 14, to: 1, good: 3 }) === 1);
check("... on the same page (bar 15 -> 10) it happens", look(make(H), { from: 14, to: 9, good: 10 }) === 9);
check("pageHold off: it happens", look(make({ pageHold: 0, pageCopy: 0, nearOrder: 0 }), { from: 14, to: 1, good: 10 }) === 1);
check("passage rule on (shipped, 2026-12-18): the move inside the repeated passage is left to the tracker", look(make({ pageHold: 0, pageCopy: 0 }), { from: 14, to: 1, good: 10 }) === null);
// pageCopy, after a restart (searching): the notes say bar 4 (page 1); its copy on the page showing is bar 12
const C = { pageHold: 0, pageCopy: 5 };
check("pageCopy: settled, the copy on the page showing is taken (bar 12, not bar 4)", look(make(C), { status: "searching", to: 3, good: 6 }) === 11);
check("... not settled (2 s): bar 4 itself", look(make(C), { status: "searching", to: 3, good: 2 }) === 3);
check("... the pianist turned to page 1 (the target's page): bar 4 itself", look(make(C), { status: "searching", to: 3, good: 6, flip: 1 }) === 3);
check("pageCopy off: bar 4 itself", look(make({ pageHold: 0, pageCopy: 0 }), { status: "searching", to: 3, good: 6 }) === 3);

console.log(fails ? `${fails} FAILED` : "all passed");
process.exit(fails ? 1 : 0);
