// The scanner (docs/scanner.md): the camera finds the page, says what to change, takes the picture by itself; the page is cut out, made flat,
// evenly lit and checked for whether its notes can be read. Photos chosen from the library go the same way. Nothing leaves the device.
//   camera: the live picture · pages: all pages, to put in order · page: one page large · corners: its corners by hand
import { PageGrid, pagesToPdf } from "./pages.js";
import { Live, LIVE } from "./engine/scanlive.js";
import { photoFault } from "./engine/photocheck.js";
import { saveScan, loadScan, clearScan } from "./store.js";
import { arrive, calm, glide, pills, ROWS, say } from "./motion.js";

const icon = (n) => `<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const SCREENS = `
<div class="sc-camera">
  <div class="sc-view"><video playsinline muted autoplay></video><svg class="sc-lines" aria-hidden="true"><path/><path/></svg><div class="sc-flash"></div></div>
  <div class="sc-top"><button class="round sc-close" type="button" aria-label="Close">${icon("x")}</button><span class="sc-mid"><p class="sc-tip" role="status"></p><button class="btn small sc-anyway" type="button" hidden>Keep it anyway</button></span>
    <span class="sc-switches"><button class="round sc-light" type="button" aria-label="Light" aria-pressed="false" hidden>${icon("flash")}</button><button class="btn sc-auto" type="button" aria-pressed="true">Auto</button></span></div>
  <div class="sc-bar"><button class="sc-tray" type="button" aria-label="See the pages" hidden><img alt=""><b></b></button><button class="sc-photos" type="button">${icon("photo")}<span>Photos</span></button>
    <button class="sc-shutter" type="button" aria-label="Take the picture"><svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="37"/><circle class="sc-ring" cx="40" cy="40" r="37" pathLength="1"/></svg></button><button class="btn primary sc-done" type="button" hidden>Done</button></div>
  <div class="sc-none" hidden><b></b><p></p><span><button class="btn primary sc-again" type="button">Try again</button><button class="btn sc-photos" type="button">Choose photos</button></span></div>
</div>
<div class="sc-pages">
  <div class="sc-head"><button class="btn plain sc-close" type="button">Close</button><h2>Pages</h2><button class="btn primary sc-save" type="button">Save</button></div>
  <div class="sc-row"><input class="sc-name" type="text" aria-label="Name of the piece" autocomplete="off" enterkeyhint="done"><span class="sc-adds"><button class="btn small sc-more" type="button">${icon("camera")}<span>Scan more</span></button><button class="btn small sc-photos" type="button">${icon("photo")}<span>Photos</span></button></span></div>
  <p class="note sc-info" role="status"></p>
  <div class="pe-grid sc-grid"></div>
  <button class="btn plain sc-over" type="button">Delete all pages</button>
</div>
<div class="sc-page">
  <div class="sc-head"><button class="btn plain sc-back" type="button">${icon("left")}<span>Pages</span></button><h2></h2><span class="sc-turns"><button class="round sc-prev" type="button" aria-label="Page before">${icon("left")}</button><button class="round sc-next" type="button" aria-label="Next page">${icon("right")}</button></span></div>
  <div class="sc-fault" hidden>${icon("info")}<p></p><span><button class="btn primary small sc-now" type="button">Scan it now</button><button class="btn small sc-keep" type="button">Keep it anyway</button></span></div>
  <div class="sc-look" tabindex="0"><img alt=""></div>
  <div class="sc-tools" role="group" aria-label="This page"><button class="btn small" type="button" data-do="retake">${icon("camera")}<span>Retake</span></button><button class="btn small" type="button" data-do="corners">${icon("crop")}<span>Corners</span></button><button class="btn small" type="button" data-do="turn">${icon("turnr")}<span>Turn</span></button>
    <span class="segmented" role="group" aria-label="Look"><button type="button" data-look="clean">Clean</button><button type="button" data-look="photo">Photo</button></span><button class="btn small" type="button" data-do="delete">${icon("trash")}<span>Delete</span></button></div>
</div>
<div class="sc-corners">
  <div class="sc-head"><button class="btn plain sc-cancel" type="button">Cancel</button><h2>Corners</h2><button class="btn primary sc-ok" type="button">Done</button></div>
  <p class="note">Drag each dot onto a corner of the page.</p>
  <div class="sc-photo"><canvas></canvas><svg aria-hidden="true" preserveAspectRatio="none"><path/></svg><canvas class="sc-loupe" width="264" height="264" hidden></canvas></div>
  <div class="sc-tools"><button class="btn small sc-whole" type="button">Use the whole photo</button></div>
</div>
<input class="sc-file" type="file" accept="image/*" multiple hidden>`;

// why a photo isn't used: short on the page, and what to do about it
const FAULTS = {
  blur: ["Blurry", "This photo is blurry, so notes would be read wrongly."],
  far: ["Too small", "The page is too small in this photo to read the notes. Move closer."],
  dark: ["Too dark", "This photo is too dark to read the notes. Move somewhere brighter."],
  shadow: ["Shadow", "A strong shadow hides part of the notes."],
  tilt: ["Too slanted", "This photo was taken too much from the side."],
  open: ["Can’t be opened", "This device can’t show this photo."],
};
const AGAIN = { blur: "Blurry. Once more, hold still", far: "Too far away. Move closer", dark: "Too dark. Move somewhere brighter", shadow: "There’s a shadow on the notes. Once more", tilt: "Too slanted. Hold it flat above the page", open: "That didn’t work. Once more" };
const WHOLE = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
const wait = (ms) => new Promise((next) => setTimeout(next, ms));
const path = (q, w, h) => `M${q.map((p) => `${(p.x * w).toFixed(1)} ${(p.y * h).toFixed(1)}`).join("L")}Z`;
const day = () => new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" });
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

// a worker that is asked and answers; `step`: called with an early part of the answer
class Helper {
  constructor(numbers) {
    this.asked = new Map(); this.n = 0; this.worker = new Worker(new URL("scanworker.js", import.meta.url), { type: "module" });
    this.worker.onmessage = ({ data }) => { const q = this.asked.get(data.id); if (!q) return; if (data.step) { if (q.step) q.step(data); return; } this.asked.delete(data.id); if (data.error) q.no(new Error(data.error)); else q.yes(data); };
    this.worker.onerror = (e) => { e.preventDefault(); this.end(e.message || "the scanner’s helper stopped"); };
    this.ready = this.ask({ task: "net", buf: numbers }); this.ready.catch(() => {});
  }
  ask(what, move = [], step) { return new Promise((yes, no) => { if (this.over) { no(new Error(this.over)); return; } const id = ++this.n; this.asked.set(id, { yes, no, step }); this.worker.postMessage({ ...what, id }, move); }); }
  end(why = "closed") { this.over = why; this.worker.terminate(); for (const q of this.asked.values()) q.no(new Error(why)); this.asked.clear(); }
}

// a photo's pixels (turned as the camera was held), at most `side` along its longer side
async function decode(blob, side = 4096) {
  const url = URL.createObjectURL(blob), im = new Image(), c = document.createElement("canvas");
  try {
    im.src = url; await im.decode(); const k = Math.min(1, side / Math.max(im.naturalWidth, im.naturalHeight)); c.width = Math.max(1, Math.round(k * im.naturalWidth)); c.height = Math.max(1, Math.round(k * im.naturalHeight));
    const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(im, 0, 0, c.width, c.height); return { rgba: x.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height };
  } finally { c.width = c.height = 0; URL.revokeObjectURL(url); } // (an iPad needs the memory back at once)
}
// the shutter's sound (owner, 2026-12-25), made here: two clicks of a few damped tones and a little noise, the second one lower and softer
export function shutterSound(rate) {
  const x = new Float32Array(Math.round(0.14 * rate)); let seed = 3; const noise = () => 2 * ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) - 1;
  for (const [at, loud, k] of [[0.002, 0.5, 1], [0.068, 0.34, 0.82]]) for (let i = Math.round(at * rate); i < x.length; i++) {
    const t = i / rate - at, tone = (f, low) => Math.sin(2 * Math.PI * f * k * t) * Math.exp(-t / low);
    x[i] += loud * Math.min(1, t / 0.0004) * (0.5 * tone(180, 0.011) + 0.45 * tone(1850, 0.005) + 0.35 * tone(3100, 0.004) + 0.25 * tone(5200, 0.003) + 0.5 * noise() * Math.exp(-t / 0.0045));
  }
  return x;
}
async function encode(rgba, w, h) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").putImageData(new ImageData(rgba, w, h), 0, 0);
  const blob = await new Promise((done) => c.toBlob(done, "image/jpeg", 0.85)); c.width = c.height = 0; if (!blob) throw new Error("not enough memory for this page"); return blob;
}

const VIEWS = ["camera", "pages", "page", "corners"]; // (each deeper than the one before: it comes in from the right, and the one before from the left)
export class Scanner extends PageGrid {
  // onSave(bytes, name): keeps the PDF as a new piece, true when it is kept; toast; awake(on): keeps the screen on; device: "iPad", "phone" ...
  constructor({ onSave, toast, awake = () => {}, device = "iPad" }) {
    super(); Object.assign(this, { onSave, toast, awake, device, items: [], session: 0, view: null });
    const el = (this.el = document.createElement("section")); el.className = "scanner"; el.hidden = true; el.setAttribute("aria-label", "Scanner"); el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.innerHTML = SCREENS; document.body.append(el); pills(el.querySelectorAll(ROWS));
    const $ = (this.$ = (s) => el.querySelector(s)), on = (s, f) => el.querySelectorAll(s).forEach((b) => b.addEventListener("click", f));
    this.video = $("video"); this.tip = $(".sc-tip"); this.grid = $(".sc-grid"); this.panel = $(".sc-pages"); this.name = $(".sc-name"); this.file = $(".sc-file"); this.small = document.createElement("canvas"); this.piece = document.createElement("canvas"); this.piece.width = this.piece.height = 320;
    try { this.auto = localStorage.getItem("pt-scan-auto") !== "0"; } catch { this.auto = true; }
    on(".sc-close", () => this.leave()); on(".sc-photos", () => this.file.click()); on(".sc-shutter", () => this.shoot()); on(".sc-done, .sc-tray", () => this.show("pages")); on(".sc-again", () => this.camera(this.slot)); on(".sc-more", () => this.camera()); on(".sc-save", () => this.save());
    on(".sc-anyway", () => { const f = this.anyway; this.offer(null); if (f) f(); });
    on(".sc-auto", () => { this.auto = !this.auto; try { localStorage.setItem("pt-scan-auto", this.auto ? "1" : "0"); } catch {} this.showAuto(); });
    on(".sc-light", async () => { const b = $(".sc-light"), lit = b.getAttribute("aria-pressed") !== "true"; try { await this.track.applyConstraints({ advanced: [{ torch: lit }] }); b.setAttribute("aria-pressed", String(lit)); } catch {} });
    on(".sc-over", (e) => { const b = e.currentTarget; if (b.dataset.armed) { this.drop(); this.camera(); } else { b.dataset.armed = "1"; say(b, "Tap again to delete all pages"); setTimeout(() => this.calmDown(), 3000); } });
    on(".sc-back", () => this.show("pages")); on(".sc-prev", () => this.turnTo(-1)); on(".sc-next", () => this.turnTo(1)); on(".sc-now", () => this.camera(this.at)); on(".sc-keep", () => this.keep(this.at));
    on("[data-look]", (e) => { const it = this.at, look = e.currentTarget.dataset.look; if (it.look !== look) this.redo(it, { look }); });
    on("[data-do]", (e) => { const it = this.at; ({ retake: () => this.camera(it), corners: () => this.corners(it), turn: () => { it.rot = (it.rot + 90) % 360; this.showPage(); this.keepDraft(); }, delete: () => this.remove(it) })[e.currentTarget.dataset.do](); });
    on(".sc-cancel", () => this.show("page")); on(".sc-ok", () => { const it = this.at; this.show("page"); this.redo(it, { corners: this.quad.map((p) => ({ ...p })), fault: null }); }); on(".sc-whole", () => { this.quad = WHOLE.map((_, i) => ({ ...WHOLE[(i - this.at.way + 4) % 4] })); this.drawQuad(); });
    this.file.addEventListener("change", () => { const files = [...this.file.files]; this.file.value = ""; if (files.length) this.photos(files); });
    this.name.addEventListener("input", () => this.keepDraft()); this.name.addEventListener("keydown", (e) => { if (e.key === "Enter") this.name.blur(); });
    $(".sc-look").addEventListener("click", (e) => this.zoom(e)); this.swipes(); this.handles(); this.dragging();
    document.addEventListener("visibilitychange", () => { if (!document.hidden && this.view === "camera" && this.track && (this.track.readyState === "ended" || this.track.muted)) this.camera(this.slot); });
  }
  get isOpen() { return !this.el.hidden; }

  // into: { add(bytes), word } puts the pages into the piece that is open in Edit pages; files: photos to begin with
  async open({ into = null, files = null } = {}) {
    if (this.isOpen) { if (files) { await this.starting; if (this.isOpen) this.photos(files); } return; }
    await (this.starting = this.start(into, files));
  }
  async start(into, files) {
    const begin = (on) => { this.begun = on; for (const b of this.el.querySelectorAll(".sc-photos, .sc-more, .sc-name")) b.disabled = !on; }; begin(false); // (photos wait for the helper, and nothing is written before the last scan was looked for)
    this.soundOn(); this.back = document.activeElement; this.into = into; this.el.hidden = false; for (const e of document.querySelectorAll(".app")) e.inert = true;
    this.items = []; this.queue = Promise.resolve(); this.named = null; this.name.value = `Scan, ${day()}`; this.name.hidden = !!into; this.$(".sc-save").textContent = into ? "Add" : "Save"; this.loose = !!into; this.live = null; this.awake(true); this.show(files ? "pages" : "camera"); this.showTip({ words: "One moment…", what: "look" }); const turn = (this.turn = (this.turn || 0) + 1), gone = () => turn !== this.turn || !this.isOpen;
    try { const buf = await (this.net ||= Promise.race([fetch(new URL("engine/pagenet.bin", import.meta.url)).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }), wait(20000).then(() => { throw new Error("slow"); })])); if (gone()) return; this.numbers = buf; this.eye = new Helper(buf); this.hand = new Helper(buf); } catch { this.net = null; if (gone()) return; this.close(); this.toast("The scanner couldn’t start. Check the internet connection and try again", 4000); return; }
    let old = null; if (!into) try { old = await loadScan(); } catch { this.loose = true; } if (gone()) return; if (this.parked && !into) { old = this.parked; this.parked = null; } begin(true); // (the storage didn't answer: what may be in it isn't written over)
    if (old && old.items.length) { this.restore(old); if (!files) { this.show("pages"); this.say("Your last scan wasn’t saved yet. Here it is."); return; } }
    if (files) this.photos(files); else this.camera();
  }

  // what would be lost (pages for the piece in Edit pages, photos not checked yet): leaving without it is asked twice
  leave() { const { items } = this, more = !!items.coming; if (!(more || (this.into && items.length)) || this.leaving) { this.close(); return; } this.leaving = true; setTimeout(() => { this.leaving = false; }, 3000); this.toast(`${more ? "Still checking" : "Not added yet"}. ${this.view === "pages" ? "Tap Close again" : "Close again"} to leave without ${more ? (items.coming === 1 ? "the last photo" : "the other photos") : items.length === 1 ? "this page" : "these pages"}`, 3000); }
  close() {
    this.stopCamera(); if (this.ctx) this.ctx.suspend().catch(() => {}); clearTimeout(this.draftTimer); if (this.items.length && !this.into) { const kept = { name: this.name.value, items: this.items }, park = () => { this.parked = kept; this.toast("There’s no room to keep this scan. Its pages stay here until you close the app", 5000); }; if (this.loose) park(); else this.writeDraft().catch(park); } // (it is there when the scanner is opened again)
    this.leaving = false; this.el.hidden = true; this.view = null; for (const e of document.querySelectorAll(".app")) e.inert = false; for (const h of [this.eye, this.hand]) if (h) h.end(); for (const it of this.items) if (it.url) URL.revokeObjectURL(it.url);
    this.items = []; this.eye = this.hand = null; this.awake(false); if (this.back && this.back.isConnected) this.back.focus({ preventScroll: true });
  }
  // Escape, and the keys of a page-turn pedal: while the camera is on, the pedal takes the picture
  key(e) {
    if (e.key === "Escape") { if (this.view === "corners") this.show("page"); else if (this.view === "page") this.show("pages"); else if (this.view === "camera" && this.items.length) this.show("pages"); else this.leave(); return true; }
    if (this.view === "camera" && ["PageDown", "ArrowRight", "ArrowDown", "PageUp", "ArrowLeft", "ArrowUp"].includes(e.key)) { e.preventDefault(); if (!e.repeat) this.shoot(); return true; }
    const i = this.view === "corners" ? this.dots.indexOf(e.target) : -1, s = e.shiftKey ? 0.02 : 0.002, g = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key]; if (i >= 0 && g) { this.moveDot(i, this.quad[i].x + g[0], this.quad[i].y + g[1]); return true; }
    if (this.view === "page" && (e.key === "ArrowRight" || e.key === "ArrowLeft")) { this.turnTo(e.key === "ArrowRight" ? 1 : -1); return true; }
    return false;
  }

  show(view) {
    const was = VIEWS.indexOf(this.view); if (view !== "camera") this.stopCamera(); this.view = this.el.dataset.view = view; this.calmDown(); if (was >= 0) arrive(this.$(`.sc-${view}`), VIEWS.indexOf(view) - was);
    if (view === "pages") { this.draw(); this.showInfo(); } if (view === "page") this.showPage(); if (view === "camera") { this.showTray(); this.showAuto(); }
    const first = { camera: ".sc-shutter", pages: ".sc-save", page: ".sc-back", corners: ".sc-dot" }[view]; this.$(first).focus({ preventScroll: true });
  }
  say(words) { this.$(".sc-info").textContent = words; }
  calmDown() { const b = this.$(".sc-over"); delete b.dataset.armed; say(b, "Delete all pages"); }
  drop() { for (const it of this.items) if (it.url) URL.revokeObjectURL(it.url); this.items = []; this.live = null; if (!this.loose) clearScan().catch(() => {}); }

  /* ---------- Camera ---------- */
  // slot: a page to be taken again; the new one goes to its place
  async camera(slot = null) {
    this.stopCamera(); const mine = this.session; this.slot = slot; this.misses = 0; this.show("camera"); this.$(".sc-none").hidden = true; const last = !slot && this.live && this.live.last; this.live = new Live({ auto: this.auto, device: this.device }); if (last) this.live.last = last; this.offer(null); // (the page taken last isn't taken again)
    this.showTip({ words: slot ? "Point the camera at the page to take again" : "Point the camera at the page", what: "look" });
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new DOMException("", "NotFoundError");
      await this.shot; if (mine !== this.session) return; const takes = !this.plain && "ImageCapture" in window && "takePhoto" in ImageCapture.prototype; // (Safari from 18.4 on; without it the picture is one of the video's, so that has to be large)
      const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: takes ? 1920 : 4032 }, height: { ideal: takes ? 1440 : 3024 } } });
      if (mine !== this.session) { for (const t of stream.getTracks()) t.stop(); return; }
      this.stream = stream; this.track = stream.getVideoTracks()[0]; this.video.srcObject = stream; await this.video.play().catch(() => {}); this.shutter = null;
      if (takes) try { const cap = new ImageCapture(this.track), can = await cap.getPhotoCapabilities(), W = can.imageWidth && can.imageWidth.max, H = can.imageHeight && can.imageHeight.max; if (W && H) { const k = Math.min(1, 4032 / Math.max(W, H)); this.shutter = { cap, size: { imageWidth: Math.round(W * k), imageHeight: Math.round(H * k) }, long: Math.round(Math.max(W, H) * k) }; } } catch {}
      this.live.cfg = this.shutter ? LIVE : { ...LIVE, edge: LIVE.only };
      if (mine !== this.session) return; const can = this.track.getCapabilities ? this.track.getCapabilities() : {}; this.$(".sc-light").hidden = !can.torch; this.$(".sc-light").setAttribute("aria-pressed", "false");
      this.look(mine);
    } catch (err) { if (mine === this.session) this.noCamera(err); }
  }
  stopCamera() { this.session++; const old = this.stream; if (old) Promise.resolve(this.shot).then(() => { for (const t of old.getTracks()) t.stop(); }); this.stream = this.track = this.shutter = null; this.video.srcObject = null; this.lines = null; this.offer(null); }
  noCamera(err) {
    const box = this.$(".sc-none"), no = err.name === "NotAllowedError" || err.name === "SecurityError", none = err.name === "NotFoundError" || err.name === "OverconstrainedError"; box.hidden = false; this.showTip({ words: "", what: "none" });
    box.querySelector("b").textContent = no ? "ScoreAtlas may not use the camera" : none ? "No camera found" : "The camera didn’t start";
    box.querySelector("p").textContent = no ? (window.Capacitor ? "Open the Settings app, choose Apps, then ScoreAtlas, and turn on Camera. Then come back and tap Try again." : "Allow the camera for this website in your browser’s settings, then tap Try again.") : none ? "You can choose photos of the pages instead." : "Another app may be using it. Close that app and try again.";
    this.$(".sc-again").hidden = none;
  }
  showAuto() { this.$(".sc-auto").setAttribute("aria-pressed", String(this.auto)); if (this.live) this.live.auto = this.auto; }
  showTip({ words, what }) { if (this.tip.textContent !== words) this.tip.textContent = words; this.tip.hidden = !words; this.$(".sc-camera").dataset.what = what; }
  offer(f) { this.anyway = f; this.$(".sc-anyway").hidden = !f; }
  showTray() { const n = this.items.filter((x) => !x.fault).length, last = [...this.items].reverse().find((x) => x.url), t = this.$(".sc-tray"); t.hidden = this.$(".sc-done").hidden = !this.items.length; t.querySelector("b").textContent = n; t.setAttribute("aria-label", `See the ${n === 1 ? "page" : `${n} pages`}`); const im = t.querySelector("img"); im.hidden = !last; if (last && im.src !== last.url) { im.src = last.url; im.style.transform = last.rot ? `rotate(${last.rot}deg)` : ""; } }

  // the live picture, about ten times a second: where the page is, one tip, and the picture taken by itself once all is good
  async look(mine) {
    const v = this.video, c = this.small, x = c.getContext("2d", { willReadFrequently: true }), px = this.piece.getContext("2d", { willReadFrequently: true }); let bad = 0; this.glideLines(mine);
    while (mine === this.session) {
      const t0 = performance.now(); if (!v.videoWidth || v.readyState < 2 || document.hidden) { await wait(100); continue; }
      const vw = v.videoWidth, vh = v.videoHeight, video = Math.max(vw, vh), k = 640 / video; c.width = Math.round(vw * k); c.height = Math.round(vh * k); x.drawImage(v, 0, 0, c.width, c.height); const { data } = x.getImageData(0, 0, c.width, c.height);
      // a piece of the page at the camera's full size, for how sharp it is; not always the same spot: some are empty
      let piece = null; const q = this.quad0; if (q) { const u = 0.3 + 0.4 * Math.random(), w = 0.25 + 0.5 * Math.random(), mix = (a) => (1 - w) * ((1 - u) * q[0][a] + u * q[1][a]) + w * ((1 - u) * q[3][a] + u * q[2][a]); px.drawImage(v, mix("x") * vw - 160, mix("y") * vh - 160, 320, 320, 0, 0, 320, 320); piece = { rgba: px.getImageData(0, 0, 320, 320).data, w: 320, h: 320 }; }
      let f; try { f = await this.eye.ask({ task: "live", rgba: data, w: c.width, h: c.height, piece, big: this.shutter ? this.shutter.long : video, video }, [data.buffer]); bad = 0; } catch { if (mine !== this.session) return; if (this.eye.over) this.eye = new Helper(this.numbers); if (++bad > 5) { this.showTip({ words: "Tap the button to take the picture", what: "ready" }); return; } await wait(200); continue; }
      if (mine !== this.session) return; if (!piece && f.page) f.edge = 9; // (not known yet)
      this.quad0 = f.page && f.page.pages[0]; this.face = f.face; const s = this.live.see(f, performance.now() / 1000); this.showTip(s); this.aim(s, vw, vh); this.$(".sc-ring").style.strokeDashoffset = 1 - s.progress;
      if (s.shoot) this.shoot();
      await wait(Math.max(10, 90 - (performance.now() - t0)));
    }
  }
  // the line around the page glides from one look to the next
  aim(s, w, h) { this.lines = { to: s.pages, w, h, at: s.pages && this.lines && this.lines.at && this.lines.at.length === s.pages.length ? this.lines.at : s.pages && s.pages.map((q) => q.map((p) => ({ ...p }))) }; }
  glideLines(mine) {
    const svg = this.$(".sc-lines"), two = [...svg.querySelectorAll("path")]; let before = performance.now();
    const step = (now) => { if (mine !== this.session) { for (const p of two) p.setAttribute("d", ""); return; } const L = this.lines, k = calm() ? 1 : 1 - Math.exp(-(now - before) / 55); before = now; if (L) { svg.setAttribute("viewBox", `0 0 ${L.w} ${L.h}`); two.forEach((p, i) => { const q = L.at && L.at[i]; if (q) q.forEach((c, j) => { c.x += k * (L.to[i][j].x - c.x); c.y += k * (L.to[i][j].y - c.y); }); p.setAttribute("d", q ? path(q, L.w, L.h) : ""); }); } requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }

  async photo() { // the picture itself: a real photo where the browser can take one, or else what the video shows
    const cam = this.shutter; if (cam) try { return await Promise.race([cap(cam), wait(5000).then(() => { throw new Error("slow"); })]); } catch { this.plain = this.poor; this.poor = true; } // (twice: the video from now on, at its largest)
    const v = this.video, c = document.createElement("canvas"); if (!v.videoWidth) throw new Error("no picture"); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext("2d").drawImage(v, 0, 0); const b = await new Promise((done) => c.toBlob(done, "image/jpeg", 0.95)); c.width = c.height = 0; if (!b) throw new Error("no picture"); return b;
    function cap(s) { return s.cap.takePhoto(s.size); }
  }
  soundOn() { try { this.ctx ||= new (window.AudioContext || window.webkitAudioContext)(); this.ctx.resume().catch(() => {}); } catch {} } // (iOS lets sound begin only with a tap: the one that opens the scanner)
  snap() {
    try { this.soundOn(); const c = this.ctx, src = c.createBufferSource(); if (!this.click) { const x = shutterSound(c.sampleRate); (this.click = c.createBuffer(1, x.length, c.sampleRate)).copyToChannel(x, 0); } src.buffer = this.click; src.connect(c.destination); src.start(); } catch {}
  }
  async shoot() {
    const live = this.live, twice = live && live.twice, face = this.face, slot = this.slot, mine = this.session; if (!this.track || !live || live.busy) return; live.taking(); this.snap(); this.offer(null); const list = this.items; list.coming = (list.coming || 0) + 1; if (!calm()) this.$(".sc-flash").animate({ opacity: [0.85, 0] }, { duration: 260, easing: "ease-out" });
    const now = () => performance.now() / 1000, here = () => mine === this.session, number = () => this.items.filter((x) => !x.fault).length;
    try {
      const photo = this.photo(); this.shot = photo.catch(() => {}); const blob = await photo; if (this.items !== list) return; live.checking(); const got = await this.take(blob);
      const mid = (q) => [0, 1].map((a) => q.reduce((s, p) => s + (a ? p.y : p.x), 0) / 4), far = (q) => Math.hypot(...mid(q).map((v, a) => v - mid(twice)[a])), [a, b] = got.pages, skip = twice && b && !slot ? (far(a.corners) < far(b.corners) ? 0 : 1) : -1;
      const use = () => { const n = this.put(got, slot, skip); this.misses = 0; if (!here()) { if (this.live) this.live.last = face; if (this.view === "pages") this.render(); return; } live.took(face, slot ? "Taken again" : n === 2 ? `Pages ${number() - 1} and ${number()} are in` : `Page ${number()} is in`, now()); this.fly(); this.showTray(); if (slot) { this.slot = null; setTimeout(() => { if (here()) this.show("pages"); }, 900); } };
      if (!got.fault) use(); else if (here()) { live.refused(AGAIN[got.fault], now()); if (++this.misses > 1) this.offer(() => { got.fault = null; use(); }); } // (the second time in a row: maybe it can't be done better here)
      else this.toast(`The last photo wasn’t good enough: ${FAULTS[got.fault][0].toLowerCase()}`, 3500);
    } catch { if (here()) live.refused(AGAIN.open, now()); else if (this.items === list && this.isOpen) this.toast("The last picture didn’t work. Scan that page again", 3500); }
    finally { list.coming--; if (this.items === list && this.isOpen) { this.showInfo(); if (here() && this.plain && this.shutter && this.slot === slot) this.camera(slot); } }
  }
  // the page flies to the others
  fly() {
    const t = this.$(".sc-tray"), q = this.lines && this.lines.to; t.hidden = false; if (!q || calm()) return; const v = this.video, r = v.getBoundingClientRect(), k = Math.min(r.width / v.videoWidth, r.height / v.videoHeight), w = v.videoWidth * k, h = v.videoHeight * k, b = t.getBoundingClientRect();
    const c = document.createElement("canvas"); c.width = 480; c.height = Math.round((480 * h) / w); c.getContext("2d").drawImage(v, 0, 0, c.width, c.height); c.className = "sc-fly"; const x0 = r.left + (r.width - w) / 2, y0 = r.top + (r.height - h) / 2, all = q.flat(), x1 = Math.min(...all.map((p) => p.x)), x2 = Math.max(...all.map((p) => p.x)), y1 = Math.min(...all.map((p) => p.y)), y2 = Math.max(...all.map((p) => p.y)), s = b.width / ((x2 - x1) * w);
    Object.assign(c.style, { left: `${x0}px`, top: `${y0}px`, width: `${w}px`, height: `${h}px`, clipPath: `polygon(${(q.length > 1 ? [q[0][0], q[1][1], q[1][2], q[0][3]] : q[0]).map((p) => `${p.x * 100}% ${p.y * 100}%`).join(",")})` }); this.el.append(c);
    const end = () => c.remove(); c.animate([{ transform: "none" }, { transform: `translate(${b.left - x0 - x1 * w * s}px, ${b.top - y0 - y1 * h * s}px) scale(${s})`, opacity: 0.6 }], { duration: 420, easing: "cubic-bezier(.32,.72,0,1)" }).finished.then(end, end);
  }

  /* ---------- A photo becomes a page (or both pages of an open book) ---------- */
  // { fault, blob, pages: [{ corners }], done: promise of the pages' pictures }, as soon as it is measured
  async take(blob) {
    let p; try { p = await decode(blob); } catch { return { fault: "open", blob, pages: [{ corners: WHOLE }], done: null }; }
    const { rgba, w, h } = p; let done; const first = await new Promise((yes, no) => { if (this.hand.over) this.hand = new Helper(this.numbers); done = this.hand.ask({ task: "pages", rgba, w, h }, [rgba.buffer], yes); done.catch(no); });
    return { fault: first.pages.map((x) => photoFault(x.numbers, x.tilt)).find(Boolean) || null, blob, pages: first.pages, done };
  }
  // its pages go to the end, or to the place of the one taken again; how many there are
  put(got, slot = null, skip = -1) {
    const photo = { id: newId(), blob: got.blob }, new_ = got.pages.map((p, k) => ({ id: newId(), photo, side: got.pages.length > 1 ? k : -1, fold: p.fold ?? -1, way: p.way || 0, corners: p.corners, look: "clean", rot: 0, fault: got.fault, url: null, out: null }));
    let use = new_.filter((_, k) => k !== skip); const i = slot ? this.items.indexOf(slot) : -1; if (i >= 0 && slot.side >= 0 && new_.length === 2) use = [new_[slot.side]]; // (one page of an open book: only that one)
    if (i >= 0) { if (slot.url) URL.revokeObjectURL(slot.url); this.items.splice(i, 1, ...use); if (this.at === slot && (this.view === "page" || this.view === "corners")) { this.at = use[0]; this.show("page"); } } else this.items.push(...use); this.newest = use;
    use.forEach((it) => { it.ready = got.done ? got.done.then((r) => this.finish(it, r.pages[new_.indexOf(it)], "clean")) : Promise.resolve(); it.ready.catch(() => this.failed(it)); }); this.keepDraft(); return use.length;
  }
  failed(it) { if (!this.items.includes(it) || it.busy) return; it.fault = "open"; it.ready = Promise.resolve(); this.drawItem(it); this.showInfo(); }
  async finish(it, p, look) { // the picture of a page is ready (made: how it was made)
    const blob = p.blob || (await encode(p.rgba, p.w, p.h)); if (!this.items.includes(it)) return; if (it.url) URL.revokeObjectURL(it.url); Object.assign(it, { out: { blob, w: p.w, h: p.h }, made: { look, corners: p.corners }, url: URL.createObjectURL(blob) }); if (!it.busy) it.corners = p.corners; if (it.fault === "open") it.fault = null; // (busy: other corners or another look are on their way)
   
    if (this.view === "camera") this.showTray(); else { this.drawItem(it); if (this.view === "page" && this.at === it) this.showPage(); } this.showInfo(); this.keepDraft();
  }
  redo(it, change = {}) { // other corners, or another look
    const fault = it.fault; Object.assign(it, change); const { look, corners } = it; it.busy = true; this.drawItem(it); if (this.at === it) this.showPage(); const n = (it.turn = (it.turn || 0) + 1);
    it.ready = (async () => { const { rgba, w, h } = await decode(it.photo.blob); if (this.hand.over) this.hand = new Helper(this.numbers); const r = await this.hand.ask({ task: "pages", rgba, w, h, corners, look, fold: it.fold }, [rgba.buffer]); if (n !== it.turn) return it.ready; it.busy = false; await this.finish(it, r.pages[0], look); })();
    it.ready.catch(() => { if (n !== it.turn) return; it.busy = false; if (!it.out) { this.failed(it); return; } Object.assign(it, it.made, { fault }); it.ready = Promise.resolve(); this.drawItem(it); if (this.isOpen) this.toast("That didn’t work. The page stays as it was", 3000); if (this.at === it && this.view === "page") this.showPage(); });
  }
  // photos chosen from the library, one after the other: the good ones are in, the others say why not
  async photos(files) {
    files.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })); const own = files.map((f) => f.name.replace(/\.\w+$/, "")).find((n) => !/\d{3}|^(image|photo|img)/i.test(n)); // (not a camera's IMG_2043)
    const first = !this.items.length, slot = this.slot && this.view === "camera" ? this.slot : null; this.slot = null; if (first) this.name.value = own || `Photos, ${day()}`; this.show("pages"); const mine = this.items; mine.coming = (mine.coming || 0) + files.length; this.showInfo();
    this.queue = (this.queue || Promise.resolve()).then(async () => { for (const [i, f] of files.entries()) { if (this.items !== mine) break; const got = await this.take(f).catch(() => ({ fault: "open", blob: f, pages: [{ corners: WHOLE }], done: null })); if (this.items !== mine) break; mine.coming--; this.put(got, i ? null : slot); this.render(); this.showInfo(); if (got.done) await got.done.catch(() => {}); } }); return this.queue;
  }

  /* ---------- All pages ---------- */
  showInfo() {
    if (this.saving) return; const { coming } = this.items;
    const good = this.items.filter((x) => !x.fault).length, bad = this.items.length - good; this.$(".sc-save").disabled = !good || !!coming; this.$(".sc-over").hidden = !this.items.length;
    this.say(coming ? `Checking ${coming === 1 ? "a photo" : `${coming} photos`}…` : !this.items.length ? "No pages yet." : `${good} page${good === 1 ? "" : "s"}${bad ? `. ${bad === 1 ? "One photo isn’t" : `${bad} photos aren’t`} good enough and won’t be saved: tap ${bad === 1 ? "it" : "one"} to scan it now.` : good > 1 ? ". Hold a page and drag it to change the order." : "."}`);
  }
  draw() {
    this.grid.textContent = ""; let n = 0;
    for (const it of this.items) { const card = document.createElement("button"); card.type = "button"; card.className = "pe-page"; card.dataset.glide = it.id; it.card = card; it.label = it.fault ? null : ++n; this.drawItem(it); this.grid.append(card); }
  }
  drawItem(it) {
    const card = it.card; if (!card) return; card.textContent = ""; card.dataset.bad = it.fault ? "1" : ""; const pic = document.createElement("div"); pic.className = "pe-thumb"; if (it.url) { const im = new Image(); im.src = it.url; im.alt = ""; im.draggable = false; if (it.rot) im.style.transform = `rotate(${it.rot}deg) ${it.rot % 180 ? "scale(.75)" : ""}`; pic.append(im); }
    if (!it.url && it.fault !== "open" || it.busy) { const s = document.createElement("i"); s.className = "sc-spin"; pic.append(s); } const l = document.createElement("span"); l.className = "pe-label"; l.textContent = it.fault ? FAULTS[it.fault][0] : `Page ${it.label}`; card.append(pic, l); if (it.fault) { const f = document.createElement("span"); f.className = "sc-scan"; f.textContent = "Scan it now"; card.append(f); }
  }
  tap(it) { if (it.fault && it.fault === "open") { this.camera(it); return; } this.at = it; this.show("page"); }
  render() { super.render(); this.keepDraft(); }
  remove(it) { const i = this.items.indexOf(it); if (i < 0) return; this.items.splice(i, 1); if (this.live && this.newest && this.newest.includes(it)) this.live.last = null; // (it may be scanned again)
    if (it.url) URL.revokeObjectURL(it.url); this.keepDraft(); if (!this.items.length) { this.show("pages"); return; } this.at = this.items[Math.min(i, this.items.length - 1)]; this.show("pages"); }
  keep(it) { it.fault = null; this.showPage(); this.keepDraft(); }

  async save() {
    const good = this.items.filter((x) => !x.fault), b = this.$(".sc-save"), left = this.items.length - good.length; if (!good.length || b.disabled || this.saving) return; const { into, items: mine } = this, still = (on) => { this.saving = on; b.disabled = on; for (const e of this.el.querySelectorAll(".sc-row, .sc-grid, .sc-over")) e.inert = on; }; still(true); this.say("Putting the pages together…"); // (nothing changes meanwhile)
    try {
      await Promise.all(good.map((x) => x.ready)); const bytes = await pagesToPdf(good.map((x) => ({ blob: x.out.blob, w: x.out.w, h: x.out.h, rot: x.rot }))); if (this.items !== mine) return;
      const name = this.name.value.trim().replace(/\.pdf$/i, "") || `Scan, ${day()}`; if (!(into ? await into.add(bytes) : await this.onSave(bytes, `${name}.pdf`))) throw new Error("it couldn’t be saved");
      if (this.items !== mine) { if (!into) clearScan().catch(() => {}); return; } // (closed meanwhile, and saved all the same)
      still(false); this.drop(); this.close(); if (left) this.toast(`${left === 1 ? "One photo was" : `${left} photos were`} left out: not good enough to read`, 4000);
    } catch (err) { if (this.items === mine) { still(false); this.showInfo(); this.say(`Not saved: ${String((err && err.message) || err)}. Your pages are still here.`); } }
    finally { if (this.items !== mine) still(false); }
  }

  /* ---------- One page ---------- */
  showPage() {
    const it = this.at, i = this.items.indexOf(it), im = this.$(".sc-look img"), n = this.items.length; this.$(".sc-page h2").textContent = it.fault ? FAULTS[it.fault][0] : `Page ${this.items.slice(0, i + 1).filter((x) => !x.fault).length}`; if (it.url && im.src !== it.url) im.src = it.url; im.hidden = !it.url; im.alt = `Page ${i + 1}`;
    this.$(".sc-look").dataset.turned = it.rot % 180 ? "1" : ""; this.$(".sc-look").classList.toggle("busy", !!it.busy || (!it.url && it.fault !== "open")); this.$(".sc-look").classList.remove("near"); this.turnPicture(); this.$(".sc-prev").disabled = i < 1; this.$(".sc-next").disabled = i > n - 2;
    const f = this.$(".sc-fault"); f.hidden = !it.fault; if (it.fault) f.querySelector("p").textContent = FAULTS[it.fault][1]; this.$(".sc-keep").hidden = it.fault === "open"; for (const b of this.el.querySelectorAll("[data-look]")) b.setAttribute("aria-pressed", String(b.dataset.look === it.look));
  }
  // (a picture lying on its side turns around its middle: near, it is moved back to where it can be scrolled to)
  turnPicture() { const im = this.$(".sc-look img"), { rot } = this.at, off = rot % 180 && this.$(".sc-look").classList.contains("near") ? (im.offsetHeight - im.offsetWidth) / 2 : 0; im.style.transform = rot ? `translate(${off}px, ${-off}px) rotate(${rot}deg)` : ""; }
  turnTo(d) { const it = this.items[this.items.indexOf(this.at) + d]; if (!it) return; this.at = it; this.showPage(); arrive(this.$(".sc-look img"), d); }
  zoom(e) { // tap: near enough to check the notes, where it was tapped; tap again: the whole page
    const box = this.$(".sc-look"), im = box.querySelector("img"); if (performance.now() - (this.swiped || -1e9) < 300) return; const r = im.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height, near = box.classList.toggle("near"); this.turnPicture(); if (near) { const s = im.getBoundingClientRect(), b = box.getBoundingClientRect(); box.scrollLeft += s.left - b.left + x * s.width - b.width / 2; box.scrollTop += s.top - b.top + y * s.height - b.height / 2; }
  }
  swipes() { const box = this.$(".sc-look"); let a = null; box.addEventListener("touchstart", (e) => { a = e.touches.length === 1 && !box.classList.contains("near") ? e.touches[0] : null; if (a) a = { x: a.clientX, y: a.clientY }; }, { passive: true }); box.addEventListener("touchend", (e) => { const b = e.changedTouches[0]; if (a && Math.abs(b.clientX - a.x) > 60 && Math.abs(b.clientX - a.x) > 2 * Math.abs(b.clientY - a.y)) { this.swiped = performance.now(); this.turnTo(b.clientX < a.x ? 1 : -1); } a = null; }); }

  /* ---------- Corners by hand ---------- */
  async corners(it) {
    this.show("corners"); this.quad = it.corners.map((p) => ({ x: Math.max(0, Math.min(1, p.x)), y: Math.max(0, Math.min(1, p.y)) })); const c = this.$(".sc-photo canvas"); c.width = c.height = 1; let p; try { p = await decode(it.photo.blob, 2400); } catch { this.toast("This photo can’t be opened", 3000); this.show("page"); return; }
    if (this.view !== "corners" || this.at !== it) return; c.width = p.w; c.height = p.h; c.getContext("2d").putImageData(new ImageData(p.rgba, p.w, p.h), 0, 0); this.drawQuad();
  }
  handles() {
    const box = this.$(".sc-photo"), canvas = box.querySelector("canvas"), loupe = this.$(".sc-loupe"); this.dots = ["Top left", "Top right", "Bottom right", "Bottom left"].map((name, i) => {
      const d = document.createElement("button"); d.type = "button"; d.className = "sc-dot"; d.setAttribute("aria-label", `${name} corner`); let hold = null;
      const near = () => { const p = this.quad[i], x = loupe.getContext("2d"), s = 264, k = canvas.width / canvas.clientWidth / 1.2; x.fillStyle = "#222"; x.fillRect(0, 0, s, s); x.drawImage(canvas, p.x * canvas.width - (s * k) / 4, p.y * canvas.height - (s * k) / 4, (s * k) / 2, (s * k) / 2, 0, 0, s, s); x.strokeStyle = "#0a84ff"; x.lineWidth = 3; x.beginPath(); for (const j of [(i + 3) % 4, (i + 1) % 4]) { const o = this.quad[j]; x.moveTo(s / 2, s / 2); x.lineTo(s / 2 + ((o.x - p.x) * canvas.width * 2) / k, s / 2 + ((o.y - p.y) * canvas.height * 2) / k); } x.stroke(); loupe.dataset.at = p.y < 0.35 && p.x < 0.5 ? "right" : "left"; loupe.hidden = false; };
      d.addEventListener("pointerdown", (e) => { e.preventDefault(); d.focus({ preventScroll: true }); d.setPointerCapture(e.pointerId); const r = canvas.getBoundingClientRect(); hold = { dx: this.quad[i].x * r.width + r.left - e.clientX, dy: this.quad[i].y * r.height + r.top - e.clientY }; near(); });
      d.addEventListener("pointermove", (e) => { if (!hold) return; const r = canvas.getBoundingClientRect(); this.moveDot(i, (e.clientX + hold.dx - r.left) / r.width, (e.clientY + hold.dy - r.top) / r.height); near(); }); const end = () => { hold = null; loupe.hidden = true; }; d.addEventListener("pointerup", end); d.addEventListener("pointercancel", end); box.append(d); return d;
    });
  }
  moveDot(i, x, y) { this.quad[i] = { x: Math.max(0, Math.min(1, x)), y: Math.max(0, Math.min(1, y)) }; this.drawQuad(); }
  drawQuad() { const q = this.quad, svg = this.$(".sc-photo svg"); svg.setAttribute("viewBox", "0 0 1000 1000"); svg.querySelector("path").setAttribute("d", `M0 0H1000V1000H0Z${path(q, 1000, 1000)}`); q.forEach((p, i) => { this.dots[i].style.left = `${p.x * 100}%`; this.dots[i].style.top = `${p.y * 100}%`; }); const turn = q.map((p, i) => { const a = q[(i + 1) % 4], b = q[(i + 2) % 4]; return (a.x - p.x) * (b.y - a.y) - (a.y - p.y) * (b.x - a.x); }), ok = turn.every((t) => t > 0.004); svg.classList.toggle("wrong", !ok); this.$(".sc-ok").disabled = !ok; } // (its corners in the right order, none pushed in)

  /* ---------- What isn't saved yet is kept on the device ---------- */
  keepDraft() { if (this.loose || !this.begun || !this.isOpen) return; clearTimeout(this.draftTimer); this.draftTimer = setTimeout(() => this.writeDraft(), 400); }
  writeDraft() { const items = [...this.items], outs = items.map((x) => x.out), done = saveScan({ name: this.name.value, items: items.map(({ id, photo, side, fold, way, corners, look, rot, fault, out, made }) => ({ id, photo, side, fold, way, corners, look, rot, fault, out, ...made })), fresh: items.filter((x) => x.saved !== x.out).map((x) => x.id) }).then(() => { items.forEach((x, i) => { x.saved = outs[i]; }); }); done.catch(() => {}); return done; }
  restore({ name, items }) { if (name) this.name.value = name; this.items = items.map((x) => ({ ...x, busy: false, saved: x.out, made: { look: x.look, corners: x.corners }, url: x.out ? URL.createObjectURL(x.out.blob) : null, ready: Promise.resolve() })); for (const it of this.items) if (!it.out && it.fault !== "open") this.redo(it); } // (its picture wasn't ready when the scanner was closed)
}
