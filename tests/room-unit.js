// A room with a steady noise (a fan, the mains' hum): the playing is still heard as music, the empty room never is.
//   node tests/room-unit.js
import { FeatureExtractor } from "../engine/features.js";

let failed = 0;
const check = (name, ok, more = "") => { if (!ok) failed++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${more ? `  (${more})` : ""}`); };
const RATE = 22050, SECONDS = 40, FROM = 5; // five seconds of the empty room, then chords from loud to soft
let seed = 7;
const rnd = () => 2 * ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) - 1;
const piano = new Float32Array(SECONDS * RATE), hz = (m) => 440 * 2 ** ((m - 69) / 12);
for (let c = 0; FROM + c < SECONDS; c++) {
  const loud = 0.1 * 10 ** (-(c % 7) / 5); // 24 dB from the loudest to the softest
  for (const m of [48 + (c * 5) % 12, 64 + (c * 7) % 12, 67 + (c * 3) % 12, 76 + (c * 4) % 12]) {
    for (let h = 1; h < 6; h++) for (let i = 0; i < RATE; i++) piano[(FROM + c) * RATE + i] += (loud / h ** 1.5) * Math.sin(2 * Math.PI * hz(m) * h * i / RATE) * Math.exp(-2 * i / RATE) * Math.min(1, i / 100);
  }
}
const power = (x) => x.reduce((a, v) => a + v * v, 0) / x.length;
const withRoom = (noise, below) => { const y = Float32Array.from(piano, (_, i) => noise(i)), g = Math.sqrt(power(piano) / power(y)) * 10 ** (-below / 20); return piano.map((v, i) => v + g * y[i]); };
const hear = (x) => { const F = [], fx = new FeatureExtractor(RATE, (f) => F.push({ t: f.time, on: f.sounding, c: f.chroma })); fx.push(x); return F; };
let brown = 0;
const fan = () => (brown = 0.985 * brown + rnd()), hum = (i) => [1, 0.7, 0.5, 0.35, 0.2, 0.15].reduce((a, w, h) => a + w * Math.sin(2 * Math.PI * 60 * (h + 1) * i / RATE), 0);
const still = hear(withRoom(rnd, 70)).filter((f) => f.t >= FROM);
for (const [name, noise, below] of [["a fan 10 dB below the playing", fan, 10], ["a fan as loud as the playing", fan, 0], ["the mains' hum 5 dB below the playing", hum, 5]]) {
  const F = hear(withRoom(noise, below)), P = F.filter((f) => f.t >= FROM);
  let on = 0, heard = 0, same = 0;
  P.forEach((f, i) => { const a = still[i]; if (!a?.on) return; on++; if (!f.on) return; heard++; same += f.c.reduce((s, v, k) => s + v * a.c[k], 0); });
  check(`${name}: the playing is heard`, heard > 0.65 * on, `${(100 * heard / on).toFixed(0)}% of it`);
  check(`${name}: with the right notes`, same > 0.9 * heard, `${(100 * same / heard).toFixed(0)}% alike`);
  check(`${name}: the empty room isn't music`, !F.some((f) => f.t > 1 && f.t < FROM - 0.2 && f.on));
}
// (one moment in 30 seconds stood out by chance, and in a pause that turned a page)
const hiss = hear(Float32Array.from({ length: 600 * RATE }, () => 0.004 * rnd())).filter((f) => f.on).length;
check("ten minutes of a room's hiss: never taken for music", !hiss, `${hiss} moments`);
// A loud chord, and a tenth of a second later the same one 20 dB softer (the loud one was still in the average the room is learned from: the soft one was silence for more than a second)
const chord = (x, at, notes, loud, long) => { for (const m of notes) for (let h = 1; h < 6; h++) for (let i = 0; i < long * RATE; i++) x[Math.round(at * RATE) + i] += (loud / h ** 1.5) * Math.sin(2 * Math.PI * hz(m) * h * i / RATE) * Math.exp(-2 * i / RATE) * Math.min(1, i / 60, (long * RATE - i) / 800); };
const share = (F, from, to) => { let on = 0, n = 0; for (const f of F) { const t = f.t % 4; if (f.t > 4 && t > from && t < to) { n++; on += f.on; } } return on / n; };
const echo = Float32Array.from({ length: 64 * RATE }, () => 0.0005 * rnd()), late = Float32Array.from({ length: 64 * RATE }, fan), g = 0.02 / Math.sqrt(power(late));
for (let i = 0; i < late.length; i++) late[i] *= g;
for (let k = 1; k < 16; k++) { const N = [55 + (k * 5) % 24, 67 + (k * 7) % 24]; chord(echo, 4 * k, N, 0.2, 0.5); chord(echo, 4 * k + 0.6, N, 0.02, 1.2); chord(late, 4 * k, N, 0.014, 1.2); }
const E = hear(echo), soft = share(E, 0.8, 1.6), after = share(E, 2.3, 4), L = share(hear(late), 0.15, 0.4);
check("softly after a loud chord: heard", soft > 0.95, `${(100 * soft).toFixed(0)}%`);
check("... and the silence after it is silence", after < 0.02, `${(100 * after).toFixed(0)}%`);
check("a soft chord after a pause, under a fan: heard", L > 0.6, `${(100 * L).toFixed(0)}%`);
// Soft low notes after a pause, under a rumbling fan: the rule for steady sounds must not hold it back (9% with it, the ear of v72 10%)
const entry = Float32Array.from({ length: 120 * RATE }, () => 0.0034 * fan());
for (let k = 0; k < 12; k++) chord(entry, 8 + k * 9, [36 + (k * 5) % 12, 43 + (k * 5) % 12, 48 + (k * 7) % 12], 0.015, 4);
let on = 0; const F9 = hear(entry); for (const f of F9) { const t = (f.t - 8) % 9; if (f.t > 8 && f.t < 116 && t > 0.2 && t < 2) on += f.on; }
check("a soft low entry after a pause, under a fan: not held back", on > 0.12 * 12 * 90, `${(on / 12 / 0.9).toFixed(0)}%`);
// A hum that starts in a pause (a fridge): soon it is the room, not music (it was for most of a minute)
for (const [name, tones, loud] of [["a hum", [120, 240], 1.7e-4], ["a whine", [3000], 1.9e-4]]) {
  const x = Float32Array.from({ length: 60 * RATE }, (_, i) => 1e-3 * rnd() + (i < 10 * RATE ? 0 : tones.reduce((a, f) => a + loud * Math.SQRT2 * Math.sin(2 * Math.PI * f * i / RATE), 0)));
  const s = hear(x).filter((f) => f.on).length / 50;
  check(`${name} that starts in a pause: soon the room`, s < 12, `${s.toFixed(0)} s`);
}
// The mains' hum far louder than the playing: its tones aren't the piano's tuning (it was heard half a semitone off)
const under = new FeatureExtractor(RATE, () => {}); under.push(withRoom(hum, -20));
check("a hum louder than the playing: the piano is still in tune", !under.tuning, `${under.tuning.toFixed(0)} cents`);
// A silent room, about -92 dB: its small sounds, 85 to 95 dB below full, stood out from it and turned a page (tester session 915h51). Very soft playing (about -65 dB) still counts
const tones = (loud) => { const x = Float32Array.from({ length: 80 * RATE }, () => 4e-5 * rnd()); for (let k = 1; k < 16; k++) chord(x, 4 * k, [55 + (k * 5) % 24, 67 + (k * 7) % 24], loud, 1.2); return share(hear(x), 0.1, 0.6); };
const small = tones(8e-5), pp = tones(8e-4);
check("a silent room: its small sounds aren't music", small === 0, `${(100 * small).toFixed(0)}%`);
check("... but very soft playing in it is", pp > 0.7, `${(100 * pp).toFixed(0)}%`);
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
