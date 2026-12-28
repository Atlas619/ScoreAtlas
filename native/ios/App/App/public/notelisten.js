// Following by notes (1.2): listens for the notes being played while following. Keeps the last seconds of sound (at
// the recognizer's rate, on the listening engine's clock) and, at the pace engine/notepace.js sets (faster when the
// follower asks for a burst), runs the note recognizer over the newest `window` seconds. Notes in the last `trim`
// seconds of a window aren't trusted yet (the recognizer needs a little sound after a note); each run hands on the
// notes that are new since the last one. onNotes(notes, upTo): the notes of the last 10 s and the time up to which
// notes have been heard. If the recognizer can't load or can't keep up, it stops (onStatus says why) and following
// carries on by sound.
// Two recognizers: Basic Pitch in the page (pitch.js, 4 s windows) everywhere, and Transkun (option 1) in the iPad
// app, through the app's own plugin (native/plugins/transkun: Core ML on the Neural Engine, 6 s windows, 16 s in builds before 2026-12-24). Transkun's
// notes are right up to 0.1 s before a window's end (old memo, clips against the whole recording: 99%), so its trim
// is shorter.
import { NotePace, PACE } from "./engine/notepace.js";
import { SETTINGS } from "./engine/features.js";

export const LISTEN = { window: 4, trim: 0.25, keep: 10 };
// (burstShare: the owner's iPad needs 0.4 s for a listen, so one every 0.55 s after a restart or while unsure instead of
// every 1.55 s: 22 real scans without page flips right bars +1.9, wrong -1.5, the owner's sessions 86.8 -> 87.4, 2026-12-23)
export const LISTEN_TRANSKUN = { window: 16, trim: 0.15, keep: 10, burstShare: 0.75, burst: 3 };

// A recognizer: { name, rate, settings, incremental, load(), hear(samples) → [{ t, midi, dur, amp }] (t from the
// window's start) }. An incremental one keeps the sound itself: hear() gets only the samples new since its last call.
export function basicPitch() {
  let hearWindow = null;
  return {
    name: "Basic Pitch", rate: 22050, settings: LISTEN, incremental: false,
    async load() {
      ({ hearWindow } = await import("./pitch.js"));
      await hearWindow(new Float32Array(22050 * LISTEN.window)); // builds the recognizer's programs
    },
    hear: (samples) => hearWindow(samples),
  };
}

// The iPad app's Transkun plugin, or null when it isn't there (the web app, an older build of the app)
export function transkunPlugin() {
  const C = typeof window !== "undefined" ? window.Capacitor : null;
  const P = C && C.Plugins && C.Plugins.Transkun;
  const native = C && (typeof C.isNativePlatform === "function" ? C.isNativePlatform() : true);
  return native && P && typeof P.listen === "function" ? P : null;
}

export function transkun(plugin) {
  let info = {}, steps = null;
  return {
    name: "Transkun", rate: 44100, settings: { ...LISTEN_TRANSKUN }, incremental: true,
    async load() {
      info = (await plugin.start()) || {};
      steps = info.steps || null;
      if (info.window > 0) this.settings.window = info.window; // (builds that don't say: 16 s)
      await plugin.reset();
    },
    // Where the time of the last look went, and whether this is a test build from Xcode (slower): for Settings
    detail() {
      const s = steps && steps.length === 3 ? `sound ${steps[0].toFixed(2)} s, network ${steps[1].toFixed(2)} s, notes ${steps[2].toFixed(2)} s` : "";
      const b = info.build === "test build" ? "a test build from Xcode" : "";
      return [s, b].filter(Boolean).join("; ");
    },
    async hear(fresh) {
      if (fresh.length) await plugin.push({ samples: toBase64(fresh) });
      const r = await plugin.listen();
      if (r.steps) steps = r.steps;
      const f = r.notes || [], out = [];
      for (let i = 0; i + 2 < f.length; i += 3) out.push({ t: f[i], midi: f[i + 1], dur: f[i + 2], amp: 1 });
      return out;
    },
    stop() { try { plugin.reset(); } catch {} },
  };
}

// Samples (-1..1) as base64 16-bit little-endian
export function toBase64(x) {
  const b = new Uint8Array(x.length * 2);
  for (let i = 0; i < x.length; i++) {
    const v = Math.max(-32768, Math.min(32767, Math.round(x[i] * 32768)));
    b[2 * i] = v & 255; b[2 * i + 1] = (v >> 8) & 255;
  }
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s);
}

export class NoteListener {
  // needs(): "normal" or "burst" (the follower's needsNotes); onNotes(notes, upTo); onStatus(status)
  // tuning(): how many cents the piano is off A440 (engine/features.js)
  constructor({ needs, onNotes, onStatus = () => {}, recognizer = basicPitch(), settings = recognizer.settings, test = {}, onRun = null, tuning = () => 0 }) {
    this.rec = recognizer;
    this.rate = recognizer.rate;
    this.cfg = settings;
    this.needs = needs;
    this.onNotes = onNotes;
    this.onStatus = onStatus;
    this.tuning = tuning;
    this.speed = 1; // the sound is played to the recognizer this much faster, so that a flat piano sounds in tune
    this.onRun = onRun; // after each listen: { took, wait, mode, slow, notes, behind, to, heard, all } (tester sessions log them)
    this.behind = 0; // times something else fell behind since the last listen
    this.test = test; // { fail: true } the recognizer won't load; { slow: s } each run takes s seconds longer; { anySpeed:
    // true } listen however slow the device is (tests in a browser without a graphics chip)
    this.buf = new Float32Array(this.rate * (settings.window + 2));
    this.sent = 0; // samples handed to an incremental recognizer
    this.filled = 0; // samples ever written
    this.time = null; // the engine's clock at the newest sample
    this.notes = [];
    this.cut = -Infinity; // notes before this time have been handed on
    this.stopped = false;
    this.pauses = 0; // (a listen that was going on at a pause says nothing about this device's speed: the app may have been suspended)
    this.resumed = null; // while paused: a promise for resume()
    this.running = false;
    this.pace = null;
    this.timer = null;
    this.phase = 0;
  }

  // Microphone samples at `rate`, the engine's clock at the block's first sample
  push(block, rate, time) {
    if (this.stopped || !block.length) return;
    this.speed = 2 ** (-this.tuning() / 1200);
    const step = (rate / this.rate) * this.speed, buf = this.buf, N = buf.length;
    let x = this.phase;
    while (x < block.length - 1) {
      const i = Math.floor(x), f = x - i;
      buf[this.filled % N] = block[i] * (1 - f) + block[i + 1] * f;
      this.filled++;
      x += step;
    }
    this.phase = Math.max(0, x - block.length); // where the next sample falls in the next block
    this.time = time + block.length / rate;
  }

  // The last `seconds` of sound, oldest first
  recent(seconds) {
    return this.between(this.filled - Math.round(seconds * this.rate), this.filled);
  }

  // Samples [start, end) of all those written (zeros before the first; at most the buffer's length)
  between(start, end) {
    start = Math.max(start, end - this.buf.length);
    const n = Math.max(0, end - start), N = this.buf.length, out = new Float32Array(n);
    for (let i = 0; i < n; i++) { const k = start + i; out[i] = k >= 0 ? this.buf[k % N] : 0; }
    return out;
  }

  async start() {
    try {
      if (this.test.fail) throw new Error("test: the recognizer won’t load");
      // a run over silence tells how fast this device is (load has already run the recognizer once)
      let t0, pauses, loaded = false;
      do {
        await this.resumed;
        if (this.stopped) return;
        pauses = this.pauses;
        try {
          if (!loaded) await this.rec.load();
          loaded = true;
          if (this.stopped) return;
          t0 = performance.now();
          await this.rec.hear(this.rec.incremental ? new Float32Array(0) : new Float32Array(this.rate * this.cfg.window));
          await this.wait(this.test.slow);
        } catch (err) { if (pauses === this.pauses) throw err; } // (what fails while the app is left is tried again)
      } while (pauses !== this.pauses);
      const took = Math.max(0.001, (performance.now() - t0) / 1000); // (0 would read as "speed unknown": seen with a test's instant recognizer)
      this.pace = this.test.anySpeed ? new NotePace(0.1, { ...PACE, slowRun: Infinity, backoff: 1, slowest: 0 }) : new NotePace(took, { ...PACE, ...(this.cfg.burstShare && { burstShare: this.cfg.burstShare, burst: this.cfg.burst }) });
      this.took = took;
    } catch (err) {
      return this.stop(`The note recognizer couldn’t load (${err.message || err}): following by sound.`);
    }
    if (this.stopped) return;
    if (this.pace.stopped) return this.stop(`This device is too slow to listen for notes (one listen took ${this.took.toFixed(2)} s${this.detail()}): following by sound.`);
    this.status();
    this.schedule();
  }

  wait(s) { return s ? new Promise((r) => setTimeout(r, s * 1000)) : null; }

  // ": sound 0.12 s, network 0.20 s, …" when the recognizer says where a listen's time went (Transkun), else ""
  detail() {
    const d = this.rec.detail ? this.rec.detail() : "";
    return d ? `: ${d}` : "";
  }

  // Follow paused: no new listens until resume()
  pause() {
    if (this.resumed || this.stopped) return;
    this.pauses++;
    this.resumed = new Promise((r) => { this.wake = r; });
    clearTimeout(this.timer);
  }
  resume() {
    if (!this.resumed) return;
    this.resumed = null;
    this.wake();
    if (this.pace && !this.running) this.schedule(); // (else start() or run() goes on by itself)
  }

  schedule() {
    if (this.stopped || this.resumed) return;
    const i = this.pace.interval(this.needs ? this.needs() : "normal");
    if (i === null) return void this.stop(`Listening for notes fell behind (one listen took ${(this.pace.last || 0).toFixed(2)} s${this.detail()}): following by sound until you tap Follow again.`);
    this.timer = setTimeout(() => this.run(), i * 1000);
    return i;
  }

  async run() {
    if (this.stopped) return;
    const W = this.cfg.window;
    if (this.time === null || this.filled < this.rate) return this.schedule(); // not enough sound yet
    // no new sound since the last listen (the microphone went quiet: another app took it): nothing new to hear
    if (this.filled === this.lastRun) return this.schedule();
    this.lastRun = this.filled;
    const end = this.time, speed = this.speed, upToSample = this.filled, t0 = performance.now(), pauses = this.pauses;
    const samples = this.rec.incremental ? this.between(this.sent, upToSample) : this.recent(W);
    let got;
    try {
      this.sent = upToSample;
      this.running = true;
      got = await this.rec.hear(samples);
      await this.wait(this.test.slow);
    } catch (err) {
      if (pauses === this.pauses) return this.stop(`The note recognizer stopped (${err.message || err}): following by sound.`);
    } finally { this.running = false; }
    if (this.stopped) return;
    if (!got) return this.schedule(); // (it failed while the app was left: the next listen, after resume())
    const took = (performance.now() - t0) / 1000;
    if (pauses === this.pauses) this.pace.ran(took);
    const upTo = end - this.cfg.trim, heard = [], all = []; // [time, pitch, time, pitch ...]
    const silent = (n) => { // no sound where the note starts: on iPad and iPhone the network's 16-bit arithmetic invents notes in silence (2026-12-25)
      const from = upToSample - Math.round((W - n.t) * this.rate), x = this.between(from, Math.min(from + Math.round(0.15 * this.rate), this.filled));
      return x.reduce((a, v) => a + v * v, 0) < x.length * 10 ** (SETTINGS.minLevel / 10);
    };
    for (const n of got) {
      const t = end - (W - n.t) * speed;
      all.push(+t.toFixed(2), n.midi);
      if (t >= this.cut && t < upTo && !silent(n)) { this.notes.push({ t, midi: n.midi, amp: n.amp }); heard.push(+t.toFixed(2), n.midi); }
    }
    this.cut = Math.max(this.cut, upTo);
    this.notes.sort((a, b) => a.t - b.t);
    while (this.notes.length && this.notes[0].t < upTo - this.cfg.keep) this.notes.shift();
    this.onNotes(this.notes, upTo);
    this.status();
    const wait = this.schedule();
    if (this.onRun) {
      const p = this.pace, whole = !(end - this.whole < 30); // (heard: what is new and handed on; all: the whole listen, every 30 s only, or the file gets big)
      if (whole) this.whole = end;
      try { this.onRun({ took: +took.toFixed(3), wait: wait == null ? null : +wait.toFixed(2), mode: p.mode, slow: +p.slow.toFixed(2), notes: got.length, behind: this.behind, to: +upTo.toFixed(2), heard, ...(whole && { all }) }); } catch {}
    }
    this.behind = 0;
  }

  // Whether a run over the pianist's sound has finished yet
  get heardAny() { return !!(this.pace && this.pace.runs); }

  // Something else lagged (page drawing, the microphone): listen less often for a while
  fellBehind() { if (this.pace) { this.pace.fellBehind(); this.behind++; } }

  status() {
    const s = this.pace ? this.pace.status : null;
    this.onStatus({ recognizer: this.rec.name, listening: !this.stopped, perSecond: s ? s.perSecond : 0, runSeconds: s ? s.runSeconds : null, mode: s ? s.mode : null, why: this.why || null, detail: this.detail().replace(/^: /, "") || null });
  }

  stop(why = null) {
    this.stopped = true;
    if (this.rec && this.rec.stop) this.rec.stop();
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (this.resumed) { this.resumed = null; this.wake(); }
    if (why) { this.why = why; this.status(); }
  }
}
