// A piano that isn't at A440 (engine/features.js, learnTuning): the same music, played on a piano some cents off, has to
// give the same note names (not quite the same figures: the lowest notes are narrower than a step of the analysis; what
// counts is the following: docs/history.md); a piano in tune must not be touched at all.
//   node tests/tuning-unit.js
import { synthesize } from "../engine/synth.js";
import { FeatureExtractor } from "../engine/features.js";

let fails = 0;
const check = (name, ok, extra = "") => { if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? `  (${extra})` : ""}`); };
const RATE = 22050, CHORDS = [[48, 64, 67, 72], [45, 60, 64, 69], [41, 57, 60, 65], [43, 59, 62, 67], [44, 60, 63, 68], [46, 58, 61, 65]];
const notes = Array.from({ length: 24 }, (_, i) => CHORDS[i % 6].map((midi, k) => ({ midi, t0: 1.5 + i * 0.5 + k * 0.03, t1: 1.98 + i * 0.5 }))).flat();
// the sound made at another rate and heard at RATE is lower or higher, and a little longer or shorter
function hear(cents, cfg) {
  const x = synthesize(notes, RATE * 2 ** (-cents / 1200)), frames = [];
  let seed = 1;
  for (let i = 0; i < x.length; i++) { seed = (seed * 1103515245 + 12345) >>> 0; x[i] += (seed / 4294967296 - 0.5) * 0.0006; }
  const fx = new FeatureExtractor(RATE, (f) => frames.push(f), cfg), told = [];
  for (let i = 0; i < x.length; i += 2048) { fx.push(x.subarray(i, i + 2048)); if (told[told.length - 1] !== fx.tuning) told.push(fx.tuning); }
  return { frames, told, speed: 2 ** (cents / 1200) };
}
const flat = hear(0);
// how alike the note names are, once it has had four seconds of music (1: the same)
const alike = (h) => { let s = 0, n = 0; for (const f of flat.frames) { if (f.time < 5.5 || !f.sounding) continue; const g = h.frames[Math.round((f.time / h.speed - h.frames[0].time) * 50)]; if (!g) continue; let d = 0; for (let q = 0; q < 12; q++) d += f.chroma[q] * g.chroma[q]; s += d; n++; } return s / n; };
for (const c of [0, 10, -12]) { const h = hear(c); check(`${c} cents off: left as it is`, h.told.length === 1 && h.told[0] === 0, h.told.map((x) => x.toFixed(0)).join(", ")); }
for (const c of [-25, 25, -50]) {
  const h = hear(c), end = h.told[h.told.length - 1], a = alike(h), before = alike(hear(c, { ...FEATURE_CFG(), tuneFrom: 0 }));
  check(`${c} cents off: found`, Math.abs(end - c) < 6, `${end.toFixed(0)} cents`);
  check(`${c} cents off: the same note names`, a > 0.95 && (c > -50 || a > before + 0.04), `${a.toFixed(3)}, without it ${before.toFixed(3)}`);
}
{ const { told } = hear(37); check("37 cents sharp: no jumps by a semitone on the way", told.slice(2).every((x, i) => Math.abs(x - told[i + 1]) < 50), told.map((x) => x.toFixed(0)).join(", ")); }
{ // the average going to and fro over the edge (35 cents sharp)
  const fx = new FeatureExtractor(RATE, () => {}), told = new Set();
  for (let i = 0; i < 6000; i++) { const c = 35 + 6 * Math.sin(i / 700); fx.peakX = Math.cos((c * Math.PI) / 50); fx.peakY = Math.sin((c * Math.PI) / 50); fx.learnTuning(); if (i > 80) told.add(Math.sign(fx.tuning)); }
  check("about 35 cents sharp: it stays with what it took it for", told.size === 1, [...told].join(", "));
}
function FEATURE_CFG() { return new FeatureExtractor(RATE, () => {}).cfg; }
process.exit(fails ? 1 : 0);
