// Badly read bars learned from the pianist's playing (engine/learnbars.js): node tests/learnbars-unit.js
import { BAR_SETTINGS, addBarEvidence, barFixes, applyBars, sameBarNotes } from "../engine/learnbars.js";
import { sameBars, fitMeters } from "../engine/score.js";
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
ok([4, 5, 8].every((i) => fixed.measures[i].notes.every((n) => T.measures[i].notes.some((x) => x.midi === n.midi && Math.abs(x.start - n.start) < 0.01))), "at their places in the bar");
ok(fixed.measures[3] === R.measures[3] && R.measures[4].notes.length === 2, "other bars and the reading itself left alone");
ok(applyBars(R, []) === R && applyBars(R, null) === R, "nothing learned: the same score");
ok(applyBars({ ...R, measures: R.measures.map((m, i) => (i === 8 ? { ...m, quarters: 0 } : m)) }, fixes).measures[8].quarters === 4, "a bar read without any length gets one with its notes");
const rests = new Uint8Array(12); rests[8] = 1;
ok(!barFixes(R, three, rests).some((f) => f.measure === 8), "a bar printed as a rest is never learned");
ok(barFixes(T, learn([0, 1, 2, 3].map((k) => play(1, 10, 100 * k)), T)).length === 0, "bars read right stay as they are, also when the follower lost its place there");
ok(!barFixes(R, learn([0, 1, 2, 3].map((k) => play(1, 10, 100 * k, { stop: 9 })))).some((f) => f.measure === 4 || f.measure === 5), "a stop between the anchors: not learned from");
{ // something else played there every time
  let s = 7; const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const junk = () => (i) => (i === 4 || i === 5 ? Array.from({ length: 9 }, (_, k) => ({ midi: 40 + Math.floor(rnd() * 45), start: (k * 4) / 9 })) : T.measures[i].notes);
  ok(!barFixes(R, learn([0, 1, 2, 3, 4].map((k) => play(1, 10, 100 * k, { notes: junk() })))).some((f) => f.measure === 4 || f.measure === 5), "different notes every time: not learned");
}
{ // the right hand practiced alone where the left hand has far more notes: the left hand stays (found by a review, 2026-12-22)
  const M = { measures: T.measures.map((m, i) => (i === 4 || i === 5 ? { ...m, notes: [...m.notes.filter((n) => n.staff === 1), ...Array.from({ length: 8 }, (_, k) => ({ midi: 30 + ((i * 7 + k * 5) % 26), start: k / 2, length: 0.5, measure: i, part: 0, staff: 2 }))] } : m)) };
  const alone = [0, 1, 2, 3].map((k) => play(1, 10, 100 * k, { lost: () => false, notes: (i) => M.measures[i].notes.filter((n) => n.staff === 1) }));
  ok(barFixes(M, learn(alone, M)).length === 0, "one hand practiced alone: the other hand's notes stay");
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
  // ... in a bar also read too long, whose notes stand where they are printed (score.js fitMeters): learned from the bars as followed, put into the bars as read
  const raw = { ...half, measures: half.measures.map((m, i) => (i === 4 ? { ...m, quarters: 6, width: 400, notes: m.notes.map((n, k) => ({ ...n, start: n.start * 1.5, length: n.length * 1.5, x: 40 + 60 * n.start + 9 * (n.start > 0) * k })) } : m)) };
  const fitted = fitMeters(raw).score, g = barFixes(fitted, learn(list, fitted)), right = half.measures[4].notes.filter((n) => n.staff === 1).map((n) => n.midi);
  const back = applyBars(raw, g).measures[4].notes.filter((n) => right.includes(n.midi));
  ok(fitted.measures[4].quarters === 4 && back.length && back.every((n) => n.x), `... also in a bar read too long: the very notes that were read stay (${back.map((n) => [n.midi, n.staff, n.length])})`);
}
{ // a bar learned wrongly goes back to the reading once it is heard as written
  const wrong = [0, 1, 2].map((k) => play(1, 10, 100 * k, { notes: (i) => (i === 6 ? [50, 53, 57, 61].map((midi, n) => ({ midi, start: n })) : T.measures[i].notes), lost: (i) => [4, 5, 6, 8].includes(i) }));
  const ev = learn(wrong), had = barFixes(R, ev).some((f) => f.measure === 6);
  const after = [0, 1].reduce((e, k) => { const p = play(1, 10, 2000 + 100 * k); return addBarEvidence(e, R, p.spans, p.notes); }, ev);
  const f = barFixes(R, after).map((x) => x.measure);
  ok(had && !f.includes(6) && f.includes(4), "a bar learned wrongly goes back to the reading once it is heard as written");
}
// ---- found by a fresh look at the change (2026-12-22)
{ // the pianist goes back two bars before the misread ones: still one time through
  const a = play(0, 3, 0), b = play(2, 11, 8), ev = addBarEvidence({}, R, [...a.spans, ...b.spans], [...a.notes, ...b.notes]);
  ok(ev[4].n === 1 && ev[5].n === 1, `backing up before the misread bars counts once (${ev[4].n}, ${ev[5].n})`);
}
{ // long notes are held: a learned bar takes as long as it did
  const chord = (i) => [48, 55, 60, 64].map((midi) => ({ midi: midi + (i % 3), start: 0, length: 4, measure: i, part: 0, staff: midi < 60 ? 2 : 1 }));
  const S = { measures: Array.from({ length: 4 }, (_, i) => ({ quarters: 4, notes: chord(i) })) };
  const L = applyBars(S, [{ measure: 1, n: 3, notes: chord(1).map((n) => ({ midi: n.midi, at: 0 })) }]).measures[1].notes;
  ok(L.every((n) => n.length === 4), `whole notes are held for the whole bar (${L.map((n) => n.length)})`);
  const Q = applyBars(R, fixes).measures[4].notes.filter((n) => n.staff === 1);
  ok(Q.every((n) => Math.abs(n.length - 1) < 0.01), `quarters last until the next note of that hand (${Q.map((n) => n.length)})`);
  const K = applyBars(S, [{ measure: 1, n: 3, notes: [{ midi: S.measures[1].notes[0].midi, at: 0 }, { midi: 50, at: 0.25 }, { midi: 52, at: 0.5 }] }]).measures[1].notes.find((n) => n.start === 0);
  ok(K.length === 4, "a written note that stays keeps its length");
}
{ // first and second endings: 1-8, then 1-7 and 9-12. The second time through, bar 8 isn't there
  const E = (m, i) => ({ ...m, ...(i === 7 ? { ending: { numbers: [1], start: true, stop: true }, backward: true, times: 2 } : i === 8 ? { ending: { numbers: [2], start: true, stop: true } } : {}), ...(i === 0 ? { forward: true } : {}) });
  const nonsense = (i) => [{ midi: 90 + (i % 3), start: 0, length: 2, measure: i, part: 0, staff: 1 }, { midi: 94 + (i % 3), start: 2, length: 2, measure: i, part: 0, staff: 1 }];
  const V = { measures: T.measures.map(E) }, B = { measures: V.measures.map((m, i) => (i === 6 || i === 8 ? { ...m, notes: nonsense(i) } : m)) };
  const second = [0, 1, 2, 3].map((k) => { const a = play(0, 6, 100 * k, { lost: (i) => i === 6 }), b = play(8, 11, 100 * k + 14, { lost: (i) => i === 8 }); return { notes: [...a.notes, ...b.notes], spans: [...a.spans, ...b.spans] }; });
  const f = barFixes(B, learn(second, B)), got = applyBars(B, f);
  ok(f.map((x) => x.measure).join() === "6,8" && [6, 8].every((i) => set(got.measures[i]) === set(T.measures[i])), `a first ending left out the second time: bars 7 and 9 learned, bar 8 left alone (${f.map((x) => x.measure + 1)})`);
}
{ // a bar of one long note, held longer than the even split says, between two busy bars: read right, stays
  const one = { ...T, measures: T.measures.map((m, i) => (i === 5 ? { ...m, notes: [{ midi: 71, start: 0, length: 4, measure: i, part: 0, staff: 1 }] } : m)) };
  const eight = [55, 58, 62, 65, 68, 72, 75, 79].map((midi, k) => ({ midi, start: k / 2, length: 0.5, measure: 6, part: 0, staff: 1 }));
  one.measures[6] = { ...one.measures[6], notes: eight };
  // (the bar before and the long note a little short, the bar after broad: the long note falls outside its even share)
  const LEN = { 4: 1, 5: 1, 6: 4 }, held = [0, 1, 2, 3].map((k) => { const N = [], spans = []; let t = 100 * k; for (let i = 1; i <= 10; i++) { const d = LEN[i] || 2; for (const n of one.measures[i].notes) N.push({ t: t + (n.start * d) / 4 + 0.01, midi: n.midi }); if (!LEN[i]) spans.push({ measure: i, a: t, b: t + d }); t += d; } return { notes: N, spans }; });
  const f = barFixes(one, learn(held, one));
  ok(!f.some((x) => x.measure === 5), `a bar of one long note read right stays (${f.map((x) => x.measure + 1)})`);
  const ev = addBarEvidence({}, one, play(1, 10, 0, { notes: (i) => one.measures[i].notes, lost: () => false }).spans, play(1, 10, 0, { notes: (i) => one.measures[i].notes }).notes);
  ok(ev[5] && ev[5].c === 1, "... and counts as heard as written");
}
{ // the same bars printed twice and misread the same way: what is learned at one place holds at the other
  const twice = { ...R, measures: [...R.measures, ...R.measures.map((m, i) => ({ ...m, notes: m.notes.map((n) => ({ ...n, measure: 12 + i })) }))] };
  const got = applyBars(twice, barFixes(twice, learn([0, 1, 2].map((k) => play(1, 10, 100 * k)), twice))), same = sameBars(got);
  ok(set(got.measures[16]) === set(T.measures[4]) && same[16] === 4 && same[17] === 5, "a written-out repeat misread the same way is put right too, and stays a copy");
  ok(got.measures[20].notes.length === 0, "... but an empty bar says nothing about another empty bar");
}
// ---- and by a second look (2026-12-22)
const J = (f) => f.map((x) => x.measure + 1).join();
const two = (S, D) => ({ ...S, measures: [...S.measures, ...D.measures.map((m) => ({ ...m, notes: m.notes.map((n) => ({ ...n, measure: S.measures.length + n.measure })) }))] });
{ // lost in the misread bars the follower jumps to look-alike bars elsewhere, read well: the time through still counts, and only there
  const far = { measures: T.measures.map((m, i) => ({ ...m, notes: m.notes.map((n) => ({ ...n, midi: i === 4 || i === 6 ? n.midi : n.midi + 3 })) })) };
  // (bars 17 and 19 are played like bars 5 and 7, bar 18 between them is not)
  const S = two(R, far), jump = [0, 1, 2, 3].map((k) => { const p = play(1, 10, 100 * k), t = 100 * k; return { notes: p.notes, spans: [...p.spans.filter((s) => s.measure !== 6), { measure: 16, a: t + 6, b: t + 8 }, { measure: 18, a: t + 10, b: t + 12 }].sort((x, y) => x.a - y.a) }; });
  const f = barFixes(S, learn(jump, S));
  ok([4, 5].every((i) => f.some((x) => x.measure === i)) && !f.some((x) => x.measure === 17), `a jump to look-alike bars meanwhile: the bars really played are learned, not the ones there (${J(f)})`);
}
{ // a full bar read as one note: that note heard in passing isn't the bar heard as written
  const one = { ...R, measures: R.measures.map((m, i) => (i === 4 ? { ...m, notes: [{ midi: P(4, 0), start: 0, length: 4, measure: 4, part: 0, staff: 1 }] } : m)) };
  const passing = [0, 1, 2, 3].map((k) => { const p = play(1, 10, 100 * k), t = 100 * k + 6; return { notes: p.notes.filter((n) => !(n.midi === L(4, 0) && Math.abs(n.t - t) < 0.1)), spans: [...p.spans, { measure: 4, a: t, b: t + 0.35 }].sort((x, y) => x.a - y.a) }; });
  const f = barFixes(one, learn(passing, one));
  ok(f.some((x) => x.measure === 4), `a full bar read as one note, passed through for a moment: still learned (${J(f)})`);
}
{ // a full bar read as one wrong note, which the bar before happens to have
  const wrong = T.measures[3].notes.map((n) => n.midi).find((p) => !T.measures[4].notes.some((n) => n.midi === p));
  const one = { ...R, measures: R.measures.map((m, i) => (i === 4 ? { ...m, notes: [{ midi: wrong, start: 0, length: 4, measure: 4, part: 0, staff: 1 }] } : m)) };
  const f = barFixes(one, learn([0, 1, 2, 3].map((k) => play(1, 10, 100 * k)), one));
  ok(wrong && f.some((x) => x.measure === 4), `a full bar read as one wrong note that the bar before has (${wrong}): still learned (${J(f)})`);
}
{ // a bar that really is one long note, always heard as written, and a full bar elsewhere misread as the same note
  const c = (i) => [{ midi: 71, start: 0, length: 4, measure: i, part: 0, staff: 1 }], TT = { measures: T.measures.map((m, i) => (i === 9 ? { ...m, notes: c(9) } : m)) };
  const RR = { ...R, measures: TT.measures.map((m, i) => (i === 4 ? { ...m, notes: c(4) } : m)) };
  const f = barFixes(RR, learn([0, 1, 2, 3].map((k) => play(1, 11, 100 * k, { notes: (i) => TT.measures[i].notes, lost: (i) => i === 4 })), RR));
  ok(J(f) === "5", `another bar read well says nothing about a bar misread as the same (${J(f)})`);
}
const more = barFixes(R, addBarEvidence(three, R, play(1, 10, 900, { spb: 0.62 }).spans, play(1, 10, 900, { spb: 0.62 }).notes));
ok(sameBarNotes(fixes, more) && !sameBarNotes(fixes, more.slice(1)) && !sameBarNotes(fixes, []), "another time through at another tempo: the same bars with the same notes");
{ let ev = {}; for (let k = 0; k < 60; k++) { const p = play(1, 10, 100 * k); ev = addBarEvidence(ev, R, p.spans, p.notes); } ok(JSON.stringify(ev).length < 20000 && ev[4].n === 60 && Object.values(ev[4].h).every((x) => x.length <= 2 + BAR_SETTINGS.keep), `the evidence stays small (${JSON.stringify(ev).length} characters after 60 times)`); }
console.log(bad ? `${bad} failed` : "all pass");
process.exit(bad ? 1 : 0);
