// The pianist's tempo learned from playing (engine/tempo.js, 1.2.3): their pace against the reference from where the
// follower was sure of the place, the scale the sheet music is made at, and the timeline/section at that scale.
//   node tests/tempo-unit.js
import { playedPace, nextScale, agreeingPace, TEMPO_SETTINGS, TEMPO_TRIES } from "../engine/tempo.js";
import { timeline, playOrder } from "../engine/score.js";
import { scoreSection, SCORE_SETTINGS } from "../engine/scorelesson.js";

const results = [];
const check = (name, ok, extra = "") => results.push(`${ok ? "PASS" : "FAIL"}  ${name}${extra !== "" ? "  (" + extra + ")" : ""}`);
const R = 50; // frames a second

// a made-up log: one entry per live frame; pos(t) the follower's lesson frame, -1 when not sure
function log(seconds, pos) {
  const n = Math.round(seconds * R), time = new Float64Array(n), p = new Int32Array(n);
  for (let i = 0; i < n; i++) { time[i] = i / R; p[i] = pos(i / R); }
  return { time, pos: p, n };
}

// 1. steady following at twice the reference's pace
let L = log(60, (t) => Math.round(100 + 2 * R * t));
let r = playedPace(L.time, L.pos, L.n, R);
check("twice the reference's pace reads as 2", r && Math.abs(r.ratio - 2) < 0.02, JSON.stringify(r));
// 2. slower than the reference
L = log(60, (t) => Math.round(100 + 0.6 * R * t));
r = playedPace(L.time, L.pos, L.n, R);
check("0.6 of the pace reads as 0.6", r && Math.abs(r.ratio - 0.6) < 0.02, JSON.stringify(r));
// 3. unsure moments and jumps aren't counted: a stretch at 2x, then unsure, then jumping around
L = log(90, (t) => (t < 40 ? Math.round(2 * R * t) : t < 50 ? -1 : Math.round(((t * 7) % 13) * 400)));
r = playedPace(L.time, L.pos, L.n, R);
check("unsure moments and jumps are left out", r && Math.abs(r.ratio - 2) < 0.05, JSON.stringify(r));
// 3b. a follower that creeps at 1.1x and catches up with a jump every 2.5 s (a reference much slower than the playing)
L = log(90, (t) => { const k = Math.floor(t / 2.5); return Math.round(R * (2.2 * 2.5 * k + 1.1 * (t - 2.5 * k))); });
r = playedPace(L.time, L.pos, L.n, R);
check("catch-up jumps count: 2.2", r && Math.abs(r.ratio - 2.2) < 0.15, JSON.stringify(r));
// 4. standing still (a held chord, a pause) isn't a pace
L = log(60, () => 500);
check("standing still gives no pace", playedPace(L.time, L.pos, L.n, R) === null);
// 5. too little steady following
L = log(12, (t) => Math.round(2 * R * t));
check("a few seconds are not enough", playedPace(L.time, L.pos, L.n, R) === null);
// 6. only frames the caller counts (e.g. sheet music, not a taught section)
L = log(60, (t) => Math.round(2 * R * t));
r = playedPace(L.time, L.pos, L.n, R, (j) => j < 0);
check("frames the caller leaves out are not counted", r === null);
// 7. a whole practice session with stops and restarts: the pace while playing
L = log(240, (t) => { const k = Math.floor(t / 30), s = t - 30 * k; return s < 4 ? -1 : Math.round(3000 * (k % 3) + 1.8 * R * (s - 4)); });
r = playedPace(L.time, L.pos, L.n, R);
check("restarts every 30 s: the pace while playing", r && Math.abs(r.ratio - 1.8) < 0.05, JSON.stringify(r));

// the scale the sheet music is made at, from the measured pace of the last sessions (pace x the scale then)
// 8. a session the follower was mostly lost in: what it was sure of (here 20 s of 3 minutes) may be the wrong place
L = log(180, (t) => (t >= 60 && t < 80 ? Math.round(0.35 * R * t) : -1));
check("mostly lost: no pace (under a quarter of the session)", playedPace(L.time, L.pos, L.n, R) === null);
L = log(180, (t) => (t >= 60 && t < 120 ? Math.round(2 * R * t) : -1));
r = playedPace(L.time, L.pos, L.n, R);
check("a third of the session followed: its pace, and the share", r && Math.abs(r.ratio - 2) < 0.02 && r.share >= 0.25 && r.share < 0.4, JSON.stringify(r));
check("first session at 2x: made at 2", nextScale(1, [2]) === 2);
check("within 25% of the scale now: kept", nextScale(2, [2.2, 2.1]) === 2 && nextScale(1, [1.2]) === 1 && nextScale(1, [0.85]) === 1);
check("the median of the last sessions", nextScale(1, [2, 1.9, 2.4, 0.7, 2.1]) === 2);
check("only the last few sessions count", nextScale(1, [3, 3, 3, 1.6, 1.6, 1.6, 1.6, 1.6]) === 1.6, TEMPO_SETTINGS.keep);
check("kept within 0.5-3", nextScale(1, [5]) === 3 && nextScale(1, [0.2]) === 0.5);
check("no sessions: unchanged", nextScale(1.5, []) === 1.5);

// timeline and sections at a scale
const score = {
  measures: Array.from({ length: 8 }, (_, i) => ({ number: String(i + 1), page: 1, system: 1, quarters: 4, tempo: i === 0 ? 0 : 0,
    notes: [0, 1, 2, 3].map((b) => ({ midi: 60 + ((i * 2 + b) % 12), start: b, length: 1, part: 0, staff: 1 })) })),
  parts: [{ name: "Piano", staves: 1, notes: 32 }],
};
const order = playOrder(score);
const t1 = timeline(score, order), t2 = timeline(score, order, 90, 2);
check("timeline at scale 2: half the time", Math.abs(t2.starts[order.length] - t1.starts[order.length] / 2) < 1e-9, `${t1.starts[order.length]} ${t2.starts[order.length]}`);
check("timeline at scale 2: the tempo is doubled", t2.tempoAt(3) === 2 * t1.tempoAt(3) && t1.tempoAt(3) === 90);
const s1 = scoreSection(score, SCORE_SETTINGS), s2 = scoreSection(score, { ...SCORE_SETTINGS, tempoScale: 2 });
const lead = 1.5 * R;
check("a section at scale 2 is half as long (after the lead-in)", Math.abs((s2.length - lead) / (s1.length - lead) - 0.5) < 0.03, `${s1.length} ${s2.length}`);
check("the section says its scale", s2.tempoScale === 2 && !s1.tempoScale);
check("its written notes are timed at that scale", s2.written && s1.written && Math.abs(s2.written.t[5] - s1.written.t[5] / 2) < 1e-6);

// the agreement rule (1.2.5.1): measures taken without the share guard count when two or more agree
{
  const A = TEMPO_TRIES.agree;
  let g = agreeingPace([{ windows: 45, ratio: 1.39 }, { windows: 56, ratio: 1.56 }, { windows: 52, ratio: 1.57 }], A);
  check("two or more measures within 15% agree: their window-weighted mean", g && g.n >= 2 && g.ratio > 1.45 && g.ratio < 1.6, JSON.stringify(g));
  g = agreeingPace([{ windows: 40, ratio: 1 }, { windows: 40, ratio: 2 }, { windows: 40, ratio: 3 }], A);
  check("measures that all disagree: none", g === null, JSON.stringify(g));
  g = agreeingPace([{ windows: 60, ratio: 2 }], A);
  check("one measure alone: none", g === null, JSON.stringify(g));
  g = agreeingPace([{ windows: 4, ratio: 2 }, { windows: 4, ratio: 2.05 }, { windows: 30, ratio: 1 }], A);
  check("measures under minWindows don't count", g === null, JSON.stringify(g));
  g = agreeingPace([{ windows: 10, ratio: 1 }, { windows: 10, ratio: 1.05 }, { windows: 40, ratio: 2 }, { windows: 40, ratio: 2.1 }], A);
  check("the agreeing group with the most windows wins", g && Math.abs(g.ratio - 2.05) < 0.01 && g.windows === 80, JSON.stringify(g));
  g = agreeingPace([null, { windows: 20, ratio: 2 }, { windows: 20, ratio: 2.2 }], A);
  check("a missing measure is skipped", g && Math.abs(g.ratio - 2.1) < 0.01, JSON.stringify(g));
  check("off (null): none", agreeingPace([{ windows: 50, ratio: 2 }, { windows: 50, ratio: 2 }], null) === null);
}

console.log(results.join("\n"));
process.exit(results.some((x) => x.startsWith("FAIL")) ? 1 : 0);
