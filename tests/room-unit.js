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
// the fan is switched on in the middle: the playing goes on being heard, and when it stops, the fan alone isn't music for long
{
  const x = Float32Array.from(piano), g = Math.sqrt(power(piano) / 10); // 10 dB below
  const f = Float32Array.from(x, fan), k = g / Math.sqrt(power(f));
  for (let i = 0; i < x.length; i++) x[i] = (i > 25 * RATE ? 0 : x[i]) + 2e-5 * rnd() + (i > 15 * RATE ? k * f[i] : 0);
  const F = hear(x), share = (a, b) => { const P = F.filter((q) => q.t >= a && q.t < b); return P.filter((q) => q.on).length / P.length; };
  check("a fan switched on while playing: the playing is still heard", share(16, 25) > 0.95, share(16, 25).toFixed(2));
  check("... and after the last note, the fan alone isn't music", share(32, 40) < 0.05, share(32, 40).toFixed(2));
}
// a chord held with the pedal isn't taken for the room
{
  const x = new Float32Array(20 * RATE);
  for (let i = 0; i < x.length; i++) x[i] = 1e-4 * rnd() + (i > 2 * RATE ? 0.1 * 10 ** (-(i / RATE - 2) / 20 * 1.5) * [36, 43, 48, 52].reduce((a, m) => a + Math.sin(2 * Math.PI * hz(m) * i / RATE), 0) / 4 : 0);
  const F = hear(x).filter((f) => f.t > 3);
  check("a long held chord (dying away by 1.5 dB a second) stays music", F.every((f) => f.on), `${(100 * F.filter((f) => f.on).length / F.length).toFixed(0)}%`);
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
