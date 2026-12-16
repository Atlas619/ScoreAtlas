// Two following rules (1.2.2): a search that starts at a restart begins at a bar's start (barStartCost), and the notes
// heard vouch for where the follower is (notes.vouch). node tests/follow-rules-unit.js
import fs from "node:fs";
import { readScore } from "../engine/score.js";
import { scoreSection } from "../engine/scorelesson.js";
import { Searcher } from "../engine/search.js";
import { Follower, FOLLOW_SETTINGS, flatten } from "../engine/follower.js";
import { FRAME_RATE } from "../engine/features.js";

let fails = 0;
const check = (name, ok, detail = "") => { if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`); };

const score = readScore(fs.readFileSync(new URL("./fixtures/aba_dc.mxl", import.meta.url)));
const flat = flatten({ version: 2, sections: [scoreSection(score, { sampleRate: 22050, leadBeats: 1 })] });
const base = { ...FOLLOW_SETTINGS, ...FOLLOW_SETTINGS.score };
const firstFrame = (p) => flat.played.indexOf(p);
// live-like frames copied from the lesson
const frameAt = (f) => ({ chroma: flat.chroma.subarray(f * 12, f * 12 + 12), onset: flat.onset.subarray(f * 12, f * 12 + 12), sounding: !!flat.sound[f] });
const query = (f0, seconds = 2.5) => Array.from({ length: Math.round(seconds * FRAME_RATE) }, (_, i) => frameAt(f0 + i));

// barStartCost
{
  // (the piece-start bonus, on since 1.2.4, also changes fromStart searches: kept out of these checks)
  const off = new Searcher(flat, { ...base, barStartCost: 0, pieceStartBonus: 0 });
  const on = new Searcher(flat, { ...base, barStartCost: 0.15, pieceStartBonus: 0 });
  check("bar starts are known", !!on.barStart && on.barStart.some((x) => x) && on.barStart.some((x) => !x));
  check("off: no bar starts kept", off.barStart === null);
  const q = query(firstFrame(9));
  const a = off.search(q), b = off.search(q, { fromStart: true });
  check("off: fromStart changes nothing", a.row.every((x, j) => x === b.row[j]));
  const c = on.search(q), d = on.search(q, { fromStart: true });
  check("on: without fromStart the same as off", a.row.every((x, j) => Math.abs(x - c.row[j]) < 1e-12));
  const end = firstFrame(9) + q.length - 1, best = d.candidates[0];
  // (the A A B A piece repeats: the same notes elsewhere fit as well)
  const fits = (res, f) => Math.abs(flat.measure[res.candidates[0].frame] - flat.measure[f]) <= 1;
  check("on: a query from a bar's start still finds its bar (or a copy)", fits(d, end), `${best.frame} vs ${end}`);
  check("on: costs never go down", d.row.every((x, j) => x >= c.row[j] - 1e-12));
  // a query starting mid-bar: the best path's start is charged, the place found stays the same
  const mid = Math.round((firstFrame(9) + firstFrame(10)) / 2), qm = query(mid);
  const e = on.search(qm), f = on.search(qm, { fromStart: true });
  const endm = mid + qm.length - 1;
  check("on: mid-bar query costs more from the start", f.candidates[0].cost > e.candidates[0].cost);
  check("on: mid-bar query still finds its bar (or a copy)", fits(f, endm), `${f.candidates[0].frame} vs ${endm}`);
}

// pieceStartBonus (1.2.4): after a restart, matches whose path begins at the piece's first bar cost (1 - bonus) as much
{
  const off = new Searcher(flat, { ...base, barStartCost: 0, pieceStartBonus: 0 });
  const on = new Searcher(flat, { ...base, barStartCost: 0, pieceStartBonus: 0.3 });
  check("shipped default: piece start 0.3", FOLLOW_SETTINGS.pieceStartBonus === 0.3, `${FOLLOW_SETTINGS.pieceStartBonus}`);
  const q = query(firstFrame(0) + 25);
  const a = off.search(q, { fromStart: true }), b = on.search(q), c = on.search(q, { fromStart: true });
  check("on: without a restart nothing changes", a.row.every((x, j) => Math.abs(x - b.row[j]) < 1e-12));
  check("on: after a restart costs never go up", c.row.every((x, j) => x <= a.row[j] + 1e-12));
  check("on: some costs go down by 30%", c.row.some((x, j) => Math.abs(x - 0.7 * a.row[j]) < 1e-9 && a.row[j] > 0));
  const bar = (res) => flat.measure[res.candidates[0].frame];
  check("on: a restart at the top is found at the top", bar(c) === flat.measure[firstFrame(0) + 24] || Math.abs(bar(c) - flat.measure[firstFrame(0) + 24]) <= 1, `${bar(c)}`);
  // a restart in the middle of the piece still lands there
  const qm = query(firstFrame(9)), d = on.search(qm, { fromStart: true });
  check("on: a restart elsewhere still lands in its bar (or a copy)", Math.abs(flat.measure[d.candidates[0].frame] - flat.measure[firstFrame(9) + qm.length - 1]) <= 1 || flat.measure[d.candidates[0].frame] % 8 === flat.measure[firstFrame(9) + qm.length - 1] % 8, `${flat.measure[d.candidates[0].frame]}`);
}

// notes.vouch
{
  const N = { ...FOLLOW_SETTINGS.notes, vouch: 0.5, vouchAfter: 2.5, vouchFresh: 2.5, fitCost: 0.5 };
  const S = FRAME_RATE;
  const vouch = (over) => Follower.prototype.notesVouch.call({ cfg: { notes: N }, lastRestart: 0, clock: 20 * S, noteHere: { clock: 19 * S, mass: 0.8, cost: 0.2 }, ...over });
  check("vouches: fresh, sure, fitting", vouch({}) === true);
  check("not when off", Follower.prototype.notesVouch.call({ cfg: { notes: { ...N, vouch: 0 } }, lastRestart: 0, clock: 20 * S, noteHere: { clock: 19 * S, mass: 0.8, cost: 0.2 } }) === false);
  check("not without a look", vouch({ noteHere: null }) === false);
  check("not when the look is old", vouch({ noteHere: { clock: 17 * S, mass: 0.8, cost: 0.2 } }) === false);
  check("not when the belief is split", vouch({ noteHere: { clock: 19 * S, mass: 0.3, cost: 0.2 } }) === false);
  check("not when the notes fit badly", vouch({ noteHere: { clock: 19 * S, mass: 0.8, cost: 0.7 } }) === false);
  // the shipped default (App Store 1.1): a look with a third of the belief here vouches, a quarter doesn't
  const shipped = (mass) => Follower.prototype.notesVouch.call({ cfg: { notes: FOLLOW_SETTINGS.notes }, lastRestart: 0, clock: 20 * S, noteHere: { clock: 19 * S, mass, cost: 0.2 } });
  check("shipped: a third of the belief vouches", shipped(0.35) === true);
  check("shipped: a quarter doesn't", shipped(0.25) === false);
  check("not from notes heard before a restart", vouch({ lastRestart: 18 * S }) === false);
  check("again 2.5 s after a restart", vouch({ lastRestart: 16 * S }) === true);
  check("shipped default: on at 0.3 (App Store 1.1)", FOLLOW_SETTINGS.notes.vouch === 0.3, `${FOLLOW_SETTINGS.notes.vouch}`);
}

console.log(fails ? `${fails} FAILED` : "all passed");
process.exit(fails ? 1 : 0);
