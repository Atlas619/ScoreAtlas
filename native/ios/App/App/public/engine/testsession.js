// Test sessions (tester builds only, see docs/superpowers/specs/2026-12-16-tester-sessions-design.md): what the app
// showed while following, recorded so Claude can line it up with the playing. No browser APIs: the app fills it in,
// tests run it in Node.
//
//   const tape = new SessionTape({ piece, version, ... });
//   tape.sample(t, { page, pages, bar, status, pos, played });   // every 0.1 s (t: the audio clock, seconds)
//   tape.event(t, "turn", { page, how });                          // page turns, I'm here, Stop
//   tape.picture(t, "turn", jpegBytes);                            // the screen as it looked
//   const { id, manifest, files } = tape.package({ chunks, rate, startTime });

export const TEST_SETTINGS = {
  every: 0.1, // seconds between samples
  minSeconds: 20, // shorter sessions aren't kept
  part: 8e6, // bytes per uploaded file (the server takes 12 MB at most)
  maxPictures: 200,
};

const STATUS = { waiting: 0, searching: 1, following: 2, finished: 3 };

export class SessionTape {
  constructor(context = {}) {
    this.context = context;
    this.id = `${new Date().toISOString().slice(0, 19).replace(/[-:T]/g, "")}-${Math.random().toString(36).slice(2, 8)}`;
    this.cols = { t: [], page: [], page2: [], bar: [], status: [], unsure: [], pos: [], played: [] };
    this.events = [];
    this.pictures = []; // { t, why, name, bytes }
    this.attached = []; // { name, bytes }: the sheet music it followed
    this.lastT = -Infinity;
  }

  // one moment: page (first page showing), pages (a second page side by side, or 0), bar (highlighted measure, -1 none),
  // status (the follower's), unsure, pos (frame in the reference), played (played-order bar)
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
    return true;
  }

  event(t, kind, data = {}) { this.events.push({ t: Math.round(t * 100) / 100, kind, ...data }); }

  picture(t, why, bytes) {
    if (!bytes || this.pictures.length >= TEST_SETTINGS.maxPictures) return null;
    const name = `pic-${String(this.pictures.length + 1).padStart(3, "0")}-${String(why).replace(/[^a-z0-9]+/gi, "-")}.jpg`;
    this.pictures.push({ t: Math.round(t * 100) / 100, why, name, bytes });
    return name;
  }

  attach(name, bytes) { if (bytes && /^[A-Za-z0-9._-]+$/.test(name)) this.attached.push({ name, bytes }); }

  get seconds() { const t = this.cols.t; return t.length ? t[t.length - 1] - t[0] : 0; }

  // Everything to send: session.json (context, timeline, events, pictures' times), the pictures, the sound in parts
  package({ chunks = [], rate = 16000, startTime = 0 } = {}) {
    const files = [];
    const sound = wavBytes(joinInt16(chunks), rate);
    const parts = splitParts("sound.wav", sound, TEST_SETTINGS.part);
    const heard = (sound.length - 44) / 2 / rate;
    for (const p of this.pictures) files.push({ name: p.name, bytes: p.bytes });
    for (const a of this.attached) files.push(...splitParts(a.name, a.bytes, TEST_SETTINGS.part).map((p, i, all) => (all.length === 1 ? { name: a.name, bytes: p.bytes } : p)));
    const session = {
      id: this.id,
      context: this.context,
      sound: { rate, startTime, seconds: heard, parts: parts.map((p) => p.name) },
      statusNames: Object.keys(STATUS),
      timeline: this.cols,
      events: this.events,
      pictures: this.pictures.map(({ t, why, name }) => ({ t, why, name })),
      attached: this.attached.map((a) => a.name),
    };
    files.unshift({ name: "session.json", bytes: new TextEncoder().encode(JSON.stringify(session)) });
    files.push(...parts);
    const manifest = { id: this.id, created: new Date().toISOString(), seconds: Math.round(chunks.length ? heard : this.seconds), files: files.map((f) => ({ name: f.name, size: f.bytes.length })) };
    return { id: this.id, manifest, files };
  }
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
  const v = new DataView(out.buffer);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) out[o + i] = s.charCodeAt(i); };
  str(0, "RIFF"); v.setUint32(4, 36 + int16.length * 2, true); str(8, "WAVE");
  str(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, "data"); v.setUint32(40, int16.length * 2, true);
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
