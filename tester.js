// Test sessions (tester builds only: the iPad app built from Xcode turns this on; the App Store app and the website
// never do). Each Follow session's package (engine/testsession.js) waits on the iPad until it is sent to the test box
// on the reading server (server/testbox.mjs), one session and one file at a time, only while the app is idle.
import { loadLesson, saveLesson, forgetLesson } from "./store.js";

export const TESTER = { maxWaiting: 5, keyItem: "pt-test-key" };

export class Tester {
  constructor({ url, idle = () => true, onChange = () => {} }) {
    this.url = url;
    this.idle = idle;
    this.onChange = onChange;
    this.busy = false;
    this.status = { waiting: 0, last: null, error: null, sending: null, check: null };
    this.refresh();
  }

  get key() { try { return localStorage.getItem(TESTER.keyItem) || ""; } catch { return ""; } }
  set key(v) { try { localStorage.setItem(TESTER.keyItem, String(v || "").trim()); } catch {} this.status.error = null; this.status.check = null; this.onChange(this.status); }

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
        text = r.status === 403 ? "The test box doesn't accept this password: it was set up with another one." : msg || `The test box said ${r.status}.`;
      }
    } catch { text = "Password saved. Couldn't reach the test box to check it (offline?)."; ok = null; }
    if (key !== this.key) return null; // changed meanwhile
    this.status.check = { ok, text };
    if (ok) this.status.error = null;
    this.onChange(this.status);
    return ok;
  }

  async queue() { const q = await loadLesson("tester|queue").catch(() => null); return Array.isArray(q) ? q : []; }

  async refresh() {
    this.status.waiting = (await this.queue()).length;
    this.onChange(this.status);
  }

  // A finished session: kept on the iPad until it's sent (the oldest dropped past maxWaiting)
  async keep(pkg) {
    await saveLesson(`tester|${pkg.id}`, { manifest: pkg.manifest, files: pkg.files, sent: [] });
    const q = (await this.queue()).filter((id) => id !== pkg.id);
    q.push(pkg.id);
    while (q.length > TESTER.maxWaiting) await forgetLesson(`tester|${q.shift()}`).catch(() => {});
    await saveLesson("tester|queue", q);
    await this.refresh();
  }

  async call(path, opts = {}) {
    return fetch(`${this.url}/v1/test/sessions${path}`, { ...opts, headers: { "X-ScoreAtlas-Test": this.key, ...(opts.headers || {}) } });
  }

  // Send what's waiting: returns how many sessions were sent
  async send() {
    if (this.busy) return 0;
    if (!this.key) { this.status.error = "Type the test password to send sessions."; this.onChange(this.status); return 0; }
    if (typeof navigator !== "undefined" && navigator.onLine === false) return 0;
    this.busy = true;
    let sent = 0;
    try {
      for (const id of await this.queue()) {
        if (!this.idle()) break;
        const s = await loadLesson(`tester|${id}`);
        if (!s) { await this.drop(id); continue; }
        this.status.sending = id;
        this.onChange(this.status);
        for (const f of s.files) {
          if (s.sent.includes(f.name)) continue;
          if (!this.idle()) return sent;
          const r = await this.call(`/${id}/files/${encodeURIComponent(f.name)}`, { method: "PUT", body: f.bytes });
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
      this.status.error = "Couldn't reach the test box; it tries again later.";
    } finally {
      this.busy = false;
      this.status.sending = null;
      await this.refresh();
    }
    return sent;
  }

  async failed(r, sent) {
    let msg = "";
    try { msg = (await r.json()).error || ""; } catch {}
    this.status.error = r.status === 403 ? "That isn't the test password (check it in Settings → Testing)." : msg || `The test box said ${r.status}; it tries again later.`;
    return sent;
  }

  async drop(id) {
    await forgetLesson(`tester|${id}`).catch(() => {});
    await saveLesson("tester|queue", (await this.queue()).filter((x) => x !== id));
  }
}
