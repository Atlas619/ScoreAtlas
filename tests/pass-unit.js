// Which time through (engine/follower.js passStay): a jump to a bar that is played more than once goes to the time
// through the pianist is on, so the right ending or coda comes next. Prince of Peace, 2026-12-21: after a pause in the
// second time through the follower came back in the first, and the second ending's page never turned.
//   node tests/pass-unit.js
import { Follower, FOLLOW_SETTINGS } from "../engine/follower.js";
import { scoreSection, SCORE_SETTINGS } from "../engine/scorelesson.js";
import { playOrder } from "../engine/score.js";

let bad = 0;
const ok = (c, m) => { console.log(`${c ? "PASS" : "FAIL"} ${m}`); if (!c) bad++; };

// 12 bars, one note a quarter: 1-2, |: 3-6, 7 [1. :|, 8 [2., 9 D.S. (bar 3), To Coda after 5, coda 10-12
const tune = (i) => [0, 1, 2, 3].map((k) => ({ midi: 48 + ((i * 7 + k * 5) % 24), start: k, length: 1, measure: i, part: 0, staff: 1 }));
const M = Array.from({ length: 12 }, (_, i) => ({ quarters: 4, times: 2, number: String(i + 1), page: i < 6 ? 1 : 2, system: 1 + (i % 6 > 2), notes: tune(i) }));
M[2].forward = true;
M[2].segno = true;
M[4].tocoda = true;
M[6].ending = { numbers: [1], start: true, stop: true };
M[6].backward = true;
M[7].ending = { numbers: [2], start: true, stop: true };
M[8].dalsegno = true;
M[9].coda = true;
const score = { title: "", measures: M, parts: [{ name: "Piano", staves: 1, notes: 48 }], pages: 2 };
const order = playOrder(score).map((m) => m + 1);
ok(order.join() === "1,2,3,4,5,6,7,3,4,5,6,8,9,3,4,5,10,11,12", `the road map (${order})`);

const lesson = { version: 2, sections: [scoreSection(score, { ...SCORE_SETTINGS })] };
const make = (over = {}) => new Follower(lesson, { page: 1, settings: { ...FOLLOW_SETTINGS, ...over } });
const F = make(), L = F.lesson, first = (p) => L.played.indexOf(p), bar = (j) => order[L.played[j]];
const T = F.passes();
ok(T && new Set(T.bars.filter(Boolean).map((b) => b.run)).size === 5, "the played order cut into its 5 stretches");

const jump = (at, to, over) => { const f = make(over); f.passAt = at; f.moveTo(first(to) + 7, "lookup"); return L.played[f.position]; };
ok(jump(8, 3) === 8 && jump(undefined, 3) === 3, "in the second time through, a jump to bar 4 stays in it; with nothing known it stays as found");
ok(jump(8, 9) === 9 && jump(2, 9) === 4, "to bar 5: the second time through from the second, the first from the first");
ok(jump(12, 3) === 14, "from bar 9 (the D.S.), bar 4 is the one after the D.S.");
ok(jump(14, 4) === 15, "after the D.S., bar 5 leads on to the coda");
ok(jump(8, 0) === 0, "a bar played once is left alone");
ok(jump(10, 2, { passBack: 2 }) === 2 && jump(10, 2) === 7, "far back (starting over, practicing): as it was found");
ok(jump(8, 3, { passStay: 0 }) === 3, "switched off: as it was found");
{ const f = make(); f.passAt = 8; f.moveTo(first(3) + 7, "lookup"); ok(f.position - first(8) === 7 && bar(f.position) === 4, "the same place in the bar"); }
{ const f = make(); f.passAt = 8; f.moveTo(first(3), "here"); ok(L.played[f.position] === 3, "\"I'm here\" is taken at its word"); }

// counting the times through while following: the lesson's own frames, played from the start
const feed = (f, a, b, t0) => { let t = t0; for (let j = a; j < b; j++) f.push({ time: (t += 0.02), chroma: L.chroma.subarray(j * 12, j * 12 + 12), onset: L.onset ? L.onset.subarray(j * 12, j * 12 + 12) : new Float32Array(12), sounding: true, level: 1, speech: false }); return t; };
try {
  const f = make();
  feed(f, first(0), first(8), 0);
  ok(f.passAt !== undefined && T.bars[f.passAt].run === 1, `played on through the repeat sign: the second time through has begun at once (played bar ${f.passAt})`);
  const g = make();
  feed(g, first(0), first(5), 0);
  ok(T.bars[g.passAt].run === 0, "before the repeat sign: the first");
} catch (e) { ok(false, `following the lesson's own frames: ${e.message}`); }

const plain = { version: 2, sections: [scoreSection({ ...score, measures: M.map(({ forward, segno, tocoda, ending, backward, dalsegno, coda, ...m }) => m) }, { ...SCORE_SETTINGS })] };
ok(new Follower(plain, { page: 1 }).passes() === null, "a piece without repeats: nothing to count");
// the D.S. leads from page 3 back to page 1, turned a beat early: a check in that beat doesn't take the page before for a copy
{ const f = new Follower({ version: 2, sections: [scoreSection({ ...score, pages: 3, measures: M.map((m, i) => ({ ...m, page: 1 + (i > 3) + (i > 7) })) }, { ...SCORE_SETTINGS })] }, { page: 3, settings: FOLLOW_SETTINGS });
  const check = (p, back = 0) => {
    f.status = "following"; f.position = f.lesson.played.indexOf(p + 1) - 45 - back; f.clock = 1000; f.recent = new Array(125).fill({ sounding: true });
    const se = f.searcher, row = new Float64Array(se.endFrame.length).fill(1); row[se.coarseIndex(f.lesson.played.indexOf(1))] = row[se.coarseIndex(f.position)] = 0.05;
    f.searchRecent = () => ({ candidates: [{ frame: f.position, cost: 0.05 }], row, background: 1 });
    let moved = null; f.moveTo = (j, why) => { moved = why; }; f.checkForJump(); return moved;
  };
  f.clock = 1000; f.page = 3; f.position = f.lesson.played.indexOf(13) - 50; f.anchor = { page: 3, until: 3000, seen: true }; f.show(1, "turn");
  ok(f.anchor.page === 1 && check(12) === null, "the page turned early for the D.S.: still on the page before");
  ok(check(12, 60) === "check-anchor", "... but somewhere else on that page is a copy as before"); }

console.log(bad ? `${bad} failed` : "all pass");
process.exit(bad ? 1 : 0);
