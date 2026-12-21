// Calmer following with random playing (owner, 2026-12-21: "the app is a bit trigger happy"): notes.strayFit (sound
// moves wait while the notes just heard fit nowhere in the piece), startFit (a start by notes needs a better fit) and
// pageFit (a note move to another page needs a better fit).
// node tests/calm-unit.js
import fs from "node:fs";
import { readScore } from "../engine/score.js";
import { scoreSection } from "../engine/scorelesson.js";
import { Follower, FOLLOW_SETTINGS } from "../engine/follower.js";

let fails = 0;
const check = (name, ok, detail = "") => { if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`); };
const S = FOLLOW_SETTINGS, N = S.notes;
check("shipped defaults: strayFit 0.55 (fresh 2.5 s), startFit 0.35, pageFit 0.45", N.strayFit === 0.55 && N.strayFresh === 2.5 && N.startFit === 0.35 && N.pageFit === 0.45);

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

// stray(): the last note look fit nowhere better than strayFit, at most strayFresh s ago
{
  const f = make();
  f.clock = 5000;
  f.noteEst = { frame: 0, mass: 1, cost: 0.7 }; f.noteEstClock = 5000 - 50;
  check("notes fitting nowhere (cost 0.7), 1 s ago: stray", f.stray());
  f.noteEstClock = 5000 - 150;
  check("... 3 s ago: no longer counts", !f.stray());
  f.noteEstClock = 5000; f.noteEst.cost = 0.3;
  check("notes fitting well (0.3): not stray", !f.stray());
  const off = make({}, { strayFit: 0 }); off.clock = 5000; off.noteEst = { frame: 0, mass: 1, cost: 0.9 }; off.noteEstClock = 5000;
  check("strayFit 0: never stray", !off.stray());
}

// the belief's start move waits while stray (searching, the belief says bar 31)
{
  const run = (cost, notes = {}) => {
    const f = make({ copyStay: 0, copyMemory: 0, beliefStartCopy: false, beliefNear: false }, notes), L = f.lesson, se = f.searcher, target = frameOf(L, 30);
    f.status = "searching"; f.page = 3; f.clock = 100 * 50; f.flip = null; f.position = frameOf(L, 28);
    const row = new Float32Array(se.endFrame.length).fill(0.01);
    f.searchRecent = () => ({ row, background: 1 });
    f.belief = { update: () => ({ conf: 1, frame: target }) };
    if (cost !== null) { f.noteEst = { frame: target, mass: 1, cost }; f.noteEstClock = f.clock; }
    let moved = null; f.moveTo = (j, why) => { moved = why; };
    f.beliefStep();
    return moved;
  };
  check("no notes: the belief starts following as before", run(null) === "belief-start", run(null));
  check("notes fitting nowhere: it waits", run(0.7) === null, run(0.7));
  check("notes fitting: it starts", run(0.2) === "belief-start", run(0.2));
  check("strayFit 0: it starts even then", run(0.7, { strayFit: 0 }) === "belief-start");
}

// note moves: startFit while searching, pageFit to another page while following
{
  const run = (status, bar, cost, notes = {}) => {
    const f = make({}, notes), L = f.lesson, F = frameOf(L, bar), se = f.searcher;
    f.status = status; f.page = 1; f.position = frameOf(L, 4); f.clock = 3000; f.lastTime = 60;
    const cs = new Float32Array(se.endFrame.length).fill(1); cs[se.coarseIndex(F)] = cost;
    f.noteBelief = { best: () => ({ coarse: se.coarseIndex(F), mass: 1 }), estimateFrame: () => F, cost: cs, massNear: () => 0 };
    let moved = null; f.moveTo = (j, why) => { moved = why; };
    f.noteStep(59.4);
    return moved;
  };
  check("searching, notes say bar 3 at 0.3: start", run("searching", 2, 0.3) === "notes-start");
  check("... at 0.4 (over startFit 0.35): wait", run("searching", 2, 0.4) === null);
  check("... at 0.4 with startFit 0: start", run("searching", 2, 0.4, { startFit: 0 }) === "notes-start");
  check("following on page 1, notes say bar 19 (page 2, other music) at 0.3: move", run("following", 18, 0.3) === "notes", run("following", 18, 0.3));
  check("... at 0.48 (over pageFit 0.45): stay", run("following", 18, 0.48) === null);
  check("... at 0.48 with pageFit 0: move", run("following", 18, 0.48, { pageFit: 0 }) === "notes");
  check("... the same page (bar 10) at 0.48: move (pageFit is for other pages only)", run("following", 9, 0.48) === "notes", run("following", 9, 0.48));
}

console.log(fails ? `${fails} failed` : "all passed");
process.exit(fails ? 1 : 0);
