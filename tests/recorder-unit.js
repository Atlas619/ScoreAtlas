// The session recorder: right length, on the engine's clock, and the sound kept (a 440 Hz tone stays 440 Hz).
//   node tests/recorder-unit.js
import { Recorder } from "../engine/recorder.js";

let fails = 0;
const check = (name, ok, extra = "") => { if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  (" + extra + ")" : ""}`); };
for (const rate of [48000, 44100]) {
  const rec = new Recorder({ maxSeconds: 60 });
  const n = rate * 2;
  for (let s = 0; s < n; s += 1024) {
    const block = new Float32Array(Math.min(1024, n - s));
    for (let i = 0; i < block.length; i++) block[i] = 0.5 * Math.sin((2 * Math.PI * 440 * (s + i)) / rate);
    rec.push(block, rate, 3 + s / rate);
  }
  const x = rec.samples();
  let crossings = 0;
  for (let i = 1; i < x.length; i++) if (x[i - 1] < 0 && x[i] >= 0) crossings++;
  check(`${rate} Hz: two seconds become 32,000 samples`, Math.abs(x.length - 32000) <= 2, String(x.length));
  check(`${rate} Hz: starts on the engine's clock`, rec.startTime === 3);
  check(`${rate} Hz: a 440 Hz tone stays 440 Hz`, Math.abs(crossings / 2 - 440) <= 2, `${crossings / 2} Hz`);
  const peak = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  check(`${rate} Hz: loudness kept`, peak > 0.45 && peak < 0.51, peak.toFixed(3));
}
{
  const rec = new Recorder({ maxSeconds: 1 });
  for (let s = 0; s < 48000 * 3; s += 1024) rec.push(new Float32Array(1024).fill(0.1), 48000, s / 48000);
  check("stops at its limit", rec.length === 16000 && rec.full, String(rec.length));
}
{
  // tester builds (2026-12-18): record past the 30-minute cap, keep only the last part in memory once saved elsewhere
  const rec = new Recorder({ rate: 1000, maxSeconds: 10 });
  const feed = (sec) => { for (let k = 0; k < sec; k++) { const b = new Float32Array(1000); b.fill(((rec.length / 1000) % 7) / 10); rec.push(b, 1000, 5 + rec.length / 1000); } };
  rec.extend(40, 10);
  feed(25);
  check("extended: records past the old limit", Math.abs(rec.length - 25000) <= 2 && !rec.full, String(rec.length));
  check("nothing let go before it is saved", rec.keptStart === 0 && rec.blocks.length >= 24);
  const saved = rec.slice(0, rec.length);
  rec.release(20000);
  check("saved sound older than the window is let go (whole seconds)", rec.keptStart === 14000, String(rec.keptStart));
  check("kept start time on the engine's clock", Math.abs(rec.keptStartTime - 19) < 0.01, String(rec.keptStartTime));
  check("kept duration", Math.abs(rec.keptDuration - (rec.length - 14000) / 1000) < 1e-9, String(rec.keptDuration));
  const late = rec.slice(14000, rec.length);
  check("slice counts from the very start", late.length === saved.length - 14000 && late.every((v, i) => v === saved[14000 + i]));
  check("samples() gives what is kept", rec.samples().length === rec.length - 14000);
  rec.release(rec.length);
  check("never lets go of the last window", rec.length - rec.keptStart >= 10000, String(rec.length - rec.keptStart));
  feed(30);
  check("stops at the extended limit", rec.full && rec.length === 40000, String(rec.length));
}
{
  // a long session (2026-12-24): the last part is kept, not the first
  const rec = new Recorder({ rate: 1000 });
  rec.extend(100, 10); rec.released = Infinity;
  for (let k = 0; k < 40; k++) rec.push(new Float32Array(1000).fill(k / 100), 1000, 5 + k);
  const x = rec.samples();
  check("a long session keeps its last part", rec.keptDuration >= 10 && rec.keptDuration < 11.1 && Math.abs(x[x.length - 1] - 0.39) < 0.01 && Math.abs(rec.keptStartTime + rec.keptDuration - 45) < 0.1, `${rec.keptDuration} s from ${rec.keptStartTime}`);
}
process.exit(fails ? 1 : 0);
