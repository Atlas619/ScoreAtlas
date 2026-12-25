// Page tools: remove pages (blank ones found for you), put them in another order, turn them the right way up, and add
// pages from other PDFs, then save the piece as a new PDF. The pages themselves are copied as they are (pdf-lib, no
// loss of quality); markings move with their pages.

import { kindOf } from "./importer.js";
import { calm, glide } from "./motion.js";

// a PDF saved with a lock against changes (an owner password): PDF.js shows it, but pdf-lib can't read its encrypted
// objects ("Expected instance of n, but got instance of undefined"). Its /Encrypt entry sits in the trailer or the
// cross-reference stream's dictionary, which are never encrypted themselves.
export function lockedPdf(bytes) {
  const tail = bytes.subarray(Math.max(0, bytes.length - (1 << 20))); // the last megabyte holds the trailer
  const text = (b) => { let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return s; };
  if (/\/Encrypt\s*\d+\s+\d+\s+R|\/Encrypt\s*<</.test(text(tail))) return true;
  return tail.length < bytes.length && /\/Encrypt\s*\d+\s+\d+\s+R|\/Encrypt\s*<</.test(text(bytes));
}

// an editable copy of a PDF that is locked against changes: each page drawn by PDF.js (which can read the locked file)
// and put into a new PDF as a picture at the page's own size, so markings (kept as fractions of the page) stay where
// they were. Pages look the same; their text can no longer be selected. onPage(n, total) after each page.
export async function pictureCopy(doc, { maxSide = 2400, quality = 0.88, onPage = () => {} } = {}) {
  const { PDFDocument, PDFHexString } = await import("./vendor/pdf-lib/pdf-lib.esm.min.js");
  const out = await PDFDocument.create();
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const v1 = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: Math.min(4, maxSide / Math.max(v1.width, v1.height)) });
    const c = document.createElement("canvas");
    c.width = Math.round(vp.width);
    c.height = Math.round(vp.height);
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    const blob = await new Promise((done) => c.toBlob(done, "image/jpeg", quality));
    const img = await out.embedJpg(new Uint8Array(await blob.arrayBuffer()));
    out.addPage([v1.width, v1.height]).drawImage(img, { x: 0, y: 0, width: v1.width, height: v1.height });
    c.width = c.height = 0; // let the iPad have the memory back at once
    page.cleanup();
    onPage(n, doc.numPages);
  }
  return withOwnId(out, PDFHexString);
}
// a PDF without an ID is known by its first 1024 bytes, which hold only the start of its first picture: two pieces that begin with the same page were one to the library
function withOwnId(out, PDFHexString) { const id = PDFHexString.of([...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("")); out.context.trailerInfo.ID = out.context.obj([id, id]); return out.save(); }

// scanned pages ({ blob: a JPEG, w, h, rot }) as a PDF, Letter size or as long. Pages of nearly the same shape get exactly the same one, as in the book
export async function pagesToPdf(pages) {
  const { PDFDocument, PDFHexString, degrees } = await import("./vendor/pdf-lib/pdf-lib.esm.min.js"), out = await PDFDocument.create(), shapes = pages.map((p) => p.w / p.h).sort((a, b) => a - b), usual = shapes[shapes.length >> 1];
  for (const p of pages) {
    const own = p.w / p.h, shape = Math.abs(own / usual - 1) < 0.04 ? usual : own, w = 792 * Math.min(1, shape), h = w / shape, page = out.addPage([w, h]);
    page.drawImage(await out.embedJpg(new Uint8Array(await p.blob.arrayBuffer())), { x: 0, y: 0, width: w, height: h }); if (p.rot) page.setRotation(degrees(p.rot));
  }
  return withOwnId(out, PDFHexString);
}

const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

// pages in a grid that can be carried to another place: here and in the scanner. this.grid, this.panel (scrolls when the window is low),
// this.items ({ card }), draw() and tap(it) come from the class that uses it
export class PageGrid {
  // tap(it): a page tapped; hold it (or drag it with a mouse) to move it to another place
  dragging() {
    const grid = this.grid;
    let g = null; // { it, id, x, y: the finger; dx, dy: where on the page it holds; on: the page is lifted; moved: and carried }
    const carry = () => {
      const c = g.it.card;
      c.style.transform = "";
      const r = c.getBoundingClientRect();
      if (!g.on) { g.on = true; g.dx = g.x - r.left; g.dy = g.y - r.top; c.classList.add("lifted"); }
      c.style.transform = `translate(${g.x - g.dx - r.left}px, ${g.y - g.dy - r.top}px) scale(1.04) rotate(${(g.lean || 0).toFixed(2)}deg)`;
      return { x: g.x - r.left + c.offsetLeft, y: g.y - r.top + c.offsetTop }; // the finger, in the pages' own places
    };
    const place = () => {
      const { x, y } = carry(), c = g.it.card;
      // the page whose place the finger is over (not its picture: that may still be on its way there)
      const over = grid.contains(document.elementFromPoint(g.x, g.y)) && this.items.map((i) => i.card).find((e) => x >= e.offsetLeft && x < e.offsetLeft + e.offsetWidth && y >= e.offsetTop && y < e.offsetTop + e.offsetHeight);
      if (!over || over === c) return;
      const to = this.items.findIndex((x) => x.card === over), from = this.items.indexOf(g.it);
      this.items.splice(to, 0, ...this.items.splice(from, 1));
      glide(grid, () => grid.insertBefore(c, to > from ? over.nextSibling : over), 260);
      carry();
    };
    let before = 0;
    const scroll = (now = performance.now()) => { // near the top or bottom edge the pages scroll along, as fast on every screen
      if (!g || !g.on) return;
      const step = 0.54 * Math.min(60, now - before); before = now;
      const box = getComputedStyle(grid).overflowY === "visible" ? this.panel : grid; // (a low window: the whole panel scrolls)
      const r = box.getBoundingClientRect(), by = g.y < r.top + 50 ? -step : g.y > r.bottom - 50 ? step : 0;
      // a page in the hand hangs back a little when it is carried fast, and comes to rest with it
      const lean = calm() ? 0 : g.lean + (Math.max(-7, Math.min(7, (g.x - g.was) * 0.5)) - g.lean) * 0.14;
      const leans = Math.abs(lean - g.lean) > 0.02;
      g.lean = lean; g.was = g.x;
      if (by) { box.scrollTop += by; place(); } else if (leans) carry();
      requestAnimationFrame(scroll);
    };
    const lift = () => { g.lean = 0; g.was = g.x; place(); before = performance.now(); scroll(); };
    const end = () => {
      if (!g) return;
      clearTimeout(g.timer);
      const { on, moved, it } = g;
      g = null;
      if (!on) return;
      it.card.classList.remove("lifted"); // (it glides from the hand to its place)
      if (!moved) this.tap(it); // held, but not moved: a slow tap
      this.dropped = performance.now();
      this.render();
    };
    grid.addEventListener("pointerdown", (e) => {
      const card = e.target.closest(".pe-page");
      if (!card || g || e.button) return;
      g = { it: this.items.find((x) => x.card === card), id: e.pointerId, x: e.clientX, y: e.clientY, mouse: e.pointerType === "mouse" };
      if (!g.mouse) g.timer = setTimeout(lift, 280);
    });
    window.addEventListener("pointermove", (e) => {
      if (!g || e.pointerId !== g.id) return;
      const far = Math.hypot(e.clientX - g.x, e.clientY - g.y) > 6;
      if (!g.on && !far) return;
      if (!g.on && !g.mouse) { end(); return; } // a finger that moves at once is scrolling
      g.x = e.clientX; g.y = e.clientY;
      g.moved ||= far;
      if (g.on) place(); else lift();
    });
    window.addEventListener("pointerup", (e) => { if (g && e.pointerId === g.id) end(); });
    window.addEventListener("pointercancel", (e) => { if (g && e.pointerId === g.id) end(); });
    grid.addEventListener("touchmove", (e) => { if (g && g.on) e.preventDefault(); }, { passive: false });
    grid.addEventListener("contextmenu", (e) => e.preventDefault());
    grid.addEventListener("click", (e) => {
      const it = this.items.find((x) => x.card && x.card === e.target.closest(".pe-page"));
      if (!it || performance.now() - (this.dropped || -1e9) < 300) return; // the end of a drag is no tap
      this.tap(it);
    });
  }

  render() { glide(this.grid, () => this.draw()); }
}

export class PageEditor extends PageGrid {
  // panel: the <aside>; loadDoc(bytes): a PDF.js document; onSave({ bytes, mapping, asCopy, key, still }) where mapping[i] is
  // { src, page, rot } for new page i + 1 (src 0: the piece itself); key: the piece that was opened here; still(): not
  // closed since (Cancel, or another piece opened while it was being saved)
  // onScan({ into: { add(bytes) }, files }): the scanner, whose pages come to the end
  constructor(panel, { loadDoc, onSave, onScan, toast = () => {} }) {
    super();
    Object.assign(this, { panel, loadDoc, onSave, onScan, toast });
    this.grid = panel.querySelector(".pe-grid");
    this.info = panel.querySelector(".pe-info");
    this.pick = panel.querySelector(".pe-file");
    this.locked = panel.querySelector(".pe-locked");
    this.unlock = panel.querySelector(".pe-unlock");
    if (this.unlock) this.unlock.addEventListener("click", () => this.makeEditable());
    panel.querySelector(".pe-close").addEventListener("click", () => this.close());
    panel.querySelector(".pe-cancel").addEventListener("click", () => this.close());
    panel.querySelector(".pe-add").addEventListener("click", () => this.pick.click());
    const scan = (files) => this.onScan({ files, into: { add: async (bytes) => { return this.isOpen && this.addPdf(bytes, "your scan"); } } });
    panel.querySelector(".pe-scan").addEventListener("click", () => scan());
    panel.querySelector(".pe-blank").addEventListener("click", () => this.removeBlank());
    panel.querySelector(".pe-save").addEventListener("click", () => this.save(false));
    panel.querySelector(".pe-copy").addEventListener("click", () => this.save(true));
    this.tools = panel.querySelector(".pe-tools");
    this.tools.addEventListener("click", (e) => { const b = e.target.closest("[data-do]"); if (b) this.act(b.dataset.do); });
    this.dragging();
    this.pick.addEventListener("change", async () => {
      const files = [...(this.pick.files || [])];
      this.pick.value = "";
      const photos = files.filter((f) => kindOf(f.name) === "photo");
      for (const f of files) if (!photos.includes(f)) await this.addPdf(new Uint8Array(await f.arrayBuffer()), f.name);
      if (photos.length && this.isOpen) scan(photos);
    });
  }

  get isOpen() { return !this.panel.hidden; }

  // doc: the open PDF.js document; bytes: its file
  async open(doc, bytes, name, key) {
    this.key = key;
    this.sources = [{ bytes, doc, name, locked: lockedPdf(bytes) }];
    this.items = [];
    this.name = name;
    this.panel.hidden = false;
    this.showLocked();
    for (let n = 1; n <= doc.numPages; n++) this.items.push({ src: 0, page: n, rot: 0, removed: false, thumb: null, ink: null });
    this.render();
    await this.thumbs();
  }

  // the note about a locked PDF, and Save / Save as a copy off while one is in the piece
  showLocked() {
    const locked = (this.sources || []).some((x) => x.locked);
    if (this.locked) this.locked.hidden = !locked;
    this.panel.querySelectorAll(".pe-save, .pe-copy").forEach((b) => { b.disabled = locked; });
    return locked;
  }

  // the piece's own PDF is locked: swap in a picture copy, keeping the pages taken out, moved and turned so far
  async makeEditable() {
    const s = this.sources[0];
    if (!s || !s.locked || this.busy) return;
    this.busy = true;
    const label = this.unlock.textContent;
    this.unlock.disabled = true;
    try {
      const bytes = await pictureCopy(s.doc, { onPage: (n, total) => { this.unlock.textContent = `Making the copy: page ${n} of ${total}`; } });
      if (this.sources[0] !== s) return; // closed meanwhile
      s.bytes = bytes;
      s.locked = false;
      s.pictures = true;
      this.showLocked();
      this.toast("Editable copy ready: take out or move pages, then Save", 3500);
    } catch (err) {
      this.toast(`Couldn’t make the copy: ${err.message || err}`, 3500);
    } finally {
      this.busy = false;
      this.unlock.disabled = false;
      this.unlock.textContent = label;
    }
  }

  // while it saves: a change made then would be lost
  lock(on) {
    this.panel.querySelectorAll(".pe-save, .pe-copy, .pe-add, .pe-scan, .pe-blank").forEach((x) => { x.disabled = on; });
    this.grid.inert = this.tools.inert = on;
  }

  close() {
    this.lock(false);
    this.panel.hidden = true;
    for (const s of (this.sources || []).slice(1)) s.doc.destroy();
    this.sources = [];
    this.items = [];
  }

  async addPdf(bytes, name) { // true: its pages are in
    let doc;
    try { doc = await this.loadDoc(bytes.slice()); } catch { this.toast(`Couldn’t open ${name}`, 2500); return false; }
    const locked = lockedPdf(bytes);
    if (locked) { // its pages can only be added as pictures (see pictureCopy)
      this.toast(`${name.replace(/\.pdf$/i, "")} is locked against changes: adding its pages as pictures…`, 8000);
      try { bytes = await pictureCopy(doc); } catch (err) { doc.destroy(); this.toast(`Couldn’t add ${name}: ${err.message || err}`, 3500); return false; }
      if (!this.isOpen) { doc.destroy(); return false; }
    }
    const src = this.sources.push({ bytes, doc, name, pictures: locked }) - 1;
    for (let n = 1; n <= doc.numPages; n++) this.items.push({ src, page: n, rot: 0, removed: false, thumb: null, ink: null });
    this.render();
    await this.thumbs();
    this.toast(`Added ${doc.numPages} page${doc.numPages === 1 ? "" : "s"} from ${name.replace(/\.pdf$/i, "")} at the end${locked ? " (as pictures: it was locked against changes)" : ""}`, locked ? 4000 : 2600);
    return true;
  }

  // small pictures of the pages, and how much ink each has (to find blank ones)
  async thumbs() {
    for (const it of this.items) {
      if (it.thumb || !this.isOpen) continue;
      try { await this.thumb(it); } catch {} // (a page that can't be drawn doesn't keep the others back; saved meanwhile: the PDF is gone)
    }
  }
  async thumb(it) {
    const page = await this.sources[it.src].doc.getPage(it.page);
    const vp0 = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: 150 / vp0.width });
    const c = document.createElement("canvas");
    c.width = Math.round(vp.width);
    c.height = Math.round(vp.height);
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    const px = ctx.getImageData(0, 0, c.width, c.height).data;
    let dark = 0;
    // the edges are left out: scans often have a dark border
    const mx = Math.round(c.width * 0.06), my = Math.round(c.height * 0.05);
    for (let y = my; y < c.height - my; y++) for (let x = mx; x < c.width - mx; x++) { const i = (y * c.width + x) * 4; if (px[i] + px[i + 1] + px[i + 2] < 3 * 150) dark++; }
    it.ink = dark / ((c.width - 2 * mx) * (c.height - 2 * my));
    it.thumb = c;
    page.cleanup();
    this.drawItem(it);
  }

  removeBlank() {
    let n = 0;
    for (const it of this.items) if (!it.removed && it.ink !== null && it.ink < 0.004) { it.removed = true; n++; }
    this.render();
    this.toast(n ? `${n} blank page${n === 1 ? "" : "s"} taken out (choose one and tap Put back to keep it)` : "No blank pages found", 2600);
  }

  // the bar under the pages: what happens to the chosen ones
  act(what) {
    const chosen = this.items.filter((x) => x.chosen);
    if (what === "turn") for (const it of chosen) { it.rot = (it.rot + 90) % 360; this.drawItem(it); }
    else if (what === "out") { const back = chosen.every((x) => x.removed); for (const it of chosen) { it.removed = !back; it.chosen = false; } this.render(); }
    else {
      const d = +what;
      for (const it of d < 0 ? chosen : chosen.reverse()) { // (a chosen neighbor in the way is at the end already)
        const i = this.items.indexOf(it), other = this.items[i + d];
        if (other && !other.chosen) [this.items[i], this.items[i + d]] = [other, it];
      }
      glide(this.grid, () => { this.draw(); chosen[0].card.scrollIntoView({ block: "nearest" }); }); // (in its new place, before it glides there)
    }
  }

  showTools() {
    const chosen = this.items.filter((x) => x.chosen), kept = this.items.filter((x) => !x.removed).length;
    this.tools.hidden = !chosen.length;
    this.tools.querySelector('[data-do="out"] span').textContent = chosen.length && chosen.every((x) => x.removed) ? "Put back" : "Take out";
    this.info.textContent = chosen.length ? `${chosen.length} chosen` : `${kept} page${kept === 1 ? "" : "s"}${kept !== this.items.length ? ` (${this.items.length - kept} taken out)` : ""}`;
  }

  tap(it) {
    it.chosen = !it.chosen;
    it.card.setAttribute("aria-pressed", String(it.chosen));
    this.showTools();
  }

  draw() {
    this.grid.textContent = "";
    this.showTools();
    let n = 0;
    for (const it of this.items) {
      if (!it.removed) n++;
      const card = make("button", "pe-page");
      card.type = "button";
      card.setAttribute("aria-pressed", String(!!it.chosen));
      card.dataset.removed = it.removed ? "1" : "";
      card.dataset.glide = `${it.src} ${it.page}`;
      it.card = card;
      it.label = !it.removed ? n : null;
      this.drawItem(it);
      this.grid.append(card);
    }
  }

  drawItem(it) {
    const card = it.card;
    if (!card) return;
    card.textContent = "";
    const pic = make("div", "pe-thumb");
    if (it.thumb) {
      const img = new Image();
      img.src = it.thumb.toDataURL("image/jpeg", 0.7);
      img.alt = "";
      img.draggable = false;
      img.style.transform = `rotate(${it.rot}deg)`;
      pic.append(img);
    }
    const label = make("div", "pe-label");
    const src = this.sources[it.src];
    label.append(make("b", null, it.removed ? "Taken out" : `Page ${it.label}`));
    if (it.src) label.append(make("span", "pe-from", `${src.name.replace(/\.pdf$/i, "")} p. ${it.page}`));
    else if (it.removed || it.label !== it.page) label.append(make("span", "pe-from", `${it.removed ? "p." : "was p."} ${it.page}`));
    card.append(pic, label);
  }

  async save(asCopy) {
    const keep = this.items.filter((x) => !x.removed);
    if (!keep.length) { this.toast("Keep at least one page", 2000); return; }
    if (this.showLocked()) { this.toast("This PDF is locked against changes, so its pages can’t be saved", 3500); return; }
    this.lock(true);
    const { key, sources } = this, still = () => this.sources === sources;
    try {
      const { PDFDocument, PDFHexString, degrees } = await import("./vendor/pdf-lib/pdf-lib.esm.min.js");
      const out = await PDFDocument.create();
      const docs = [];
      for (const s of this.sources) docs.push(await PDFDocument.load(s.bytes, { ignoreEncryption: true }));
      for (const it of keep) {
        const [pg] = await out.copyPages(docs[it.src], [it.page - 1]);
        if (it.rot) pg.setRotation(degrees((pg.getRotation().angle + it.rot) % 360));
        out.addPage(pg);
      }
      const bytes = await withOwnId(out, PDFHexString);
      const mapping = keep.map((it) => ({ src: it.src, page: it.page, rot: it.rot }));
      if (still()) await this.onSave({ bytes, mapping, asCopy, key, still });
      if (still()) this.close();
    } catch (err) {
      this.toast(`Couldn’t save the pages: ${err.message || err}`, 3500);
    } finally {
      if (still()) { this.lock(false); this.showLocked(); }
    }
  }
}

// Markings moved with their pages: data { pages: { n: [marks] } } and the new order -> new data
export function remapMarks(data, mapping) {
  const out = { v: 1, pages: {} };
  if (!data || !data.pages) return out;
  const turn = (x, y, rot) => (rot === 90 ? [1 - y, x] : rot === 180 ? [1 - x, 1 - y] : rot === 270 ? [y, 1 - x] : [x, y]);
  mapping.forEach((m, i) => {
    if (m.src !== 0) return;
    const list = data.pages[m.page];
    if (!list || !list.length) return;
    out.pages[i + 1] = list.map((s) => {
      const c = JSON.parse(JSON.stringify(s));
      if (c.p) for (let k = 0; k < c.p.length; k += 3) [c.p[k], c.p[k + 1]] = turn(c.p[k], c.p[k + 1], m.rot);
      if (c.x !== undefined) [c.x, c.y] = turn(c.x, c.y, m.rot);
      return c;
    });
  });
  return out;
}
