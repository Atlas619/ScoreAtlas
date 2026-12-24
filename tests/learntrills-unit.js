// Trills the reader left out, learned from the pianist's playing (engine/learntrills.js): node tests/learntrills-unit.js
import { fitMeters, sameBars } from "../engine/score.js";
import { heardTrills, addTrillEvidence, trillFixes, applyTrills } from "../engine/learntrills.js";
let bad = 0;
const ok = (c, m) => { console.log(`${c ? "PASS" : "FAIL"} ${m}`); if (!c) bad++; };

// 12 bars of quarters, bar 5 (4) with a long G tied on into bar 6 (5) in the right hand; bars 9-10 (8, 9) are bars 5-6 printed again
const note = (midi, start, length, measure, staff = 1) => ({ midi, start, length, measure, part: 0, staff });
const bar = (i, k = i) => ({ quarters: 4, page: 1, notes: k === 4 ? [note(67, 0, 6, i), note(48, 0, 1, i, 2), note(52, 2, 1, i, 2)] : k === 5 ? [note(47, 0, 1, i, 2), note(53, 2, 2, i, 2)] : [0, 1, 2, 3].map((q) => note(60 + ((i * 5 + q * 4) % 17), q, 0.5, i)) });
const S = { measures: Array.from({ length: 12 }, (_, i) => bar(i, i === 8 ? 4 : i === 9 ? 5 : i)) };
const trill = (at, seconds, low = 67, d = 2, step = 0.08) => Array.from({ length: Math.round(seconds / step) }, (_, k) => ({ t: at + k * step, midi: low + (k % 2 ? d : 0) }));
// a time through bars 1 to 8, half a second a quarter, starting at t0
const play = (t0, trills = [trill(t0 + 8, 2.8)]) => ({ spans: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ measure: i, a: t0 + i * 2, b: t0 + i * 2 + 1.98 })), notes: [...S.measures.slice(0, 8).flatMap((m, i) => m.notes.map((n) => ({ t: t0 + i * 2 + n.start / 2, midi: n.midi }))), ...trills.flat()] });
const learn = (list, score = S) => list.reduce((ev, p) => addTrillEvidence(ev, score, p.spans, p.notes), null);
const T = [0, 100, 200];

ok(heardTrills(trill(5, 1)).map((x) => `${x.low}+${x.d}`).join() === "67+2", "a trill is heard");
ok(!heardTrills(trill(5, 0.5)).length && !heardTrills(trill(5, 3, 67, 2, 0.3)).length && !heardTrills(trill(5, 3, 67, 4)).length, "a turn, slow notes and a tremolo over a third are none");
ok(!trillFixes(S, learn([play(0), play(100)])).length, "twice through isn't enough");
const fixes = trillFixes(S, learn(T.map((t) => play(t))));
ok(fixes.map((f) => `${f.measure}:${f.low}+${f.d}`).join() === "4:67+2,8:67+2", `three times: the long note in bar 5, and its copy in bar 9 not played yet (${fixes.map((f) => f.measure + 1)})`);
ok(trillFixes(S, learn(T.map((t) => play(t, [trill(t + 8, 0.9), trill(t + 9.1, 0.9)])))).length === 2 && !trillFixes(S, learn([play(0, [trill(8, 0.9), trill(9.1, 0.9), trill(10.2, 0.9)])])).length, "a trill caught in pieces counts once");
ok(!trillFixes(S, learn([...T.map((t) => play(t)), ...Array.from({ length: 8 }, (_, k) => play(300 + 100 * k, []))])).length, "heard only now and then: no trill");
ok(!trillFixes(S, learn(T.map((t) => play(t, [trill(t + 4, 1.5, 80)])))).length, "a trill on a note that isn't written near there is left alone");
const both = { measures: S.measures.map((m, i) => (i === 4 ? { ...m, notes: [...m.notes, note(69, 3, 1, 4)] } : m)) };
ok(trillFixes(both, learn(T.map((t) => play(t)), both)).some((f) => f.measure === 4), "the upper note written elsewhere in the bar doesn't stand in the way");
const made = applyTrills(S, fixes), at = (i, staff = 1) => made.measures[i].notes.filter((n) => n.staff === staff).map((n) => n.midi);
ok(at(4).length === 32 && at(4).slice(0, 4).join() === "67,69,67,69" && at(5).length === 16 && at(4, 2).join() === "48,52", "written out over both bars, the left hand as it was");
ok(S.measures[4].notes.length === 3 && made.measures[3].notes.length === 4 && applyTrills(S, []) === S && applyTrills(S, null) === S, "the reading itself is left alone");
ok(applyTrills({ measures: S.measures.map((m) => ({ ...m, notes: [] })) }, fixes).measures.every((m) => !m.notes.length), "a note that is gone (a bar learned otherwise) gets no trill");

// what the review of 2026-12-23 found
const swap = (o) => ({ measures: S.measures.map((m, i) => (o[i] ? { ...m, notes: o[i] } : m)) }), bars = (F) => F.map((f) => f.measure).join();
const far = swap({ 8: S.measures[10].notes, 9: S.measures[11].notes, 4: [note(67, 0, 2, 4), note(48, 0, 1, 4, 2)], 6: [note(67, 0, 4, 6), note(48, 0, 1, 6, 2)] });
ok(bars(trillFixes(far, learn(T.map((t) => play(t, [trill(t + 8, 0.9)])), far))) === "4", "the bar being played, not a longer note two bars on");
const written = swap({ 3: [0, 1, 2, 3].flatMap((k) => [note(67, k / 2, 0.25, 3), note(69, k / 2 + 0.25, 0.25, 3)]) });
ok(!trillFixes(written, learn(T.map((t) => play(t, [trill(t + 6, 1)])), written)).length, "a trill the reader did write out isn't looked for next door");
const slow = { spans: [{ measure: 3, a: 0, b: 2 }, { measure: 4, a: 2, b: 16 }], notes: [trill(3, 1), trill(7, 1), trill(11, 1)].flat() };
ok(learn([slow]).h["4:67:0:2"] === 1 && !trillFixes(S, learn([slow])).length, "one long trill caught in three pieces is one time through");
const twice = learn(T.map((t, k) => { const p = play(t), q = play(t + 50, k < 2 ? undefined : []); return { spans: [...p.spans, ...q.spans.map((x) => ({ ...x, measure: x.measure + 4 })).filter((x) => x.measure < 12)], notes: [...p.notes, ...q.notes] }; }));
ok(bars(trillFixes(S, twice)) === "4,8", "both places of a passage printed twice, also when it was missed once at one of them");
ok(trillFixes(S, learn([...T.map((t) => play(t, [trill(t + 8, 2, 67, 1)])), ...[300, 400, 500, 600].map((t) => play(t))])).every((f) => f.d === 2), "of two trills on one note, the one played most");
// a bar read as five quarters, printed twice with the last note a little further right the second time
const long5 = (i, x) => ({ quarters: 5, page: 1, width: 500, notes: [note(60, 0, 1, i), note(62, 1, 1, i), note(64, 2, 1, i), note(67, 3, 2, i)].map((n, k) => ({ ...n, x: [100, 220, 300, 380 + x][k] })) });
const F5 = fitMeters({ measures: S.measures.map((m, i) => (i === 4 ? long5(4, 0) : i === 8 ? long5(8, 4) : m)), times: [] }).score, f5 = trillFixes(F5, learn(T.map((t) => play(t, [trill(t + 9, 0.9)])), F5)), m5 = applyTrills(F5, f5);
ok(F5.measures[4].notes[3].even && F5.measures[4].notes[3].start !== F5.measures[8].notes[3].start && bars(f5) === "4,8" && sameBars(F5)[8] === 4 && sameBars(m5)[8] === 4, `a bar read too long passes its trill on to its copy, and they stay copies (${bars(f5)}; ${sameBars(F5)[8]}, ${sameBars(m5)[8]})`);
// the same bar with the long note first: squeezed to 1.6 quarters, the hand's next note printed near the bar's end
const early = (i) => ({ quarters: 5, page: 1, width: 500, notes: [note(67, 0, 2, i), note(60, 4, 1, i), note(36, 0, 5, i, 2)].map((n, k) => ({ ...n, x: [100, 420, 100][k] })) });
const E5 = fitMeters({ measures: S.measures.map((m, i) => (i === 4 || i === 8 ? early(i) : m)), times: [] }).score, e5 = applyTrills(E5, trillFixes(E5, learn(T.map((t) => play(t)), E5))).measures[4].notes.filter((n) => n.length < 0.2), ends = Math.max(...e5.map((n) => n.start + n.length));
ok(e5.length > 0 && Math.abs(ends - E5.measures[4].notes.find((n) => n.midi === 60).start) < 0.01, `in a bar read too long a trill goes on to the hand's next note (${ends})`);
const pair = { measures: S.measures.map((m, i) => (i === 4 ? { ...m, notes: [note(69, 0, 2, 4), note(67, 2, 2, 4), note(48, 0, 4, 4, 2)] } : m)) };
ok(trillFixes(pair, learn(T.map((t) => play(t, [trill(t + 9, 0.9)])), pair)).map((f) => `${f.measure}:${f.low}:${f.start}`).join() === "4:67:2", "the trill belongs to the lower of its two notes, though the upper one is written before it");
process.exit(bad ? 1 : 0);
