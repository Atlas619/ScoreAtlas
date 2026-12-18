// Test sessions (tester builds): the tape, the WAV and the parts.   node tests/testsession-unit.js
import { SessionTape, wavBytes, splitParts, joinInt16, closeWav, TEST_SETTINGS } from "../engine/testsession.js";
import { Recorder } from "../engine/recorder.js";

let fails = 0;
const check = (name, ok, extra = "") => { if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  (" + extra + ")" : ""}`); };

const tape = new SessionTape({ piece: "Warm-ups", version: "1.1" });
for (let i = 0; i <= 300; i++) tape.sample(10 + i * 0.05, { page: 1 + (i > 150), bar: i >> 4, status: "following", unsure: i % 7 === 0, pos: i * 2, played: i >> 4 });
const c = tape.cols;
check("samples kept every 0.1 s", c.t.length === 151, `${c.t.length}`);
check("columns line up", Object.values(c).every((a) => a.length === c.t.length));
check("status stored as a number", c.status[0] === 2 && c.unsure[0] === 1);
check("seconds", Math.abs(tape.seconds - 15) < 0.11, `${tape.seconds}`);
tape.event(12.345, "turn", { page: 2, how: "auto" });
const p1 = tape.picture(12.9, "turn", new Uint8Array([1, 2, 3]));
const p2 = tape.picture(13, "pianist turn", new Uint8Array([4]));
check("pictures named in order", p1 === "pic-001-turn.jpg" && p2 === "pic-002-pianist-turn.jpg", `${p1} ${p2}`);

const wav = wavBytes(new Int16Array([0, 1000, -1000]), 16000);
const v = new DataView(wav.buffer);
check("WAV header", String.fromCharCode(...wav.slice(0, 4)) === "RIFF" && v.getUint32(24, true) === 16000 && v.getUint32(40, true) === 6 && v.getInt16(46, true) === 1000);

const big = new Uint8Array(20000).map((_, i) => i & 255);
const parts = splitParts("sound.wav", big, 8000);
const joined = new Uint8Array(parts.reduce((n, p) => n + p.bytes.length, 0));
let at = 0; for (const p of parts) { joined.set(p.bytes, at); at += p.bytes.length; }
check("parts", parts.length === 3 && parts[2].name === "sound.wav.003" && parts.every((p) => p.bytes.length <= 8000));
check("parts rejoin to the same bytes", joined.length === big.length && joined.every((b, i) => b === big[i]));
check("an empty file is one part", splitParts("x", new Uint8Array(0)).length === 1);
check("chunks joined", joinInt16([new Int16Array([1, 2]), new Int16Array([3])]).join() === "1,2,3");

const chunks = [new Int16Array(16000 * 30)]; // 30 s
const { id, manifest, files } = tape.package({ chunks, rate: 16000, startTime: 9.5 });
const session = JSON.parse(new TextDecoder().decode(files[0].bytes));
check("session.json first", files[0].name === "session.json" && session.id === id);
check("sound in parts of at most 8 MB", files.filter((f) => f.name.startsWith("sound.wav.")).length === 1 && session.sound.seconds === 30);
check("pictures and events in the session", session.pictures.length === 2 && session.events[0].t === 12.35 && session.context.piece === "Warm-ups");
check("manifest lists every file with its size", manifest.files.length === files.length && manifest.files.every((f, i) => f.size === files[i].bytes.length));
check("long sessions split", tape.package({ chunks: [new Int16Array(16000 * 600)] }).files.filter((f) => f.name.startsWith("sound")).length === Math.ceil((16000 * 600 * 2 + 44) / TEST_SETTINGS.part));

// Saved as it goes (2026-12-18): flushes while playing, the rest at Stop, the same sound as in one piece
const rec = new Recorder();
const tone = (n, t0) => Float32Array.from({ length: n }, (_, i) => 0.3 * Math.sin((2 * Math.PI * 440 * (t0 + i)) / 48000));
let fed = 0;
const feed = (sec) => { for (let k = 0; k < (sec * 48000) / 1024; k++) { rec.push(tone(1024, fed), 48000, fed / 48000); fed += 1024; } };
const t2 = new SessionTape({ piece: "x" });
feed(5);
t2.picture(1, "start", new Uint8Array([9, 9]));
const fA = t2.flush(rec);
feed(4);
t2.picture(6, "turn-auto", new Uint8Array([8]));
const fB = t2.flush(rec);
feed(3);
const pk = t2.package(rec);
const names = (fs) => fs.map((f) => f.name);
check("first flush: session.json, the picture, sound part 1", names(fA).join() === "session.json,pic-001-start.jpg,sound.wav.001", names(fA).join());
check("second flush: only what's new", names(fB).join() === "session.json,pic-002-turn-auto.jpg,sound.wav.002", names(fB).join());
check("at Stop: the rest", names(pk.files).join() === "session.json,sound.wav.003", names(pk.files).join());
check("the manifest names every file once, at its last size", pk.manifest.files.map((f) => f.name).sort().join() === "pic-001-start.jpg,pic-002-turn-auto.jpg,session.json,sound.wav.001,sound.wav.002,sound.wav.003" && pk.manifest.files.find((f) => f.name === "session.json").size === pk.files[0].bytes.length);
const sparts = [fA, fB, pk.files].map((fs) => fs.find((f) => f.name.startsWith("sound")).bytes);
const sjoined = new Uint8Array(sparts.reduce((n, p) => n + p.length, 0));
sparts.reduce((at, p) => (sjoined.set(p, at), at + p.length), 0);
const whole = wavBytes(rec.slice(), 16000);
check("joined and closed, the same WAV as in one piece", closeWav(sjoined).length === whole.length && sjoined.every((x, i) => x === whole[i]));
check("the recorder's chunks and slice agree", joinInt16(rec.chunks).every((x, i) => x === rec.slice(i, i + 1)[0]) && rec.slice(100, 16100).length === 16000);
const last = JSON.parse(new TextDecoder().decode(pk.files[0].bytes));
check("session.json says finished, with every part", last.finished === true && last.sound.parts.length === 3 && Math.abs(last.sound.seconds - 12) < 0.05, `${last.sound.seconds}`);
check("a flush before Stop says not finished", JSON.parse(new TextDecoder().decode(fA[0].bytes)).finished === false);

console.log(fails ? `${fails} FAILED` : "all pass");
process.exit(fails ? 1 : 0);
