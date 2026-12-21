// The belief's first move while searching and the page showing: it doesn't go to another page while a place on the page
// showing fits about as well (beliefStartCopy); and once the follower has tracked well on the page showing for
// beliefNearFirst seconds, a bar's written copy or near copy (the written notes mostly the same, as a reading often gets
// a passage's return a little differently) on that page is taken first (beliefNear). While following, copies get no
// special treatment.
// node tests/snear-unit.js
import fs from "node:fs";
import { readScore } from "../engine/score.js";
import { scoreSection } from "../engine/scorelesson.js";
import { Follower, FOLLOW_SETTINGS } from "../engine/follower.js";

let fails = 0;
const check = (name, ok, detail = "") => { if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`); };

// Bars 1-8 (page 1) of the fixture, then the same 8 bars again (page 2) with one note a semitone higher in each: near
// copies, not exact ones
const src = readScore(fs.readFileSync(new URL("./fixtures/aba_dc.mxl", import.meta.url)));
const plain = (m, i, page, bump) => ({ ...m, number: String(i + 1), page, system: 1 + Math.floor((i % 8) / 4), forward: false, backward: false, ending: null, dacapo: false, alFine: false, fine: false, finalBar: i === 15, doubleBar: false, words: [], notes: m.notes.map((n, k) => ({ ...n, measure: i, midi: bump && k === 0 ? n.midi + 1 : n.midi })) });
const measures = [];
for (let i = 0; i < 16; i++) measures.push(plain(src.measures[i % 8], i, i < 8 ? 1 : 2, i >= 8));
const score = { ...src, measures, pages: 2 };
const sec = scoreSection(score, { sampleRate: 22050, leadBeats: 1 });
const lesson = { version: 2, sections: [sec] };
const make = (over = {}) => new Follower(lesson, { page: 1, settings: { ...FOLLOW_SETTINGS, ...over } });
check("shipped defaults: both rules on", FOLLOW_SETTINGS.beliefNear === true && FOLLOW_SETTINGS.beliefStartCopy === true && FOLLOW_SETTINGS.beliefNearFirst === 5, `${FOLLOW_SETTINGS.beliefNear} ${FOLLOW_SETTINGS.beliefStartCopy} ${FOLLOW_SETTINGS.beliefNearFirst}`);

const probe = make(), L = probe.lesson;
const barFrames = (bar) => { const a = L.measure.indexOf(bar); let b = a; while (L.measure[b + 1] === bar) b++; return [a, b]; };
const mid = (bar) => { const [a, b] = barFrames(bar); return Math.round((a + b) / 2); };
check("the setup: bar 13 (page 2) is a near copy of bar 5 (page 1), not an exact one", probe.nearCopy(4, 12) && !(L.sameAs && L.sameAs[12] === L.sameAs[4] && L.sameAs[4] >= 0), "");

// One belief update that puts the belief on `to` (a frame); the search fits there best, everywhere else poorly
// (also: other frames that fit, [frame, cost])
// (settled: seconds of good tracking on the page showing before the follower got lost)
const update = (fol, { status, at, to, page = 1, flip = null, also = [], settled = 6 }) => {
  const se = fol.searcher, row = new Float64Array(se.endFrame.length).fill(0.6);
  row[se.coarseIndex(to)] = 0.05;
  for (const [f, c] of also) row[se.coarseIndex(f)] = c;
  fol.status = status; fol.position = at; fol.page = page; fol.flip = flip; fol.anchor = null; fol.clock = 60 * 50;
  fol.pageGoodPage = page; fol.pageGood = Math.round(settled * 50);
  fol.typicalCost = 1; fol.recentCost = 0.95; // not tracking well: the belief may act
  fol.searchRecent = () => ({ row, background: 1 });
  fol.belief = { update: () => ({ frame: to, conf: 0.95 }), massNear: () => 0 };
  let moved = null; fol.moveTo = (f) => { moved = f; };
  fol.beliefStep();
  return moved;
};
const barOf = (f) => (f === null ? null : L.measure[f]);

// Starting to follow (searching): the belief says bar 13, page 2; page 1 is showing
const start = update(make(), { status: "searching", at: mid(2), to: mid(12) });
check("searching: starts on bar 5 (page 1), the copy on the page showing, not bar 13 (page 2)", barOf(start) === 4, `bar ${barOf(start) + 1}`);
const [a5, b5] = barFrames(4), [a13, b13] = barFrames(12);
check("... at the same point in the bar", start !== null && Math.abs((start - a5) / (b5 - a5) - (mid(12) - a13) / (b13 - a13)) < 0.1, `${start}`);
check("... but where the pianist turned to page 2, bar 13", barOf(update(make(), { status: "searching", at: mid(2), to: mid(12), flip: { page: 2 } })) === 12);
check("... but not on a page tracked well for under 5 s (its own wrong jump may have turned to it): bar 13",
  barOf(update(make(), { status: "searching", at: mid(2), to: mid(12), settled: 3 })) === 12);
check("... and with the rule off (and beliefStartCont off), bar 13", barOf(update(make({ beliefNear: false, beliefStartCont: false }), { status: "searching", at: mid(2), to: mid(12) })) === 12);
check("... with only beliefNear off, the start move's own copy rule (beliefStartCont: copyStay) still keeps bar 5", barOf(update(make({ beliefNear: false }), { status: "searching", at: mid(2), to: mid(12) })) === 4);
check("searching with page 2 showing: bar 13 itself (the place is on the page showing)",
  barOf(update(make(), { status: "searching", at: mid(2), to: mid(12), page: 2 })) === 12);

// A place on the page showing (bar 3, not a copy) fits about as well as bar 13: no start move, the lookups find it
const alike = [[mid(2), 0.055]];
check("searching: a place on the page showing fits about as well: no move to page 2", update(make({ beliefNear: false }), { status: "searching", at: mid(2), to: mid(12), also: alike }) === null);
check("... with beliefStartCopy off (and beliefNear off), bar 13", barOf(update(make({ beliefStartCopy: false, beliefNear: false, beliefStartCont: false }), { status: "searching", at: mid(2), to: mid(12), also: alike })) === 12);
check("... but where the pianist turned to page 2, bar 13", barOf(update(make(), { status: "searching", at: mid(2), to: mid(12), flip: { page: 2 }, also: alike })) === 12);
check("... a place on the page showing fitting clearly worse doesn't hold it (to bar 5, the copy)", barOf(update(make({ beliefNear: true }), { status: "searching", at: mid(2), to: mid(12), also: [[mid(2), 0.3]] })) === 4);
check("... the copy comes first: with page 1 tracked well, bar 5 even where another place on page 1 fits about as well",
  barOf(update(make(), { status: "searching", at: mid(2), to: mid(12), also: alike })) === 4);
check("... on a page not yet tracked well, that place holds it: no move",
  update(make(), { status: "searching", at: mid(2), to: mid(12), also: alike, settled: 0 }) === null);

// Following in bar 5: the belief says bar 13, a copy of bar 5: the usual rules decide (the rule is for the first move only)
check("following in bar 5: with copyStay off, the move to bar 13 is made as before", barOf(update(make({ copyStay: 0, copyMemory: 0 }), { status: "following", at: mid(4), to: mid(12) })) === 12);
check("... with copyStay (shipped 2026-12-19), page 1 tracked well: it stays on bar 5, the copy on the page showing", update(make(), { status: "following", at: mid(4), to: mid(12) }) === null);

console.log(fails ? `${fails} FAILED` : "all passed");
process.exit(fails ? 1 : 0);
