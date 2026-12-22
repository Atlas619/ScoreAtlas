// Badly read bars learned from the pianist's playing (engine/learnbars.js): node tests/learnbars-unit.js
import { BAR_SETTINGS, addBarEvidence, barFixes, applyBars, sameBarNotes } from "../engine/learnbars.js";
let bad = 0;
const ok = (c, m) => { console.log(`${c ? "PASS" : "FAIL"} ${m}`); if (!c) bad++; };

// 12 bars of 4 quarters: right hand quarters, left hand halves, all different from bar to bar
const P = (i, k) => 60 + ((i * 5 + k * 4) % 17), L = (i, k) => 36 + ((i * 7 + k * 5) % 13);
const T = { measures: Array.from({ length: 12 }, (_, i) => ({ quarters: 4, page: 1 + (i > 5), system: 1 + (Math.floor(i / 3) % 2), notes: [...[0, 1, 2, 3].map((k) => ({ midi: P(i, k), start: k, length: 1, measure: i, part: 0, staff: 1 })), ...[0, 2].map((k) => ({ midi: L(i, k), start: k, length: 2, measure: i, part: 0, staff: 2 }))] })) };
// as read: bars 5 and 6 (4, 5) nonsense, bar 9 (8) empty
const R = { ...T, measures: T.measures.map((m, i) => (i === 4 || i === 5 ? { ...m, notes: [{ midi: 90, start: 0, length: 1, measure: i, part: 0, staff: 1 }, { midi: 93, start: 2, length: 1, measure: i, part: 0, staff: 1 }] } : i === 8 ? { ...m, notes: [] } : m)) };
// a time through bars a..b, starting at t0; the follower is sure only of the bars it can match
const play = (a, b, t0, { spb = 0.5, lost = (i) => i === 4 || i === 5 || i === 8, notes = (i) => T.measures[i].notes, stop = 0 } = {}) => {
  const N = [], spans = [];
  let t = t0;
  for (let i = a; i <= b; i++) {
    if (stop && i === 5) t += stop;
    for (const n of notes(i)) N.push({ t: t + n.start * spb + 0.01, midi: n.midi });
    if (!lost(i)) spans.push({ measure: i, a: t, b: t + 4 * spb });
    t += 4 * spb;
  }
  return { notes: N, spans };
};
const learn = (list, base = R) => list.reduce((ev, p) => addBarEvidence(ev, base, p.spans, p.notes), {});
const set = (m) => [...new Set(m.notes.map((n) => n.midi))].sort((x, y) => x - y).join();

const three = learn([0, 1, 2].map((k) => play(1, 10, 100 * k)));
ok(barFixes(R, learn([0, 1].map((k) => play(1, 10, 100 * k)))).length === 0, "twice through isn't enough");
const fixes = barFixes(R, three);
ok(fixes.map((f) => f.measure).join() === "4,5,8", `three times: bars 5, 6 and 9 learned (${fixes.map((f) => f.measure + 1)})`);
const fixed = applyBars(R, fixes);
ok([4, 5, 8].every((i) => set(fixed.measures[i]) === set(T.measures[i])), "with the notes that are played there");
ok([4, 5, 8].every((i) => fixed.measures[i].notes.every((n) => T.measures[i].notes.some((x) => x.midi === n.midi && Math.abs(x.start - n.start) <= 0.26))), "at their places in the bar");
ok(fixed.measures[3] === R.measures[3] && R.measures[4].notes.length === 2, "other bars and the reading itself left alone");
ok(applyBars(R, []) === R && applyBars(R, null) === R, "nothing learned: the same score");
const rests = new Uint8Array(12); rests[8] = 1;
ok(!barFixes(R, three, rests).some((f) => f.measure === 8), "a bar printed as a rest is never learned");
ok(barFixes(T, learn([0, 1, 2, 3].map((k) => play(1, 10, 100 * k)), T)).length === 0, "bars read right stay as they are, also when the follower lost its place there");
ok(!barFixes(R, learn([0, 1, 2, 3].map((k) => play(1, 10, 100 * k, { stop: 9 })))).some((f) => f.measure === 4 || f.measure === 5), "a stop between the anchors: not learned from");
{ // something else played there every time
  let s = 7; const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const junk = () => (i) => (i === 4 || i === 5 ? Array.from({ length: 9 }, (_, k) => ({ midi: 40 + Math.floor(rnd() * 45), start: (k * 4) / 9 })) : T.measures[i].notes);
  ok(!barFixes(R, learn([0, 1, 2, 3, 4].map((k) => play(1, 10, 100 * k, { notes: junk() })))).some((f) => f.measure === 4 || f.measure === 5), "different notes every time: not learned");
}
{ // a skip: bars 5-7 left out by the pianist, straight from bar 4 to bar 8
  const skip = [0, 1, 2, 3].map((k) => { const a = play(1, 3, 100 * k), b = play(7, 7, 100 * k + 6); const c = play(9, 10, 100 * k + 8); return { notes: [...a.notes, ...b.notes, ...c.notes], spans: [...a.spans, ...b.spans, ...c.spans] }; });
  ok(barFixes(R, learn(skip)).length === 0, "bars the pianist skipped: nothing learned");
}
{ // lost in the misread bars, the follower jumps to look-alike places and lingers in the last bar it knew
  const wild = [0, 1, 2].map((k) => { const p = play(1, 10, 100 * k), t = 100 * k; return { notes: p.notes, spans: [...p.spans.map((s) => (s.measure === 3 ? { ...s, b: s.b + 1 } : s)), { measure: 9, a: t + 7.1, b: t + 8.4 }, { measure: 1, a: t + 8.5, b: t + 9.6 }].sort((x, y) => x.a - y.a) }; });
  const f = barFixes(R, learn(wild));
  ok(f.map((x) => x.measure).join() === "4,5,8" && [4, 5].every((i) => set(applyBars(R, f).measures[i]) === set(T.measures[i])), `the follower jumping away meanwhile: still learned (${f.map((x) => x.measure + 1)})`);
}
{ // the follower's clock runs most of a bar late: nothing read right may be replaced
  const late = (d) => [0, 1, 2, 3].map((k) => { const p = play(1, 10, 100 * k); return { notes: p.notes, spans: p.spans.map((s) => ({ ...s, a: s.a + d, b: s.b + d })) }; });
  for (const d of [0.8, 1.6]) { const f = barFixes(R, learn(late(d))); ok(f.every((x) => [4, 5, 8].includes(x.measure)) && f.every((x) => set(applyBars(R, f).measures[x.measure]) === set(T.measures[x.measure])), `the follower ${d} s late: only misread bars, with the right notes (${f.map((x) => x.measure + 1)})`); }
}
{ // the same stretch logged in two pieces counts once
  const p = play(1, 10, 0), cut = { notes: p.notes, spans: p.spans.flatMap((s) => [{ ...s, b: s.a + 0.8 }, { ...s, a: s.a + 1 }]) };
  ok(addBarEvidence({}, R, cut.spans, cut.notes)[4].n === 1, "a bar logged in two pieces counts once");
}
{ // hands practiced apart: the written notes of the other hand stay
  const half = { ...R, measures: R.measures.map((m, i) => (i === 4 ? { ...m, notes: [...T.measures[4].notes.filter((n) => n.staff === 1), { midi: 90, start: 0, length: 1, measure: 4, part: 0, staff: 2 }, { midi: 95, start: 2, length: 1, measure: 4, part: 0, staff: 2 }, { midi: 97, start: 3, length: 1, measure: 4, part: 0, staff: 2 }] } : m)) };
  const busy = (i) => (i === 4 ? [...T.measures[4].notes.filter((n) => n.staff === 2), ...[40, 44, 49, 53].map((midi, k) => ({ midi, start: k }))] : T.measures[i].notes);
  const list = [0, 1, 2, 3, 4, 5].map((k) => play(1, 10, 100 * k, { notes: k < 4 ? busy : (i) => (i === 4 ? [...busy(4), ...T.measures[4].notes.filter((n) => n.staff === 1)] : T.measures[i].notes) }));
  const f = barFixes(half, learn(list, half)).find((x) => x.measure === 4);
  ok(f && T.measures[4].notes.every((n) => f.notes.some((x) => x.midi === n.midi)), "hands practiced apart: right hand notes read well stay, the left hand is learned");
}
{ // a bar learned wrongly goes back to the reading once it is heard as written
  const wrong = [0, 1, 2].map((k) => play(1, 10, 100 * k, { notes: (i) => (i === 6 ? [50, 53, 57, 61].map((midi, n) => ({ midi, start: n })) : T.measures[i].notes), lost: (i) => [4, 5, 6, 8].includes(i) }));
  const ev = learn(wrong), had = barFixes(R, ev).some((f) => f.measure === 6);
  const after = [0, 1].reduce((e, k) => { const p = play(1, 10, 2000 + 100 * k); return addBarEvidence(e, R, p.spans, p.notes); }, ev);
  const f = barFixes(R, after).map((x) => x.measure);
  ok(had && !f.includes(6) && f.includes(4), "a bar learned wrongly goes back to the reading once it is heard as written");
}
const more = barFixes(R, addBarEvidence(three, R, play(1, 10, 900, { spb: 0.62 }).spans, play(1, 10, 900, { spb: 0.62 }).notes));
ok(sameBarNotes(fixes, more) && !sameBarNotes(fixes, more.slice(1)) && !sameBarNotes(fixes, []), "another time through at another tempo: the same bars with the same notes");
{ let ev = {}; for (let k = 0; k < 60; k++) { const p = play(1, 10, 100 * k); ev = addBarEvidence(ev, R, p.spans, p.notes); } ok(JSON.stringify(ev).length < 20000 && ev[4].n === 60 && Object.values(ev[4].h).every((x) => x.length <= 2 + BAR_SETTINGS.keep), `the evidence stays small (${JSON.stringify(ev).length} characters after 60 times)`); }
console.log(bad ? `${bad} failed` : "all pass");
process.exit(bad ? 1 : 0);
