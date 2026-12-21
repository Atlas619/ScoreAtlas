// Three fixes from the owner's tester session 8 (2026-12-20, 56 min on the Henle Schumann; shipped 2026-12-21):
// copyExtend (a passage's return read a little differently further out still counts as a copy), beliefStartCont (the
// belief's start move keeps to the copy next to where the pianist was just tracked well) and flipFresh (notes heard
// before a hand turn don't move the follower off the page turned to).
// node tests/session8-unit.js
import fs from "node:fs";
import { readScore } from "../engine/score.js";
import { scoreSection } from "../engine/scorelesson.js";
import { Follower, FOLLOW_SETTINGS } from "../engine/follower.js";

let fails = 0;
const check = (name, ok, detail = "") => { if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`); };
const S = FOLLOW_SETTINGS, N = S.notes;
check("shipped defaults: copyExtend 8/4/0.22, flipFresh 2, beliefStartCont", N.copyExtend === 8 && N.copyExtendRun === 4 &&
  N.copyExtendLow === 0.22 && N.flipFresh === 2 && S.beliefStartCont === true);

// 36 bars, 12 a page: page 1 its own music (codes 0-11), page 2 other music, page 3 returns page 1; the return's first
// four bars (24-27) were read differently (two of their four notes changed: a third of the notes in common).
const src = readScore(fs.readFileSync(new URL("./fixtures/aba_dc.mxl", import.meta.url)));
const pitches = (code) => [40 + code, 55 + ((code * 5) % 12), 67 + ((code * 3) % 11), 80 + (code % 7)];
const notesOf = (ps, i) => ps.map((midi, q) => ({ midi, start: q, length: 1, measure: i, part: 0, staff: midi < 60 ? 2 : 1 }));
const measures = [];
for (let i = 0; i < 36; i++) {
  let ps = pitches(i < 12 ? i : i < 24 ? 20 + i - 12 : i - 24);
  if (i >= 24 && i < 28) ps = [ps[0], ps[1], 30 + i, 90 - (i % 5)];
  measures.push({ ...src.measures[0], number: String(i + 1), page: 1 + Math.floor(i / 12), system: 1 + Math.floor((i % 12) / 4),
    forward: false, backward: false, ending: null, dacapo: false, alFine: false, fine: false, finalBar: i === 35, doubleBar: false,
    words: [], quarters: 4, notes: notesOf(ps, i) });
}
const score = { ...src, measures, pages: 3 };
const lesson = { version: 2, sections: [scoreSection(score, { sampleRate: 22050, leadBeats: 1 })] };
const make = (over = {}, notes = {}) => new Follower(lesson, { page: 1, settings: { ...S, ...over, notes: { ...N, ...notes } } });
const frameOf = (L, bar) => { const a = L.measure.indexOf(bar); let b = a; while (L.measure[b + 1] === bar) b++; return Math.round((a + b) / 2); };

// copyExtend
{
  const off = make({}, { copyExtend: 0 }), on = make();
  check("without copyExtend: bar 3 and its return (bar 27, read differently) aren't copies", !off.nearCopy(2, 26));
  check("with it: they are (bars 6-12 return exactly next to them)", on.nearCopy(2, 26));
  check("... bar 1 and bar 25 too", on.nearCopy(0, 24));
  check("... but not bar 3 and other music (bar 15)", !on.nearCopy(2, 14));
  check("... nor bar 3 and the return's bar 26 (another distance)", !on.nearCopy(2, 25));
  check("... asked again: the same answer (remembered)", on.nearCopy(2, 26) && on.nearCopy(26, 2));
}

// beliefStartCont: searching, the belief puts the pianist in bar 31 (page 3); the follower tracked bar 5 well 1 s ago
{
  const run = (over) => {
    const f = make({ copyStay: 0, copyMemory: 0, ...over }), L = f.lesson, se = f.searcher, target = frameOf(L, 30);
    f.status = "searching"; f.page = 1; f.clock = 100 * 50; f.flip = null; f.position = frameOf(L, 4);
    f.lastGood = { frame: frameOf(L, 4), clock: f.clock - 50 };
    const row = new Float32Array(se.endFrame.length);
    for (let c = 0; c < row.length; c++) row[c] = f.pageAt[se.endFrame[c]] === 1 ? 5 : 0.01;
    f.searchRecent = () => ({ row, background: 1 });
    f.belief = { update: () => ({ conf: 1, frame: target }) };
    let moved = null; f.moveTo = (j, why) => { moved = [L.measure[j], why]; };
    f.beliefStep();
    return JSON.stringify(moved);
  };
  let r = run({ beliefStartCont: false });
  check("beliefStartCont off: the start move goes to bar 31 itself (page 3)", r === JSON.stringify([30, "belief-start"]), r);
  r = run({});
  check("on: it goes to bar 31's copy next to where the pianist was (bar 7, page 1)", r === JSON.stringify([6, "belief-start-cont"]), r);
}

// flipFresh: the pianist turned to page 1 at 50 s of audio; the notes say bar 31 (page 3)
{
  const run = (upTo, notes = {}) => {
    const f = make({}, notes), L = f.lesson, F = frameOf(L, 30);
    f.status = "following"; f.position = frameOf(L, 4); f.clock = 3000; f.lastTime = 50;
    f.pianistTurned(1);
    f.lastTime = upTo + 0.6;
    f.noteBelief = { best: () => ({ coarse: 0, mass: 1 }), estimateFrame: () => F, cost: [0], massNear: () => 1 };
    f.noteEst = undefined;
    f.noteStep(upTo);
    return f.noteEst !== undefined;
  };
  check("notes heard up to 0.2 s after the turn: not acted on", !run(50.2));
  check("... 1.9 s after: not acted on", !run(51.9));
  check("... 2.1 s after: acted on as usual", run(52.1));
  check("flipFresh 0: notes up to 0.2 s after the turn acted on", run(50.2, { flipFresh: 0 }));
}
console.log(fails ? `${fails} failed` : "all passed");
process.exit(fails ? 1 : 0);
