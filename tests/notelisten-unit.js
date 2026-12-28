// NoteListener without a browser: a recognizer too slow for this device stops listening and says how long a listen
// took and where the time went (the owner reads it in Settings and reports it), and transkun() passes the plugin's
// step times and build on.
import { NoteListener, transkun } from "../notelisten.js";

let failed = 0;
function check(name, ok, info = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${info ? `  (${info})` : ""}`);
  if (!ok) failed++;
}

// A stand-in for the iPad app's plugin: each look takes `look` seconds and reports these step times
function plugin(look, steps, build) {
  return {
    async start() { return { seconds: look, loadSeconds: 1, fft: "vDSP", build, steps }; },
    async reset() {},
    async push() {},
    async listen() { await new Promise((r) => setTimeout(r, look * 1000)); return { notes: [], end: 0, seconds: look, steps }; },
  };
}

async function why(recognizer) {
  let last = null;
  const l = new NoteListener({ needs: () => "normal", onNotes: () => {}, onStatus: (s) => { last = s; }, recognizer });
  await l.start();
  l.stop();
  return last && last.why;
}

{ // too slow: the message says how long and where the time went, and that it's a test build
  const w = await why(transkun(plugin(0.9, [0.12, 0.2, 0.55], "test build")));
  check("too slow: says so", /too slow to listen for notes/.test(w || ""), w);
  check("too slow: one listen's time", /one listen took 0\.9\d s/.test(w || ""), w);
  check("too slow: the steps", /sound 0\.12 s, network 0\.20 s, notes 0\.55 s; a test build from Xcode/.test(w || ""), w);
}
{ // fast enough: listens (no message)
  const w = await why(transkun(plugin(0.05, [0.01, 0.02, 0.02], "release")));
  check("fast enough: listens", !w, w);
}
{ // an older plugin without steps: still a plain message
  const p = plugin(0.9);
  const w = await why(transkun(p));
  check("no steps: plain message", /one listen took 0\.9\d s\): following by sound\./.test(w || ""), w);
}

{ // every listen is reported (tester sessions log them): how long it took and the wait until the next one
  const runs = [];
  const l = new NoteListener({ needs: () => "normal", onNotes: () => {}, recognizer: transkun(plugin(0.05, [0.01, 0.02, 0.02], "release")), onRun: (r) => runs.push(r) });
  await l.start();
  for (let k = 0; k < 4; k++) l.push(new Float32Array(44100), 44100, k);
  l.fellBehind();
  // the microphone goes on: a quarter second of new sound every quarter second
  let k = 4;
  const feed = setInterval(() => { l.push(new Float32Array(11025), 44100, k); k += 0.25; }, 250);
  await new Promise((r) => setTimeout(r, 3800));
  clearInterval(feed);
  const heard = runs.length;
  // then no new sound (the system took the microphone away: a lesson, 2026-12-20): no listens over the same sound
  await new Promise((r) => setTimeout(r, 3500));
  check("no new sound: no listen over the same sound again", runs.length <= heard + 1, `${heard} -> ${runs.length}`);
  l.stop();
  const r = runs[0] || {};
  check("each listen reported", runs.length >= 2, runs.length);
  check("a listen's time and the wait after it", r.took > 0.04 && r.took < 0.5 && r.wait > 0.5 && r.wait < 3 && r.mode === "normal", JSON.stringify(r));
  check("times the page stuttered counted, then reset", r.behind === 1 && runs[1] && runs[1].behind === 0, JSON.stringify(runs.slice(0, 2)));
}

{ // the plugin says how many seconds a look hears (6 s since 2026-12-24); older builds don't: 16 s
  const now = transkun({ ...plugin(0.05), async start() { return { window: 5.99 }; } }), older = transkun(plugin(0.05));
  await now.load(); await older.load();
  check("the look's length from the plugin, 16 s without one", now.settings.window === 5.99 && older.settings.window === 16, `${now.settings.window}, ${older.settings.window}`);
}

{ // what each listen heard, for tester sessions: put together, exactly what the follower was given; the whole listen every 30 s
  const played = Array.from({ length: 160 }, (_, i) => ({ t: i * 0.25 + 0.1, midi: 40 + (i % 30) })), runs = [], given = new Map();
  const l = new NoteListener({ needs: () => "normal", onNotes: (n) => { for (const x of n) given.set(`${x.t.toFixed(2)} ${x.midi}`, 1); }, onRun: (r) => runs.push(r),
    recognizer: { name: "test", rate: 22050, settings: { window: 6, trim: 0.15, keep: 10 }, incremental: false, async load() {}, async hear() { const from = l.time - 6; return played.filter((n) => n.t > from && n.t < l.time).map((n) => ({ t: n.t - from, midi: n.midi, amp: 1 })); } } });
  await l.start(); clearTimeout(l.timer);
  for (let k = 0; k < 40; k++) { l.push(new Float32Array(22050).fill(k >= 20 && k < 25 ? 5e-5 : 0.01), 22050, k); await l.run(); clearTimeout(l.timer); } // (five seconds of near silence)
  l.stop();
  const heard = runs.flatMap((r) => r.heard.reduce((o, x, i) => (i % 2 ? o : [...o, `${x.toFixed(2)} ${r.heard[i + 1]}`]), []));
  check("the notes handed on are reported, each once", heard.length === given.size && heard.length > 130 && heard.every((x) => given.has(x)), `${heard.length} of ${given.size}`);
  const during = heard.filter((x) => +x.split(" ")[0] > 20 && +x.split(" ")[0] < 24.8).length;
  check("notes that start in silence aren't handed on, the others are", during === 0 && heard.length === 139, `${during} in the silence, ${heard.length} in all`);
  check("the whole listen every 30 s", runs.filter((r) => r.all).length === 2 && runs.findLast((r) => r.all).all.length === 48, runs.map((r) => (r.all ? r.all.length : "-")).join(" "));
}

// a piano 50 cents flat: the recognizer hears its A at 440 Hz again, and a note's time is still the time it was played
{
  const rate = 48000, got = { hz: 0, notes: null };
  const rec = { name: "test", rate: 22050, settings: { window: 2, trim: 0.1, keep: 30 }, follow: {}, async load() {}, async hear(x) {
    let up = 0, first = -1; // (a tone that starts at 5.0 s: how high it is, and where it starts in the window)
    for (let i = 1; i < x.length; i++) { if (first < 0 && Math.abs(x[i]) > 0.01) first = i; if (first >= 0 && x[i - 1] < 0 && x[i] >= 0) up++; }
    if (first < 0) return [];
    got.hz = up / ((x.length - first) / 22050);
    return [{ t: first / 22050, midi: 69, dur: 1, amp: 1 }];
  } };
  const l = new NoteListener({ needs: () => "normal", onNotes: (n) => { got.notes = n; }, recognizer: rec, tuning: () => -50 });
  await l.start(); clearTimeout(l.timer);
  const f = 440 * 2 ** (-50 / 1200), x = Float32Array.from({ length: 6 * rate }, (_, i) => (i < 5 * rate ? 0 : 0.5 * Math.sin(2 * Math.PI * f * (i / rate - 5))));
  for (let i = 0; i < x.length; i += 2048) l.push(x.subarray(i, i + 2048), rate, i / rate);
  await l.run(); l.stop();
  check("a flat piano is played to the recognizer in tune", Math.abs(got.hz - 440) < 3, got.hz.toFixed(1) + " Hz");
  check("... and its notes keep their time", got.notes?.length === 1 && Math.abs(got.notes[0].t - 5) < 0.01, got.notes?.[0]?.t.toFixed(3) + " s");
}

{ // Follow paused (the app left, and suspended for longer than a slow listen) during a listen, and during the first one that tells the speed
  let look = 0.05, listens = 0;
  const p = { async start() { return {}; }, async reset() {}, async push() {}, async listen() { listens++; const s = look; await new Promise((r) => setTimeout(r, s * 1000)); return { notes: [] }; } };
  const l = new NoteListener({ needs: () => "normal", onNotes: () => {}, recognizer: transkun(p) }), at = (s) => new Promise((r) => setTimeout(r, s * 1000));
  look = 2.2; const started = l.start(); await at(0.1); l.pause(); look = 0.05; await at(2.3);
  check("paused while its speed is measured: waits, not stopped", !l.stopped && !l.pace && listens === 1, `${listens} ${l.why}`);
  l.resume(); await started;
  check("... and measured again after Resume", !l.stopped && l.took < 0.5, `${l.took} ${l.why}`);
  let t = 0; const feed = setInterval(() => { l.push(new Float32Array(11025), 44100, t); t += 0.25; }, 250);
  await at(1.5); look = 2.2; const n = listens; while (listens === n) await at(0.02);
  l.pause(); look = 0.05; await at(2.6);
  check("paused during a listen that takes long: goes on listening after Resume", !l.stopped && !l.pace.stopped && listens === n + 1, `${listens - n} ${l.why}`);
  l.resume(); l.pause(); l.resume(); await at(2.5); clearInterval(feed);
  check("... at the usual pace, not twice", listens - n >= 2 && listens - n <= 5, String(listens - n));
  l.pause(); l.stop(); check("stopped while paused", l.stopped && !l.resumed);
}

{ // the iPad may refuse the recognizer while the app is left: what fails then is tried again after Resume, what fails while playing still stops it
  let fail = false, slow = 0.02, listens = 0, starts = 0; const at = (s) => new Promise((r) => setTimeout(r, s * 1000)), go = async () => { await at(slow); if (fail) throw new Error("not in the background"); };
  const p = { async start() { starts++; await go(); return {}; }, async reset() {}, async push() {}, async listen() { listens++; await go(); return { notes: [] }; } };
  const l = new NoteListener({ needs: () => "normal", onNotes: () => {}, recognizer: transkun(p) });
  fail = true; slow = 0.2; const started = l.start(); await at(0.05); l.pause(); await at(0.4); fail = false; slow = 0.02; l.resume(); await started;
  check("failed to load while paused: loaded after Resume", !l.stopped && !!l.pace && starts === 2, `${starts} ${l.why}`);
  let t = 0; const feed = setInterval(() => { l.push(new Float32Array(11025), 44100, t); t += 0.25; }, 250);
  await at(1.5); fail = true; slow = 0.3; let n = listens; while (listens === n) await at(0.02);
  l.pause(); await at(0.5); fail = false; slow = 0.02; n = listens; l.resume(); await at(1.5);
  check("a listen that fails while paused: goes on after Resume", !l.stopped && listens > n, `${listens - n} ${l.why}`);
  fail = true; await at(1.5); clearInterval(feed);
  check("... one that fails while playing stops it, as before", l.stopped && /recognizer stopped/.test(l.why), l.why);
}

console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
