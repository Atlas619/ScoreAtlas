// Trying other tempos (engine/tempo.js tryTempos, 1.2.5): a session that taught no tempo is followed again at other
// tempos, and the one whose replay measures most wins. Uses the Warm-ups played at 3 times the written tempo, which the
// sheet music made at the written tempo can't follow well enough to measure:
//   node tools/synth_wav.mjs samples/warm-ups.musicxml tests/output/scores/warmups_3x.wav 100 3
//   node tests/tempo-tries.js
import fs from "node:fs";
import { featuresOf } from "./engine-eval.js";
import { readScore } from "../engine/score.js";
import { scoreSection, SCORE_SETTINGS } from "../engine/scorelesson.js";
import { Follower, FOLLOW_SETTINGS } from "../engine/follower.js";
import { playedPace, nextScale, tryTempos, TEMPO_TRIES, TEMPO_SETTINGS } from "../engine/tempo.js";

const results = [];
const check = (name, ok, extra = "") => results.push(`${ok ? "PASS" : "FAIL"}  ${name}${extra !== "" ? "  (" + extra + ")" : ""}`);

const score = readScore(fs.readFileSync("samples/warm-ups.musicxml", "utf8"));
const sections = new Map();
const makeSection = (scale) => {
  if (!sections.has(scale)) sections.set(scale, scoreSection(score, scale === 1 ? SCORE_SETTINGS : { ...SCORE_SETTINGS, tempoScale: scale }));
  return sections.get(scale);
};
const makeFollower = (sec) => new Follower({ version: 2, sections: [sec] }, { page: 1, settings: FOLLOW_SETTINGS });
// a session's log as the app keeps it (engine/practice.js): time, 12 chroma and 12 onset numbers a frame, music, flags
function logOf(frames) {
  const n = frames.length, L = { n, time: new Float64Array(n), chroma: new Float32Array(n * 12), onset: new Float32Array(n * 12), sound: new Uint8Array(n), flag: new Uint8Array(n) };
  frames.forEach((f, i) => { L.time[i] = f.time; L.chroma.set(f.chroma, i * 12); L.onset.set(f.onset, i * 12); L.sound[i] = f.sounding ? 1 : 0; L.flag[i] = f.speech ? 1 : 0; });
  return L;
}
// the session as it happened: followed with the sheet music at the written tempo
function paceAt(L, scale) {
  const r = tryTempos(L, makeSection, makeFollower, { ...TEMPO_TRIES, scales: [scale] });
  return r.tries[0];
}

const fast = "tests/output/scores/warmups_3x.wav";
if (!fs.existsSync(fast)) { console.log(`missing ${fast}: node tools/synth_wav.mjs samples/warm-ups.musicxml ${fast} 100 3`); process.exit(1); }
const L = logOf(featuresOf(fast));

// 1. the premise: at the written tempo this session measures nothing (the app would learn no tempo from it)
const at1 = paceAt(L, 1);
check("played 3x, followed at the written tempo: no tempo measured", at1.pace === null, JSON.stringify(at1));
// 2. the tries find the pianist's tempo
const t0 = Date.now();
const r = tryTempos(L, makeSection, makeFollower);
check("tries find about 3 times the written tempo", r.best && Math.abs(r.best.ratio - 3) < 0.3, JSON.stringify(r));
check("every scale tried, in order", r.tries.map((x) => x.scale).join(",") === TEMPO_TRIES.scales.join(","));
// 3. what the app then does with it: the sheet music made again at about 3x
const next = r.best ? nextScale(1, [r.best.ratio]) : 1;
check("the sheet music would be made again at about 3x", Math.abs(next - 3) < 0.3, next);
// 4. a session that does teach a tempo: the Warm-ups at the written tempo measure at scale 1 (the app never tries)
const play = "tests/output/scores/warmups_play.wav";
if (fs.existsSync(play)) {
  const P = logOf(featuresOf(play));
  const p1 = paceAt(P, 1);
  check("played as written: a tempo is measured at scale 1", p1.pace !== null && Math.abs(p1.pace - 1) < 0.2, JSON.stringify(p1));
}
// 5. nothing to find: an empty log, and a minute of noise
check("an empty log finds nothing", tryTempos({ n: 0, time: new Float64Array(0) }, makeSection, makeFollower).best === null);
{
  const n = 60 * 50, N = { n, time: new Float64Array(n), chroma: new Float32Array(n * 12), onset: new Float32Array(n * 12), sound: new Uint8Array(n).fill(1), flag: new Uint8Array(n) };
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < n; i++) { N.time[i] = i / 50; for (let k = 0; k < 12; k++) { N.chroma[i * 12 + k] = rnd(); N.onset[i * 12 + k] = rnd() < 0.05 ? 1 : 0; } }
  const z = tryTempos(N, makeSection, makeFollower);
  check("a minute of noise finds no tempo", z.best === null, JSON.stringify(z.tries));
}
// 6. only the last minutes are replayed: with 15 s, fewer stretches (or none) are measured
const short = tryTempos(L, makeSection, makeFollower, { ...TEMPO_TRIES, maxSeconds: 15 });
check("only the last maxSeconds are replayed", !short.best || short.best.windows < r.best.windows, JSON.stringify(short.best));
// 7. speech-flagged frames are left out: all flagged, nothing is followed
{
  const F = { ...L, flag: new Uint8Array(L.n).fill(1) };
  const f = tryTempos(F, makeSection, makeFollower, { ...TEMPO_TRIES, scales: [2] });
  check("frames flagged as speech are left out", f.best === null, JSON.stringify(f.tries));
}

// 8. the agreement rule (1.2.5.1): when no try passes the share guard (here made impossible), measures taken without
// it still give the tempo when two or more agree; with the rule off, nothing
{
  const strict = { ...TEMPO_SETTINGS, minShare: 2 };
  const a = tryTempos(L, makeSection, makeFollower, TEMPO_TRIES, strict);
  check("no try passes the guard, agreeing measures find about 3x", a.best && a.best.scale === "agree" && Math.abs(a.best.ratio - 3) < 0.35, JSON.stringify(a.best));
  const own = tryTempos(L, makeSection, makeFollower, TEMPO_TRIES, strict, { windows: 1000, ratio: 1 });
  check("a session measure that disagrees with the tries doesn't win alone", own.best && Math.abs(own.best.ratio - 3) < 0.35, JSON.stringify(own.best));
  const off = tryTempos(L, makeSection, makeFollower, { ...TEMPO_TRIES, agree: null }, strict);
  check("with the rule off, nothing", off.best === null, JSON.stringify(off.best));
}

console.log(results.join("\n"));
console.log(`tries took ${((Date.now() - t0) / 1000).toFixed(1)} s for ${(L.n / 50).toFixed(0)} s of playing`);
const failed = results.filter((x) => x.startsWith("FAIL")).length;
console.log(failed ? `${failed} FAILED` : `all ${results.length} passed`);
process.exit(failed ? 1 : 0);
