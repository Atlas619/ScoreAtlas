// Holding in a run-through (1.2.6.3): while the pianist plays on steadily and the sound tracks the place well, the notes
// don't move the follower to another page (a reading a little wrong where the pianist is lets a look-alike elsewhere fit
// the notes better). On the same page (catching up), outside a run-through, or when the sound isn't tracking well, the
// notes still move it.
// node tests/holdrun-unit.js
import fs from "node:fs";
import { readScore } from "../engine/score.js";
import { scoreSection } from "../engine/scorelesson.js";
import { Follower, FOLLOW_SETTINGS } from "../engine/follower.js";

let fails = 0;
const check = (name, ok, detail = "") => { if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`); };

// A (8 bars, page 1) then B (8 bars, page 2), played in order
const src = readScore(fs.readFileSync(new URL("./fixtures/aba_dc.mxl", import.meta.url)));
const plain = (m, i, page) => ({ ...m, number: String(i + 1), page, system: 1 + Math.floor((i % 8) / 4), forward: false, backward: false, ending: null, dacapo: false, alFine: false, fine: false, finalBar: i === 15, doubleBar: false, words: [], notes: m.notes.map((n) => ({ ...n, measure: i })) });
const measures = [];
for (let i = 0; i < 16; i++) measures.push(plain(src.measures[i], i, i < 8 ? 1 : 2));
const score = { ...src, measures, pages: 2 };
const sec = scoreSection(score, { sampleRate: 22050, leadBeats: 1 });
const lesson = { version: 2, sections: [sec] };
const make = (notes = {}) => new Follower(lesson, { page: 2, settings: { ...FOLLOW_SETTINGS, notes: { ...FOLLOW_SETTINGS.notes, ...notes } } });
check("shipped default: hold in a run-through (1.2.6.3)", FOLLOW_SETTINGS.notes.holdInRun === true, `${FOLLOW_SETTINGS.notes.holdInRun}`);

// A note look that puts the whole belief on bar 4 (page 1), or another bar, while the follower is in bar 12 (page 2)
const look = (fol, { run, tracking, to = 3 }) => {
  const L = fol.lesson, frameOf = (bar) => { const a = L.measure.indexOf(bar); let b = a; while (L.measure[b + 1] === bar) b++; return Math.round((a + b) / 2); };
  const here = frameOf(11), there = frameOf(to), se = fol.searcher, ct = se.coarseIndex(there);
  const cost = new Float64Array(se.endFrame.length).fill(1); cost[ct] = 0.1;
  fol.status = "following"; fol.position = here; fol.page = 2; fol.clock = 90 * 50; fol.anchor = null; fol.flip = null;
  fol.steady = run ? (fol.cfg.runThrough + 5) * 50 : 0;
  fol.typicalCost = 1; fol.recentCost = tracking ? 0.1 : 0.95;
  fol.noteBelief = { best: () => ({ coarse: ct, mass: 1 }), estimateFrame: () => there, cost, massNear: () => 0, restarted: false };
  fol.cfg = { ...fol.cfg, notes: { ...fol.cfg.notes, chromaFit: 0 } };
  let moved = null; fol.moveTo = (f) => { moved = f; };
  fol.noteStep(fol.clock / 50);
  return moved;
};
check("in a run-through, the sound tracking well: the notes don't move it to another page", look(make(), { run: true, tracking: true }) === null);
check("... but they do on the same page (bar 16, page 2: catching up)", look(make(), { run: true, tracking: true, to: 15 }) !== null);
check("in a run-through, the sound not tracking well: they do", look(make(), { run: true, tracking: false }) !== null);
check("not in a run-through: they do", look(make(), { run: false, tracking: true }) !== null);
check("hold off: they do in a run-through too (the rule is what stops it)", look(make({ holdInRun: false }), { run: true, tracking: true }) !== null);

console.log(fails ? `${fails} FAILED` : "all passed");
process.exit(fails ? 1 : 0);
