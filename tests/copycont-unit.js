// Staying on the copy next to where the pianist just was (copyCont, 2026-12-19, from the owner's tester sessions 5 and
// 6): while the pianist plays on without stopping, a move to a bar more than a page away from the place the follower
// last tracked well goes to the copy of that bar next to that place instead (the exposition's bar, not the
// recapitulation's), when that place was at most copyCont seconds ago, with no pause, page flip or "I'm here" since.
// node tests/copycont-unit.js
import fs from "node:fs";
import { readScore } from "../engine/score.js";
import { scoreSection } from "../engine/scorelesson.js";
import { Follower, FOLLOW_SETTINGS } from "../engine/follower.js";

let fails = 0;
const check = (name, ok, detail = "") => { if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`); };

const S = FOLLOW_SETTINGS;
check("shipped default: copyCont 8", S.copyCont === 8, String(S.copyCont));

// 36 bars, 12 a page: page 1 has bars of its own (codes 0-11), page 2 other music (20-31), page 3 returns page 1 note
// for note (the recapitulation).
const src = readScore(fs.readFileSync(new URL("./fixtures/aba_dc.mxl", import.meta.url)));
const notesOf = (code, i) => [40 + code, 55 + ((code * 5) % 12), 67 + ((code * 3) % 11), 80 + (code % 7)].map((midi, q) =>
  ({ midi, start: q, length: 1, measure: i, part: 0, staff: midi < 60 ? 2 : 1 }));
const codes = [];
for (let i = 0; i < 36; i++) codes.push(i < 12 ? i : i < 24 ? 20 + i - 12 : i - 24);
const measures = codes.map((c, i) => ({ ...src.measures[0], number: String(i + 1), page: 1 + Math.floor(i / 12), system: 1 + Math.floor((i % 12) / 4),
  forward: false, backward: false, ending: null, dacapo: false, alFine: false, fine: false, finalBar: i === 35, doubleBar: false, words: [],
  quarters: 4, notes: notesOf(c, i) }));
const score = { ...src, measures, pages: 3 };
const sec = scoreSection(score, { sampleRate: 22050, leadBeats: 1 });
const lesson = { version: 2, sections: [sec] };
// the page rules (copyStay, copyMemory) off, so only copyCont acts
const make = (cont = 8) => new Follower(lesson, { page: 1, settings: { ...S, copyStay: 0, copyMemory: 0, copyCont: cont } });
const frameOf = (L, bar) => { const a = L.measure.indexOf(bar); let b = a; while (L.measure[b + 1] === bar) b++; return Math.round((a + b) / 2); };

// The follower tracked well in bar 5 (0-based 4) `ago` seconds ago and is there now; a move asks for bar `to` (0-based).
const move = (fol, { to = 30, ago = 1, from = 4, kind = "sound" }) => {
  const L = fol.lesson;
  fol.status = "following"; fol.position = frameOf(L, from); fol.page = 1; fol.clock = 100 * 50; fol.flip = null;
  fol.lastGood = { frame: frameOf(L, from), clock: fol.clock - ago * 50 };
  if (kind === "notes") return L.measure[fol.notePageCopy(frameOf(L, to))];
  let moved = null; fol.moveTo = (f, why) => { moved = [L.measure[f], why]; };
  fol.soundMove(frameOf(L, to), "check");
  return moved;
};
const st = (r) => JSON.stringify(r);
let r;
r = move(make(0), {}); check("copyCont off: the move goes to bar 31 itself (page 3)", st(r) === st([30, "check"]), st(r));
r = move(make(), {}); check("copyCont 8, tracked well 1 s ago in bar 5: bar 31's copy next to it (bar 7, page 1)", st(r) === st([6, "check-cont"]), st(r));
r = move(make(), { ago: 7 }); check("... tracked well 7 s ago: still", st(r) === st([6, "check-cont"]), st(r));
r = move(make(), { ago: 10 }); check("... 10 s ago: bar 31 itself", st(r) === st([30, "check"]), st(r));
r = move(make(), { to: 14 }); check("... a target on the next page is left alone (bar 15, page 2)", st(r) === st([14, "check"]), st(r));
r = move(make(), { to: 28 }); check("... the copy is where the follower already is (bar 29 = bar 5): no move", r === null, st(r));
r = move(make(), { to: 31, kind: "notes" }); check("... the notes' moves too: bar 32 by notes goes to bar 8", r === 7, st(r));
{
  const f1 = make(); f1.lastGood = { frame: 10, clock: 0 }; f1.afterPause();
  check("a pause ends the stretch (no last good place after it)", f1.lastGood === null);
  const f2 = make(); f2.lastGood = { frame: 10, clock: 0 }; f2.clock = 1; f2.pianistTurned(3);
  check("so does a page flip", f2.lastGood === null);
  const f3 = make(); f3.lastGood = { frame: 10, clock: 0 }; f3.tellPlace(30);
  check("and \"I'm here\"", f3.lastGood === null);
}
console.log(fails ? `${fails} failed` : "all passed");
process.exit(fails ? 1 : 0);
