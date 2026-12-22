// Started in the last bars of the page shown and played on over the page turn, into music that is a copy of music on
// the page they started from: the follower had gone back to that copy after a few right seconds (2026-12-22).
// node tests/pageend-unit.js
import fs from "node:fs";
import { readScore } from "../engine/score.js";
import { scoreSection } from "../engine/scorelesson.js";
import { Follower, FOLLOW_SETTINGS } from "../engine/follower.js";

let fails = 0;
const check = (name, ok, detail = "") => { if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`); };

// 24 bars, 12 a page; page 2 is page 1 again
const src = readScore(fs.readFileSync(new URL("./fixtures/aba_dc.mxl", import.meta.url)));
const pitches = (c) => [40 + c, 55 + ((c * 5) % 12), 67 + ((c * 3) % 11), 80 + (c % 7)];
const measures = [];
for (let i = 0; i < 24; i++) measures.push({ ...src.measures[0], number: String(i + 1), page: 1 + Math.floor(i / 12), system: 1 + Math.floor((i % 12) / 4),
  forward: false, backward: false, ending: null, dacapo: false, alFine: false, fine: false, finalBar: i === 23, doubleBar: false, words: [], quarters: 4,
  notes: pitches(i % 12).map((midi, q) => ({ midi, start: q, length: 1, measure: i, part: 0, staff: midi < 60 ? 2 : 1 })) });
const lesson = { version: 2, sections: [scoreSection({ ...src, measures, pages: 2 }, { sampleRate: 22050, leadBeats: 1 })] };

// started at bar `from` with page 1 shown, following at bar `at` now, played for the time from one to the other;
// both copies fit equally well: where does the check take the follower?
const run = (from, at, seconds = null) => {
  const f = new Follower(lesson, { page: 1, settings: FOLLOW_SETTINGS }), L = f.lesson, se = f.searcher, first = (b) => L.measure.indexOf(b);
  f.status = "following"; f.position = first(at) + 20; f.page = 2;
  f.clock = seconds === null ? f.position - first(from) : seconds * 50;
  f.recent = new Array(125).fill({ sounding: true });
  const twin = se.coarseIndex(first(at - 12) + 20), here = se.coarseIndex(f.position);
  const row = new Float64Array(se.endFrame.length).fill(1); row[twin] = row[here] = 0.05;
  f.searchRecent = () => ({ candidates: [{ frame: f.position, cost: 0.05 }], row, background: 1 });
  let moved = null; f.moveTo = (j, why) => { moved = why; };
  f.checkForJump();
  return { moved, anchor: f.anchor };
};
const a = run(10, 14);
check("started two bars before the page's end and played on: stays on the next page", a.moved === null, a.moved);
check("... and that page holds from then on", a.anchor && a.anchor.page === 2 && a.anchor.seen === true, JSON.stringify(a.anchor));
const b = run(14, 16);
check("found in a copy on the next page they can't have reached from this one: back to their page", b.moved === "check-anchor", b.moved);
const c = run(0, 16, 3);
check("... also a few seconds after the start", c.moved === "check-anchor", c.moved);

for (const late of [0, 0.8, 1.5]) { // started at the top of page 1, a little slower than the follower thought
  const d = run(0, 12, late);
  check(`put in page 2's copy of the first bars ${late} s after the start: back to their page`, d.moved === "check-anchor", d.moved);
}

console.log(fails ? `${fails} FAILED` : "all pass");
process.exit(fails ? 1 : 0);
