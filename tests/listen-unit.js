// The microphone paused and started again: its light out, the clock going on, also when the sample rate changes (a headset
// plugged in) and when it is paused while it is still starting.   node tests/listen-unit.js
import { Microphone } from "../listen.js";
let fails = 0, rate = 48000, node = null, ask = () => Promise.resolve();
const check = (name, ok, extra = "") => { if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  (${extra})`}`); };
const streams = [], live = () => streams.filter((s) => s.on).length;
const part = () => ({ connect() {}, disconnect() {}, gain: {} });
globalThis.window = { AudioContext: class { sampleRate = rate; state = "running"; destination = {}; resume = async () => {}; close = async () => {}; createMediaStreamSource = part; createGain = part; createScriptProcessor = () => (node = part()); } };
Object.defineProperty(globalThis, "navigator", { configurable: true, value: { mediaDevices: { getUserMedia: async () => { await ask(); const s = { on: true }, t = { stop() { s.on = false; } }; s.getTracks = s.getAudioTracks = () => [t]; streams.push(s); return s; } } } });
const frames = [], mic = new Microphone((f) => frames.push(f.time));
const play = (seconds) => { for (let i = 0; i < seconds * rate; i += 2048) node.onaudioprocess({ inputBuffer: { getChannelData: () => new Float32Array(2048) } }); };
const steps = () => Math.max(...frames.slice(1).map((t, i) => Math.abs(t - frames[i] - 0.02)));
await mic.start(); play(2);
let before = mic.time;
mic.pause(); check("paused: off", live() === 0 && !mic.running);
await mic.start(); check("started again: the clock where it was", mic.time === before && live() === 1, `${before} ${mic.time}`);
play(1); check("... and its frames without a gap", steps() < 0.001, steps());
for (const r of [44100, 44100, 48000, 48000]) { mic.pause(); rate = r; await mic.start(); play(1); }
check("other sample rates: the clock still goes on (a new one hears a moment before its first frame)", steps() < 0.1 && Math.abs(mic.time - 7) < 0.3, `${steps()} ${mic.time}`);
let allow; ask = () => new Promise((ok) => (allow = ok));
before = mic.time; mic.pause(); const first = mic.start(), allowFirst = allow; mic.pause(); const second = mic.start(); allow(); await second; allowFirst(); await first;
check("paused while starting, and started again: one microphone, the same clock", live() === 1 && mic.time === before, `${live()} ${before} ${mic.time}`);
mic.stop(); check("stopped: off", live() === 0);
process.exit(fails ? 1 : 0);
