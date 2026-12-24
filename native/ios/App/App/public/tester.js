// Test sessions (tester builds only: the iPad app built from Xcode turns this on; the App Store app and the website
// never do). Each Follow session's package (engine/testsession.js) waits on the iPad until it is sent to the test box
// on the reading server (server/testbox.mjs), one session and one file at a time, only while the app is idle.
import { loadLesson, saveLesson, forgetLesson } from "./store.js";

export const TESTER = { maxWaiting: 5, keyItem: "pt-test-key" };

export class Tester {
  constructor({ url, idle = () => true, onChange = () => {}, background = null }) {
    this.url = url;
    this.idle = idle;
    this.onChange = onChange;
    this.busy = false;
    this.chains = new Map();
    this.background = background; // the native background sender (ScoreAtlasDev on the iPad), or null
    this.status = { waiting: 0, last: null, error: null, sending: null, check: null, kept: null, keepError: null, handed: null, background: null };
    this.refresh();
  }

  get key() { try { return localStorage.getItem(TESTER.keyItem) || ""; } catch { return ""; } }
  set key(v) {
    try { localStorage.setItem(TESTER.keyItem, String(v || "").trim()); } catch {}
    this.status.error = null;
    this.status.check = null;
    if (this.background) this.background.setKey({ key: this.key }).catch(() => {}); // sessions waiting on a wrong password
    this.onChange(this.status);
  }

  // Ask the test box whether it takes this password (the first password of 12+ characters it ever sees claims it)
  async check() {
    const key = this.key;
    if (!key) { this.status.check = null; this.onChange(this.status); return null; }
    this.status.check = { ok: null, text: "Checking the password with the test box…" };
    this.onChange(this.status);
    let ok = false, text;
    try {
      const r = await this.call("");
      if (r.ok) { ok = true; text = "Password saved: the test box accepts it."; }
      else {
        let msg = "";
        try { msg = (await r.json()).error || ""; } catch {}
        text = r.status === 403 ? "The test box doesn’t accept this password: it was set up with another one." : msg || `The test box said ${r.status}.`;
      }
    } catch { text = "Password saved. Couldn’t reach the test box to check it (offline?)."; ok = null; }
    if (key !== this.key) return null; // changed meanwhile
    this.status.check = { ok, text };
    if (ok) this.status.error = null;
    this.onChange(this.status);
    return ok;
  }

  async queue() { const q = await loadLesson("tester|queue").catch(() => null); return Array.isArray(q) ? q : []; }
  async opened() { const q = await loadLesson("tester|open").catch(() => null); return Array.isArray(q) ? q : []; }

  async refresh() {
    this.status.waiting = (await this.queue()).length;
    this.onChange(this.status);
  }

  // One step at a time per session (a flush while the last one is still being written waits for it)
  serial(id, fn) {
    const prev = this.chains.get(id) || Promise.resolve();
    const next = prev.catch(() => {}).then(fn);
    this.chains.set(id, next);
    return next;
  }

  // Files of a session being recorded (or finished), each its own record: tester|<id>|<name>; tester|<id> holds what's
  // there (sizes) and, once finished, the manifest. Saved as the pianist plays, so a session is never lost whole.
  save(id, files, info = {}) {
    return this.serial(id, async () => {
      const h = (await loadLesson(`tester|${id}`)) || { sizes: {}, sent: [], open: true, started: Date.now() };
      for (const f of files) {
        await saveLesson(`tester|${id}|${f.name}`, f.bytes);
        h.sizes[f.name] = f.bytes.length;
      }
      Object.assign(h, info, { saved: Date.now() });
      await saveLesson(`tester|${id}`, h);
      if (h.open) {
        const o = await this.opened();
        if (!o.includes(id)) { o.push(id); await saveLesson("tester|open", o); }
      }
    });
  }

  // A session done: queued for sending (the oldest dropped past maxWaiting)
  finish(id, manifest, how = "stop") {
    return this.serial(id, async () => {
      const h = await loadLesson(`tester|${id}`);
      if (!h) return;
      h.manifest = manifest || { id, created: new Date(h.started || Date.now()).toISOString(), seconds: h.seconds || 0, files: Object.entries(h.sizes).map(([name, size]) => ({ name, size })) };
      h.open = false;
      h.how = how;
      await saveLesson(`tester|${id}`, h);
      await saveLesson("tester|open", (await this.opened()).filter((x) => x !== id));
      const q = (await this.queue()).filter((x) => x !== id);
      q.push(id);
      while (q.length > TESTER.maxWaiting) await this.forget(q.shift());
      await saveLesson("tester|queue", q);
      this.status.kept = { id, at: Date.now(), seconds: h.manifest.seconds, how };
      this.status.keepError = null;
      await this.refresh();
    });
  }

  // A finished session in one piece (tests; sessions kept before 2026-12-18 were kept this way)
  async keep(pkg) {
    await this.save(pkg.id, pkg.files, { open: false });
    await this.finish(pkg.id, pkg.manifest);
  }

  // Sessions left open (the app closed, crashed or was stopped by the system while following): what was saved is
  // queued as it is (its session.json is from the last save). current: the session being recorded now, left alone.
  async recover(current = null) {
    let n = 0;
    for (const id of await this.opened()) {
      if (id === current) continue;
      const h = await loadLesson(`tester|${id}`);
      if (!h || !Object.keys(h.sizes || {}).length) { await saveLesson("tester|open", (await this.opened()).filter((x) => x !== id)); continue; }
      await this.finish(id, null, "recovered");
      n++;
    }
    return n;
  }

  async forget(id) {
    const h = await loadLesson(`tester|${id}`).catch(() => null);
    for (const name of Object.keys((h && h.sizes) || {})) await forgetLesson(`tester|${id}|${name}`).catch(() => {});
    await forgetLesson(`tester|${id}`).catch(() => {});
    const o = await this.opened();
    if (o.includes(id)) await saveLesson("tester|open", o.filter((x) => x !== id));
  }

  async bytesOf(id, h, name) {
    if (Array.isArray(h.files)) { const f = h.files.find((x) => x.name === name); return f ? f.bytes : null; } // kept before 2026-12-18
    return loadLesson(`tester|${id}|${name}`);
  }

  async call(path, opts = {}) {
    return fetch(`${this.url}/v1/test/sessions${path}`, { ...opts, headers: { "X-ScoreAtlas-Test": this.key, ...(opts.headers || {}) } });
  }

  // Send what's waiting: returns how many sessions were sent (or handed to background sending)
  async send() {
    if (this.busy) return 0;
    if (!this.key) { this.status.error = "Type the test password to send sessions."; this.onChange(this.status); return 0; }
    if (!this.background && typeof navigator !== "undefined" && navigator.onLine === false) return 0;
    this.busy = true;
    let sent = 0;
    try {
      for (const id of await this.queue()) {
        if (!this.idle()) break;
        const s = await loadLesson(`tester|${id}`);
        if (!s || !s.manifest) { await this.drop(id); continue; }
        this.status.sending = id;
        this.onChange(this.status);
        if (this.background) { // iOS sends it, even with the app closed (native/plugins/tester-upload)
          if (!(await this.handOver(id, s))) return sent;
          sent++;
          continue;
        }
        for (const f of s.manifest.files) {
          if (s.sent.includes(f.name)) continue;
          if (!this.idle()) return sent;
          const bytes = await this.bytesOf(id, s, f.name);
          if (!bytes) { s.manifest.files = s.manifest.files.filter((x) => x.name !== f.name); continue; } // lost: send the rest
          const r = await this.call(`/${id}/files/${encodeURIComponent(f.name)}`, { method: "PUT", body: bytes });
          if (!r.ok) return this.failed(r, sent);
          s.sent.push(f.name);
          await saveLesson(`tester|${id}`, s); // a dropped connection carries on with the next file
        }
        const r = await this.call(`/${id}/done`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(s.manifest) });
        if (r.status === 409) { s.sent = []; await saveLesson(`tester|${id}`, s); return this.failed(r, sent); } // send it again whole
        if (!r.ok) return this.failed(r, sent);
        await this.drop(id);
        sent++;
        this.status.last = { id, at: Date.now(), seconds: s.manifest.seconds };
        this.status.error = null;
      }
    } catch (e) {
      this.status.error = "Couldn’t reach the test box; it tries again later.";
    } finally {
      this.busy = false;
      this.status.sending = null;
      await this.refresh();
      if (this.background) await this.backgroundStatus();
    }
    return sent;
  }

  // Background sending (ScoreAtlasDev on the iPad): each file copied to the app's own folder, then iOS uploads them
  // (the manifest first, with ?wait=1: the test box lists the session once every file is there) and keeps going with
  // the app in the background or closed. The session then leaves this queue.
  async handOver(id, s) {
    const P = this.background;
    s.handed = s.handed || [];
    for (const f of s.manifest.files) {
      if (s.handed.includes(f.name)) continue;
      if (!this.idle()) return false;
      const bytes = await this.bytesOf(id, s, f.name);
      if (!bytes) { s.manifest.files = s.manifest.files.filter((x) => x.name !== f.name); continue; }
      await P.add({ id, name: f.name, data: toBase64(bytes) });
      s.handed.push(f.name);
      await saveLesson(`tester|${id}`, s);
    }
    await P.submit({ id, url: `${this.url}/v1/test/sessions`, key: this.key, manifest: JSON.stringify(s.manifest) });
    await this.drop(id);
    this.status.handed = { id, at: Date.now(), seconds: s.manifest.seconds };
    this.status.error = null;
    return true;
  }

  async backgroundStatus() {
    if (!this.background) return null;
    try {
      const st = await this.background.status();
      this.status.background = st;
      const done = (st.sent || []).filter((x) => x.at);
      if (done.length) { const d = done[done.length - 1]; this.status.last = { id: d.id, at: d.at, seconds: d.seconds }; }
      this.onChange(this.status);
      return st;
    } catch { return null; }
  }

  async failed(r, sent) {
    let msg = "";
    try { msg = (await r.json()).error || ""; } catch {}
    this.status.error = r.status === 403 ? "That isn’t the test password (check it in Settings → Testing)." : msg || `The test box said ${r.status}; it tries again later.`;
    return sent;
  }

  async drop(id) {
    await this.forget(id);
    await saveLesson("tester|queue", (await this.queue()).filter((x) => x !== id));
  }
}

// bytes → base64, in pieces (a whole 8 MB part at once would overflow String.fromCharCode's arguments)
export function toBase64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
