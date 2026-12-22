// Clefs put right from the pianist's playing (engine/clefs.js): node tests/clefs-unit.js
import { CLEF_SETTINGS, clefUnits, addClefEvidence, clefFixes, applyClefs, stepShifter, guessKey, HeardNotes, barSpans, readingTag } from "../engine/clefs.js";
let bad = 0;
const ok = (c, m) => { console.log(`${c ? "PASS" : "FAIL"} ${m}`); if (!c) bad++; };

// Staff steps: treble's lowest line is E4, bass's G2: 12 steps apart
const C = stepShifter(0), G = stepShifter(1), Eb = stepShifter(-3);
ok(C(43, 12) === 64 && C(64, -12) === 43, "G2 read in bass clef is E4 in treble, and back");
ok(C(48, 12) === 69 && C(60, 12) === 81, "C3 -> A4, C4 -> A5");
ok(G(45, 12) === 66, "in G major A2 becomes F sharp 4 (the key's own F)");
ok(Eb(44, 12) === 65 && Eb(43, 12) === 63, "in E flat major A flat 2 -> F4, G2 -> E flat 4");
ok(C(44, 12) === 65, "an accidental stays with its note: G sharp 2 -> E sharp 4");
ok(guessKey(new Map([[7, 9], [9, 5], [11, 6], [0, 4], [2, 7], [4, 5], [6, 5]])) === 1, "the key of a G major passage");
ok(guessKey(new Map([[0, 5], [2, 5], [3, 5], [5, 5], [7, 5], [8, 5], [10, 5]])) === -3, "the key of an E flat major passage");

// A made-up piece: 12 bars of 4 quarters, 4 to a line, right hand eighths in C major, left hand quarters
const true_ = { measures: [] };
const scale = [60, 64, 67, 72, 76, 72, 67, 64], low = [48, 43, 40, 43];
for (let i = 0; i < 12; i++) {
  const m = { quarters: 4, page: 1, system: 1 + Math.floor(i / 4), notes: [] }, up = [0, 2, 4, 5, 7, 9, 11, 12][i % 8];
  scale.forEach((p, k) => m.notes.push({ midi: C(p, [0, 1, 2, 3][i % 4]), start: k / 2, length: 0.5, measure: i, part: 0, staff: 1 }));
  low.forEach((p, k) => m.notes.push({ midi: C(p, [0, 1, 2, 3][i % 4]), start: k, length: 1, measure: i, part: 0, staff: 2 }));
  true_.measures.push(m);
  void up;
}
// read with bars 6 (second half) to 7 of the right hand in bass clef (a treble clef missed inside line 2)
const wrong = (m, n) => n.staff === 1 && ((m === 6 && n.start >= 2) || m === 7);
const read = { ...true_, measures: true_.measures.map((m, i) => ({ ...m, notes: m.notes.map((n) => (wrong(i, n) ? { ...n, midi: C(n.midi, -12) } : n)) })) };
const play = (from, to, t0, spb = 0.5, slip = () => false) => { const notes = [], spans = []; for (let i = from; i <= to; i++) { const a = t0 + (i - from) * 4 * spb; spans.push({ measure: i, a, b: a + 4 * spb }); for (const n of true_.measures[i].notes) if (!slip(i, n)) notes.push({ t: a + n.start * spb + 0.01, midi: n.midi }); } notes.sort((x, y) => x.t - y.t); return { notes, spans }; };
const U = clefUnits(read);
ok(U.size === 48, `half-bars of each hand (${U.size})`);
let ev = {};
for (let k = 0; k < 2; k++) { const p = play(4, 8, 100 * k); ev = addClefEvidence(ev, U, p.spans, p.notes); }
ok(clefFixes(U, ev).fixes.length === 0, "twice through isn't enough");
{ const p = play(4, 8, 300); ev = addClefEvidence(ev, U, p.spans, p.notes); }
let { fixes, stretches } = clefFixes(U, ev);
ok(stretches.length === 1 && stretches[0].from === 6 && stretches[0].to === 7 && stretches[0].staff === "0.1" && stretches[0].steps === 12, `three times: one stretch, bars 6-7, right hand, treble (${JSON.stringify(stretches)})`);
ok(fixes.length === 3, "the second half of bar 6 and all of bar 7");
const fixed = applyClefs(read, fixes);
ok(JSON.stringify(fixed.measures.map((m) => m.notes.map((n) => n.midi))) === JSON.stringify(true_.measures.map((m) => m.notes.map((n) => n.midi))), "the notes are the printed ones again");
ok(read.measures[7].notes[0].midi !== true_.measures[7].notes[0].midi, "the reading itself is left alone");
ok(applyClefs(read, []) === read && applyClefs(read, null) === read, "nothing to put right: the same score");
// a clef holds to the end of its line: the last bars of a line, never played, are put right with the ones before them
{ const r3 = { ...true_, measures: true_.measures.map((m, i) => ({ ...m, notes: m.notes.map((n) => (n.staff === 1 && i >= 4 && i <= 7 ? { ...n, midi: C(n.midi, -12) } : n)) })) }, U3 = clefUnits(r3);
  let e = {}; for (let k = 0; k < 4; k++) { const p = play(2, 5, 100 * k); e = addClefEvidence(e, U3, p.spans, p.notes); }
  const x = clefFixes(U3, e), ms = new Set(x.fixes.map((f) => f.measure));
  ok([4, 5, 6, 7].every((m) => ms.has(m)) && ms.size === 4, `the clef holds to the end of its line and no further (${[...ms]})`); }
// each hand a part of its own (both staff 1): kept apart just the same
{ const own = (sc) => ({ ...sc, measures: sc.measures.map((m) => ({ ...m, notes: m.notes.map((n) => ({ ...n, part: n.staff - 1, staff: 1 })) })) }), r5 = own(read), U5 = clefUnits(r5);
  let e = {}; for (let k = 0; k < 3; k++) { const p = play(4, 8, 100 * k); e = addClefEvidence(e, U5, p.spans, p.notes); }
  const x = clefFixes(U5, e); ok(x.stretches.length === 1 && x.stretches[0].staff === "0.1" && x.fixes.length === 3, `hands in parts of their own (${JSON.stringify(x.stretches)})`); }
// a right reading is never touched, whatever is played (with slips and wrong notes)
const UT = clefUnits(true_); let e2 = {};
for (let k = 0; k < 8; k++) { const p = play(0, 11, 100 * k, 0.5, (i, n) => (i * 7 + n.start * 3 + k) % 5 === 0); p.notes.push({ t: 100 * k + 3, midi: 61 }); p.notes.sort((x, y) => x.t - y.t); e2 = addClefEvidence(e2, UT, p.spans, p.notes); }
ok(clefFixes(UT, e2).fixes.length === 0, "a right reading stays as it is");
// playing something else over those bars proves nothing
let e3 = {}; for (let k = 0; k < 6; k++) { const p = play(4, 8, 100 * k); e3 = addClefEvidence(e3, U, p.spans, p.notes.map((n, i) => ({ t: n.t, midi: 50 + ((i * 7) % 23) }))); }
ok(clefFixes(U, e3).fixes.length === 0, "other music played there proves nothing");
// the left hand read in treble where bass is printed
const read2 = { ...true_, measures: true_.measures.map((m, i) => ({ ...m, notes: m.notes.map((n) => (n.staff === 2 && i >= 9 ? { ...n, midi: C(n.midi, 12) } : n)) })) }, U2 = clefUnits(read2);
let e4 = {}; for (let k = 0; k < 4; k++) { const p = play(8, 11, 100 * k); e4 = addClefEvidence(e4, U2, p.spans, p.notes); }
const r4 = clefFixes(U2, e4); ok(r4.stretches.length === 1 && r4.stretches[0].staff === "0.2" && r4.stretches[0].steps === -12 && r4.stretches[0].from === 9, "a missed bass clef in the left hand");

// one bass note repeated says nothing about its clef, however often something a twelfth and a half higher is heard
{ const r6 = { ...true_, measures: true_.measures.map((m, i) => ({ ...m, notes: i < 4 || i > 5 ? m.notes : [...m.notes.filter((n) => n.staff === 1), { midi: 42, start: 0, length: 2, measure: i, part: 0, staff: 2 }, { midi: 42, start: 2, length: 2, measure: i, part: 0, staff: 2 }] })) }, U6 = clefUnits(r6);
  let e = {}; for (let k = 0; k < 8; k++) { const p = play(3, 6, 100 * k, 0.5, (i, n) => i >= 4 && i <= 5 && n.staff === 2); for (const s of p.spans) if (s.measure === 4 || s.measure === 5) p.notes.push({ t: s.a + 0.05, midi: 62 }, { t: s.a + 1.05, midi: 62 }, { t: s.a + 0.05, midi: 63 }, { t: s.a + 1.05, midi: 63 }); p.notes.sort((x, y) => x.t - y.t); e = addClefEvidence(e, U6, p.spans, p.notes); }
  ok(clefFixes(U6, e, { ...CLEF_SETTINGS, minPitches: 1 }).fixes.length > 0 && clefFixes(U6, e).fixes.length === 0, "one repeated bass note: its clef is left alone"); }

// Notes from listens that overlap: each note once, the newest listen's word for the last seconds
const H = new HeardNotes(3.5);
H.add([{ t: 1, midi: 60 }, { t: 2, midi: 62 }, { t: 2.9, midi: 99 }], 3); H.add([{ t: 1.02, midi: 60 }, { t: 2, midi: 62 }, { t: 2.9, midi: 64 }, { t: 4, midi: 65 }], 4.4); H.add([{ t: 2, midi: 62 }, { t: 2.9, midi: 64 }, { t: 4, midi: 65 }, { t: 6, midi: 67 }], 6.2);
ok(H.notes.map((n) => n.midi).join() === "60,62,64,65,67", `overlapping listens give each note once (${H.notes.map((n) => n.midi)})`);
{ const h = new HeardNotes(3.5); h.add([{ t: 1, midi: 60 }], 2); h.add([{ t: 1, midi: 60 }, { t: 3, midi: 62 }, { t: 9, midi: 64 }], 10); ok(h.notes.map((n) => n.midi).join() === "60,62,64", "listens far apart lose nothing between them"); }
// Bar times from the session's log
const sp = barSpans([0, 1, 2, 3, 4, 5, 6], [0, 1, 2, -1, 3, 4, 5], 7, [0, 0, 1, 1, 1, 2], [5, 6, 7]);
ok(JSON.stringify(sp) === JSON.stringify([{ measure: 5, a: 0, b: 2 }, { measure: 6, a: 2, b: 6 }]), `bar times, a moment's doubt inside a bar joined (${JSON.stringify(sp)})`);
const sp2 = barSpans([0, 1, 1.02, 1.04, 2, 3, 6, 7], [0, 1, 0, 1, 1, -1, 1, 2], 8, [0, 1, 2], [5, 6, 7]);
ok(JSON.stringify(sp2) === JSON.stringify([{ measure: 5, a: 0, b: 1 }, { measure: 6, a: 1.04, b: 3 }, { measure: 6, a: 6, b: 7 }]), `flicker between bars left out, a real gap kept (${JSON.stringify(sp2)})`);
ok(readingTag(read) !== readingTag(true_) && readingTag(read) === readingTag({ ...read }), "evidence belongs to one reading");
console.log(bad ? `${bad} failed` : "all pass");
process.exit(bad ? 1 : 0);
