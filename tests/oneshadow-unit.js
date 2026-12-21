// The one follower in shadow (engine/oneshadow.js, tester sessions, 2026-12-20): it listens beside a Follower and says
// which page and bar it would show, and it never changes what the follower does. A made-up piece of 36 bars on 3 pages
// (page 3 returns page 1 note for note) is synthesized at 1.1x the written tempo and played through the real follower,
// once alone and once with the shadow; the follower's places must be identical, and the shadow should be on the right
// page and near the right bar. Also: an error inside the shadow switches it off without touching the follower, a page
// flip reaches it, far copies are linked, and the tape keeps its columns.
//   node tests/oneshadow-unit.js
import fs from "node:fs";
import { readScore, playOrder, timeline } from "../engine/score.js";
import { scoreSection } from "../engine/scorelesson.js";
import { synthesize } from "../engine/synth.js";
import { FeatureExtractor } from "../engine/features.js";
import { Follower, FOLLOW_SETTINGS } from "../engine/follower.js";
import { OneShadow, ONE_SHADOW } from "../engine/oneshadow.js";
import { SessionTape } from "../engine/testsession.js";

let fails = 0;
const check = (name, ok, detail = "") => { if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`); };

const src = readScore(fs.readFileSync(new URL("./fixtures/aba_dc.mxl", import.meta.url)));
const notesOf = (code, i) => [40 + code, 55 + ((code * 5) % 12), 67 + ((code * 3) % 11), 80 + (code % 7)].map((midi, q) =>
  ({ midi, start: q, length: 1, measure: i, part: 0, staff: midi < 60 ? 2 : 1 }));
const codes = [];
for (let i = 0; i < 36; i++) codes.push(i < 12 ? i : i < 24 ? 20 + i - 12 : i - 24);
const measures = codes.map((c, i) => ({ ...src.measures[0], number: String(i + 1), page: 1 + Math.floor(i / 12), system: 1 + Math.floor((i % 12) / 4),
  forward: false, backward: false, ending: null, dacapo: false, alFine: false, fine: false, finalBar: i === 35, doubleBar: false, words: [],
  quarters: 4, notes: notesOf(c, i) }));
const score = { ...src, measures, pages: 3 };
const RATE = 22050;
const sec = scoreSection(score, { sampleRate: RATE, leadBeats: 1 });
const lesson = { version: 2, sections: [sec] };

// the live performance: bars 13-36 (pages 2 and 3) at 1.1x, after a second of room noise
const order = playOrder(score), from = 12;
const tl = timeline(score, order, 90, 1.1);
const t0 = tl.starts[from];
const notes = tl.notes.filter((n) => n.played >= from).map((n) => ({ ...n, t0: n.t0 - t0, t1: n.t1 - t0 }));
const audio = synthesize(notes, RATE);
const lead = RATE, all = new Float32Array(lead + audio.length);
all.set(audio, lead);
let seed = 7;
for (let i = 0; i < all.length; i++) { seed = (seed * 1103515245 + 12345) >>> 0; all[i] += ((seed / 4294967296) - 0.5) * 0.0006; }
const frames = [];
const fx = new FeatureExtractor(RATE, (f) => frames.push(f));
for (let i = 0; i < all.length; i += 2048) fx.push(all.subarray(i, i + 2048));
// the bar being played at time t (played-order index -> measure)
const barAt = (t) => { const x = t - 1 + t0; let k = from; while (k + 1 < tl.starts.length && tl.starts[k + 1] <= x) k++; return order[k]; };

const settings = { ...FOLLOW_SETTINGS };
function run(withShadow, opts = {}) {
  const fol = new Follower(lesson, { page: 2, settings });
  const sh = withShadow ? new OneShadow(fol, 2, opts.shadow || {}) : null;
  if (opts.sabotage) sh.one.update = () => { throw new Error("broken on purpose"); };
  const pos = [], seen = [];
  for (const f of frames) {
    fol.push(f);
    pos.push(fol.position);
    if (sh && f.time > 4) { let c = null; try { c = sh.current(f.time); } catch { c = "threw"; } seen.push({ t: f.time, c }); }
  }
  return { fol, sh, pos, seen };
}

const alone = run(false), both = run(true);
check("the follower does exactly the same with the shadow beside it", alone.pos.length === both.pos.length && alone.pos.every((p, i) => p === both.pos[i]),
  `first difference at frame ${alone.pos.findIndex((p, i) => p !== both.pos[i])}`);
const judged = both.seen.filter((s) => s.c && s.c !== "threw");
check("the shadow has a place for most of the performance", judged.length > 0.8 * both.seen.length, `${judged.length} of ${both.seen.length}`);
const pageOf = (m) => 1 + Math.floor(m / 12);
const rightPage = judged.filter((s) => s.c.page === pageOf(barAt(s.t))).length / judged.length;
const nearBar = judged.filter((s) => s.c.measure >= 0 && Math.abs(s.c.measure - barAt(s.t)) <= 1).length / judged.length;
check("on the right page (page 2, then page 3, not its copy page 1) at least 90% of the time", rightPage >= 0.9, (100 * rightPage).toFixed(1) + "%");
check("within a bar of the bar played at least 80% of the time", nearBar >= 0.8, (100 * nearBar).toFixed(1) + "%");
const last = judged[judged.length - 1].c;
check("it ends on page 3", last.page === 3, JSON.stringify(last));

// the nudge toward the follower's bar: off, the shadow still runs; on, the beliefs hold more near the follower's bar
{
  const off = run(true, { shadow: { hint: 0 } });
  check("with the nudge off the follower is the same too", alone.pos.every((p, i) => p === off.pos[i]));
  const fol = new Follower(lesson, { page: 2, settings });
  const sh = new OneShadow(fol, 2, { hint: 3 });
  for (const f of frames.slice(0, 400)) fol.push(f);
  const bar = fol.status === "following" && !fol.unsure ? fol.lesson.measure[fol.position] : -1;
  let near = 0; for (let c = 0; c < sh.one.M; c++) { const m = fol.lesson.measure[fol.searcher.endFrame[c]]; if (m >= 0 && Math.abs(m - bar) <= 1) near += sh.one.pm[c]; }
  check("with the nudge on and the follower sure, most of the sharp belief is within a bar of its bar", bar >= 0 && near > 0.5, `bar ${bar}, mass ${near.toFixed(2)}`);
}

// the page hint: while the follower is not sure, the places on its page get pageHint times the belief
{
  const off = run(true, { shadow: { pageHint: 0 } });
  check("with the page hint off the follower is the same too", alone.pos.every((p, i) => p === off.pos[i]));
  const fol = new Follower(lesson, { page: 2, settings });
  const sh = new OneShadow(fol, 2, { hint: 0, pageHint: 5 });
  const B = sh.one, before = B.pageMass().get(2) || 0;
  const real = sh.fol; sh.fol = { status: "following", unsure: true, page: 2 }; // the follower as it would be, unsure on page 2
  const pg = sh.hintPage();
  const moved = sh.nudgePage(B, pg), after = B.pageMass().get(2) || 0;
  check("while the follower is unsure, the page hint names its page and raises that page's share", pg === 2 && moved && (after > before || before > 0.999), `page ${pg}, ${before.toFixed(3)} -> ${after.toFixed(3)}`);
  sh.fol = { status: "following", unsure: false, page: 2 };
  const quiet = sh.hintPage(); sh.fol = real;
  check("... and stays quiet while the follower is sure (the bar hint takes over)", quiet === -1);
}

// an error inside the shadow switches it off and leaves the follower alone
const bad = run(true, { sabotage: true });
check("a shadow that throws: the follower still does exactly the same", alone.pos.every((p, i) => p === bad.pos[i]));
check("... and the shadow says so when asked (the app logs it and stops asking)", bad.seen.length > 0 && bad.seen.every((s) => s.c === "threw"));

// a page flip by the pianist reaches the shadow
{
  const fol = new Follower(lesson, { page: 1, settings });
  const sh = new OneShadow(fol, 1);
  for (const f of frames.slice(0, 200)) fol.push(f);
  fol.pianistTurned(3);
  check("a page flip reaches the shadow (it shows page 3 at once)", sh.shown && sh.shown.page === 3, JSON.stringify(sh.shown));
  check("... noted after the last frame heard", sh.flipT > fol.lastTime);
}

// far copies: none at the shipped distance (120 bars) in a 36-bar piece; page 3's bars linked to page 1's at 20
{
  const fol = new Follower(lesson, { page: 1, settings });
  const a = new OneShadow(fol, 1), g = a.copyGroups();
  check("shipped settings: copyMin 120, agree 0.1, agMin 4, hint 3, pageHint 5", ONE_SHADOW.copyMin === 120 && ONE_SHADOW.agree === 0.1 && ONE_SHADOW.agMin === 4 && ONE_SHADOW.hint === 3 && ONE_SHADOW.pageHint === 5);
  check("no far copies 120 bars apart in a 36-bar piece", !g.t && !g.f);
  const fol2 = new Follower(lesson, { page: 1, settings });
  const b = new OneShadow(fol2, 1, { copyMin: 20 }), g2 = b.copyGroups();
  check("at 20 bars apart, bar 1 is linked to bar 25 (its copy on page 3)", !!(g2.t && g2.t[0] && g2.t[0].includes(24)), JSON.stringify(g2.t && g2.t[0]));
  check("bar 1 has a copy on page 3 for the bar guard", !!(b.bars.get(0) && b.bars.get(0).has(3)));
}

// the tape keeps what the shadow would show
{
  const tape = new SessionTape({ piece: "x" });
  tape.sample(1, { page: 2, bar: 13, status: "following", pos: 10, played: 13, one: { page: 2, measure: 14 } });
  tape.sample(1.1, { page: 2, bar: 13, status: "following", pos: 15, played: 13 });
  check("the tape keeps onePage and oneBar (0 and -1 when the shadow isn't running)",
    JSON.stringify(tape.cols.onePage) === "[2,0]" && JSON.stringify(tape.cols.oneBar) === "[14,-1]", JSON.stringify([tape.cols.onePage, tape.cols.oneBar]));
}

console.log(fails ? `${fails} failed` : "all passed");
process.exit(fails ? 1 : 0);
