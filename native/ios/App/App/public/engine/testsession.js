// Test sessions (tester builds only, see docs/superpowers/specs/2026-12-16-tester-sessions-design.md): what the app
// showed while following, recorded so Claude can line it up with the playing. No browser APIs: the app fills it in,
// tests run it in Node.
//
//   const tape = new SessionTape({ piece, version, ... });
//   tape.sample(t, { page, pages, bar, status, pos, played, one }); // every 0.1 s (t: the audio clock, seconds)
//   tape.event(t, "turn", { page, how });                          // page turns, I'm here, Stop
//   tape.picture(t, "turn", jpegBytes);                            // the screen as it looked
//   const files = tape.flush(recorder);                             // about once a minute while playing: what's new
//   const { id, manifest, files } = tape.package(recorder);         // at Stop: the rest, and the whole manifest
//
// Since 2026-12-18 a tape is saved as it goes (a 30-minute session built in one piece at Stop was lost): each flush gives
// the sound heard since the last one as new parts (sound.wav.001 starts with a WAV header whose sizes are left open;
// tools/tester_fetch.mjs fills them in after joining), the pictures taken since, and session.json again.

export const TEST_SETTINGS = {
  every: 0.1, // seconds between samples
  minSeconds: 20, // shorter sessions aren't kept
  part: 8e6, // bytes per uploaded file (the server takes 12 MB at most)
  maxPictures: 200,
  flushEvery: 60, // seconds of playing between saves while following
  maxSound: 2 * 3600, // seconds of sound a tester session records (the App Store app's recorder stops at 30 minutes)
  keepSound: 30 * 60, // seconds of it kept in memory (Listen back, Check my notes); older sound, once saved, is let go
};

const STATUS = { waiting: 0, searching: 1, following: 2, finished: 3 };

export class SessionTape {
  constructor(context = {}) {
    this.context = context;
    this.id = `${new Date().toISOString().slice(0, 19).replace(/[-:T]/g, "")}-${Math.random().toString(36).slice(2, 8)}`;
    this.cols = { t: [], page: [], page2: [], bar: [], status: [], unsure: [], pos: [], played: [], onePage: [], oneBar: [] };
    this.events = [];
    this.pictures = []; // { t, why, name, bytes }
    this.attached = []; // { name, bytes }: the sheet music it followed
    this.lastT = -Infinity;
    this.created = new Date().toISOString();
    this.sizes = new Map(); // name → bytes of every file handed out so far
    this.heard = 0; // samples already in sound parts
    this.rate = 16000;
    this.startTime = 0;
    this.soundParts = [];
    this.picsOut = 0;
    this.attOut = 0;
    this.moves = 0;
  }

  // one moment: page (first page showing), pages (a second page side by side, or 0), bar (highlighted measure, -1 none),
  // status (the follower's), unsure, pos (frame in the reference), played (played-order bar); one: what the one follower
  // in shadow would show, { page, measure } (onePage 0 and oneBar -1 when it isn't running)
  sample(t, s) {
    if (t < this.lastT + TEST_SETTINGS.every * 0.9) return false;
    this.lastT = t;
    const c = this.cols;
    c.t.push(Math.round(t * 100) / 100);
    c.page.push(s.page | 0);
    c.page2.push(s.page2 | 0);
    c.bar.push(s.bar == null ? -1 : s.bar);
    c.status.push(STATUS[s.status] ?? -1);
    c.unsure.push(s.unsure ? 1 : 0);
    c.pos.push(s.pos == null ? -1 : s.pos);
    c.played.push(s.played == null ? -1 : s.played);
    c.onePage.push(s.one ? s.one.page | 0 : 0);
    c.oneBar.push(s.one && s.one.measure != null ? s.one.measure : -1);
    return true;
  }

  // (w: seconds on the wall clock since the tape began: the audio clock stops when the microphone stops)
  event(t, kind, data = {}) {
    if (this.wall0 === undefined) this.wall0 = Date.now();
    this.events.push({ t: Math.round(t * 100) / 100, kind, ...data, w: Math.round((Date.now() - this.wall0) / 100) / 10 });
  }

  picture(t, why, bytes) {
    if (!bytes || this.pictures.length >= TEST_SETTINGS.maxPictures) return null;
    const name = `pic-${String(this.pictures.length + 1).padStart(3, "0")}-${String(why).replace(/[^a-z0-9]+/gi, "-")}.jpg`;
    this.pictures.push({ t: Math.round(t * 100) / 100, why, name, bytes });
    return name;
  }

  attach(name, bytes) { if (bytes && /^[A-Za-z0-9._-]+$/.test(name)) this.attached.push({ name, bytes }); }

  get seconds() { const t = this.cols.t; return t.length ? t[t.length - 1] - t[0] : 0; }

  // What's new since the last flush (session.json always, written again): rec is the Recorder (length, rate, startTime,
  // slice) or { chunks, rate, startTime }
  flush(rec = {}, final = false) {
    const src = soundSource(rec);
    this.rate = src.rate;
    if (src.startTime != null) this.startTime = src.startTime;
    const files = [];
    for (; this.picsOut < this.pictures.length; this.picsOut++) { const p = this.pictures[this.picsOut]; files.push({ name: p.name, bytes: p.bytes }); }
    for (; this.attOut < this.attached.length; this.attOut++) {
      const a = this.attached[this.attOut];
      files.push(...splitParts(a.name, a.bytes, TEST_SETTINGS.part).map((p, i, all) => (all.length === 1 ? { name: a.name, bytes: p.bytes } : p)));
    }
    const fresh = src.length - this.heard;
    if (fresh > 0 || (final && !this.soundParts.length)) {
      const pcm = src.slice(this.heard, src.length);
      const head = this.soundParts.length ? 0 : 44;
      const bytes = new Uint8Array(head + pcm.length * 2);
      if (head) bytes.set(wavHeader(this.rate, null));
      const v = new DataView(bytes.buffer);
      for (let i = 0; i < pcm.length; i++) v.setInt16(head + i * 2, pcm[i], true);
      const first = this.soundParts.length + 1;
      const parts = splitParts("sound.wav", bytes, TEST_SETTINGS.part).map((p, i) => ({ name: `sound.wav.${String(first + i).padStart(3, "0")}`, bytes: p.bytes }));
      for (const p of parts) this.soundParts.push(p.name);
      files.push(...parts);
      this.heard = src.length;
    }
    const session = {
      id: this.id,
      context: this.context,
      sound: { rate: this.rate, startTime: this.startTime, seconds: this.heard / this.rate, parts: this.soundParts.slice(), header: "sizes left open: fill them in after joining" },
      statusNames: Object.keys(STATUS),
      timeline: this.cols,
      events: this.events,
      pictures: this.pictures.map(({ t, why, name }) => ({ t, why, name })),
      attached: this.attached.map((a) => a.name),
      finished: !!final,
    };
    files.unshift({ name: "session.json", bytes: new TextEncoder().encode(JSON.stringify(session)) });
    for (const f of files) this.sizes.set(f.name, f.bytes.length);
    return files;
  }

  manifest() {
    const seconds = this.heard ? this.heard / this.rate : this.seconds;
    return { id: this.id, created: this.created, seconds: Math.round(seconds), files: [...this.sizes].map(([name, size]) => ({ name, size })) };
  }

  // The rest, at Stop: { id, manifest (every file of the session), files (those not handed out by an earlier flush) }
  package(rec = {}) {
    const files = this.flush(rec, true);
    return { id: this.id, manifest: this.manifest(), files };
  }
}

// The recorder, or a plain list of chunks (tests), as { length, rate, startTime, slice(from, to) }
function soundSource(rec) {
  if (typeof rec.slice === "function") return rec;
  const all = joinInt16(rec.chunks || []);
  return { length: all.length, rate: rec.rate || 16000, startTime: rec.startTime ?? 0, slice: (a, b) => all.subarray(a, b) };
}

// A WAV header for 16-bit mono; dataBytes null leaves the sizes open (0xFFFFFFFF: "until the end of the file")
export function wavHeader(rate, dataBytes) {
  const out = new Uint8Array(44);
  const v = new DataView(out.buffer);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) out[o + i] = s.charCodeAt(i); };
  const open = dataBytes == null;
  str(0, "RIFF"); v.setUint32(4, open ? 0xffffffff : 36 + dataBytes, true); str(8, "WAVE");
  str(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, "data"); v.setUint32(40, open ? 0xffffffff : dataBytes, true);
  return out;
}

// After joining sound.wav.001, .002, ...: the header's sizes filled in
export function closeWav(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length >= 44) { v.setUint32(4, bytes.length - 8, true); v.setUint32(40, bytes.length - 44, true); }
  return bytes;
}

export function joinInt16(chunks) {
  let n = 0;
  for (const c of chunks) n += c.length;
  const out = new Int16Array(n);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

// 16-bit mono WAV
export function wavBytes(int16, rate) {
  const out = new Uint8Array(44 + int16.length * 2);
  out.set(wavHeader(rate, int16.length * 2));
  const v = new DataView(out.buffer);
  for (let i = 0; i < int16.length; i++) v.setInt16(44 + i * 2, int16[i], true);
  return out;
}

// A file cut into parts of at most `max` bytes: name.001, name.002, ... (rejoined in order)
export function splitParts(name, bytes, max = TEST_SETTINGS.part) {
  const parts = [];
  for (let at = 0, k = 1; at < bytes.length || k === 1; at += max, k++) {
    parts.push({ name: `${name}.${String(k).padStart(3, "0")}`, bytes: bytes.subarray(at, Math.min(bytes.length, at + max)) });
    if (at + max >= bytes.length) break;
  }
  return parts;
}
