// Markings on the music with Apple Pencil or a finger, while "Mark" is on (so nothing is marked by accident): a pen in
// any color and size, a highlighter, text notes, stamps (dynamics, accents, fermata, breath marks, pedal marks),
// fingering numbers, an eraser that removes whole markings, and undo. Markings are kept as points relative to the
// page (0..1 across and down), so they stay in place at any size, in two-page view and in half-page view.
// While the Pencil is writing, touches from the hand resting on the screen are ignored (they don't turn the page).

// Bumped when the markings change in a way app.js depends on (app.js checks it: mixed old and new files reload)
export const MARKS_BUILD = 4;

export const INKS = { black: "#1a1d21", red: "#c62828", blue: "#1f5fc4" };
export const HIGHLIGHTS = { yellow: "#ffd200", green: "#7ed957", pink: "#ff7eb6", blue: "#6ec6ff" };
const HIGHLIGHT = "rgba(255, 210, 0, 0.36)";
// "#ffd200" -> "rgba(255, 210, 0, 0.36)"
export const washOf = (hex, a = 0.36) => {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || "");
  return m ? `rgba(${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)}, ${a})` : HIGHLIGHT;
};

// Turning markings: angles in degrees, clockwise; a turn within SNAP degrees of a right angle (0, 90, 180, 270) lands on it
export const SNAP = 7;
const clone = (o) => JSON.parse(JSON.stringify(o));
// a copy of what a change may touch (for Undo; angle and size written even when the marking has none yet)
const snapshot = (s) => ({ ...clone(s), r: s.r || 0, z: s.z || 1 });
const restore = (s, from) => Object.assign(s, clone(from));
const norm = (d) => { d %= 360; if (d > 180) d -= 360; if (d <= -180) d += 360; return Math.round(d * 100) / 100; };
// the right angle a turn snaps to, or null
export const snapAngle = (d, within = SNAP) => { const n = Math.round(d / 90) * 90; return Math.abs(d - n) <= within ? norm(n) : null; };
const isStroke = (s) => !!s.p;

// Stamps: what each one is called (for buttons and reading aloud)
export const STAMPS = [
  ["ppp", "pianississimo"], ["pp", "pianissimo"], ["p", "piano"], ["mp", "mezzo piano"], ["mf", "mezzo forte"], ["f", "forte"],
  ["ff", "fortissimo"], ["fff", "fortississimo"], ["fp", "fortepiano"], ["sf", "sforzando (sf)"], ["sfz", "sforzando"],
  ["rf", "rinforzando"], ["cresc", "crescendo hairpin"], ["dim", "diminuendo hairpin"], ["cresc.", "cresc. (words)"],
  ["dim.", "dim. (words)"], ["rit.", "ritardando"], ["accel.", "accelerando"], ["a tempo", "a tempo"],
  ["accent", "accent"], ["marcato", "marcato"], ["staccato", "staccato"], ["tenuto", "tenuto"], ["fermata", "fermata"],
  ["tr", "trill"], ["mordent", "mordent"], ["turn", "turn"], ["arpeggio", "arpeggio"], ["8va", "octave higher (8va)"],
  ["8vb", "octave lower (8vb)"], ["breath", "breath mark"], ["caesura", "caesura"], ["ped", "pedal down"],
  ["release", "pedal up"], ["una corda", "una corda"], ["tre corde", "tre corde"], ["segno", "segno"], ["coda", "coda"],
  ["circle", "circle"], ["check", "check mark"], ["eyes", "watch (glasses)"],
];

// Draws a stamp centered at (x, y); u: its size in pixels (about a staff space and a half)
export function drawStamp(ctx, k, x, y, u, color) {
  ctx.save();
  ctx.strokeStyle = ctx.fillStyle = color;
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(1, u * 0.09);
  const line = (pts) => { ctx.beginPath(); pts.forEach(([a, b], i) => (i ? ctx.lineTo(x + a * u, y + b * u) : ctx.moveTo(x + a * u, y + b * u))); ctx.stroke(); };
  const dyn = (text) => {
    ctx.font = `italic 700 ${Math.round(u * 1.25)}px "Times New Roman", Georgia, serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x, y);
  };
  // performance directions in words (rit., a tempo, una corda...): italic, not bold
  const words = (text) => {
    ctx.font = `italic 400 ${Math.round(u * 1.05)}px "Times New Roman", Georgia, serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x, y);
  };
  switch (k) {
    case "ppp": case "pp": case "p": case "mp": case "mf": case "f": case "ff": case "fff": case "fp": case "sf": case "sfz": case "rf": dyn(k); break;
    case "cresc.": case "dim.": case "rit.": case "accel.": case "a tempo": case "una corda": case "tre corde": words(k); break;
    case "tr": ctx.font = `italic 700 ${Math.round(u * 1.2)}px "Times New Roman", Georgia, serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("tr", x, y); break;
    case "8va": case "8vb":
      ctx.font = `italic 700 ${Math.round(u * 0.95)}px "Times New Roman", Georgia, serif`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
      ctx.fillText(k, x - u * 1.4, y);
      ctx.setLineDash([u * 0.25, u * 0.2]); line([[0.6, k === "8va" ? -0.35 : 0.35], [1.8, k === "8va" ? -0.35 : 0.35], [1.8, k === "8va" ? 0.1 : -0.1]]); ctx.setLineDash([]); break;
    case "marcato": line([[-0.4, 0.35], [0, -0.4], [0.4, 0.35]]); break;
    case "mordent": ctx.lineWidth = Math.max(1, u * 0.11); line([[-0.8, 0.15], [-0.45, -0.3], [-0.2, 0.15], [0.15, -0.3], [0.45, 0.15], [0.8, -0.3]]); line([[-0.05, -0.55], [0.05, 0.4]]); break;
    case "turn":
      ctx.lineWidth = Math.max(1, u * 0.12);
      ctx.beginPath(); ctx.ellipse(x - u * 0.38, y, u * 0.38, u * 0.3, 0, 0.2 * Math.PI, 1.9 * Math.PI, true); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(x + u * 0.38, y, u * 0.38, u * 0.3, 0, 1.2 * Math.PI, 0.9 * Math.PI, true); ctx.stroke(); break;
    case "arpeggio": {
      ctx.beginPath();
      for (let i = 0; i <= 24; i++) { const t = i / 24, yy = y - u * 1.2 + t * u * 2.4, xx = x + Math.sin(t * Math.PI * 6) * u * 0.18; i ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); }
      ctx.stroke(); break;
    }
    case "segno":
      ctx.lineWidth = Math.max(1, u * 0.12);
      ctx.beginPath(); ctx.moveTo(x + u * 0.35, y - u * 0.45); ctx.bezierCurveTo(x - u * 0.6, y - u * 0.75, x - u * 0.6, y - u * 0.05, x, y); ctx.bezierCurveTo(x + u * 0.6, y + u * 0.05, x + u * 0.6, y + u * 0.75, x - u * 0.35, y + u * 0.45); ctx.stroke();
      line([[-0.55, 0.6], [0.55, -0.6]]);
      ctx.beginPath(); ctx.arc(x - u * 0.45, y - u * 0.05, u * 0.09, 0, 2 * Math.PI); ctx.arc(x + u * 0.45, y + u * 0.05, u * 0.09, 0, 2 * Math.PI); ctx.fill(); break;
    case "coda":
      ctx.lineWidth = Math.max(1, u * 0.12);
      ctx.beginPath(); ctx.ellipse(x, y, u * 0.42, u * 0.55, 0, 0, 2 * Math.PI); ctx.stroke();
      line([[-0.75, 0], [0.75, 0]]); line([[0, -0.8], [0, 0.8]]); break;
    case "cresc": line([[1.6, -0.45], [-1.6, 0], [1.6, 0.45]]); break;
    case "dim": line([[-1.6, -0.45], [1.6, 0], [-1.6, 0.45]]); break;
    case "accent": line([[-0.55, -0.3], [0.55, 0], [-0.55, 0.3]]); break;
    case "staccato": ctx.beginPath(); ctx.arc(x, y, u * 0.14, 0, 2 * Math.PI); ctx.fill(); break;
    case "tenuto": ctx.lineWidth = Math.max(1, u * 0.13); line([[-0.5, 0], [0.5, 0]]); break;
    case "fermata":
      ctx.beginPath(); ctx.arc(x, y + u * 0.35, u * 0.8, Math.PI, 2 * Math.PI); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y + u * 0.15, u * 0.13, 0, 2 * Math.PI); ctx.fill(); break;
    case "breath":
      ctx.beginPath(); ctx.arc(x, y - u * 0.25, u * 0.18, 0, 2 * Math.PI); ctx.fill();
      line([[0.12, -0.2], [0.05, 0.3], [-0.2, 0.55]]); break;
    case "caesura": ctx.lineWidth = Math.max(1, u * 0.13); line([[-0.35, 0.5], [0, -0.5]]); line([[0.05, 0.5], [0.4, -0.5]]); break;
    case "ped":
      ctx.font = `italic 700 ${Math.round(u * 1.05)}px "Times New Roman", Georgia, serif`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("Ped.", x, y); break;
    case "release":
      for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 4; line([[-0.45 * Math.cos(a), -0.45 * Math.sin(a)], [0.45 * Math.cos(a), 0.45 * Math.sin(a)]]); }
      ctx.beginPath(); ctx.arc(x, y, u * 0.16, 0, 2 * Math.PI); ctx.stroke(); break;
    case "circle": ctx.beginPath(); ctx.ellipse(x, y, u * 1.3, u * 0.9, 0, 0, 2 * Math.PI); ctx.stroke(); break;
    case "check": line([[-0.5, 0], [-0.15, 0.4], [0.55, -0.45]]); break;
    case "eyes":
      ctx.beginPath(); ctx.arc(x - u * 0.4, y, u * 0.3, 0, 2 * Math.PI); ctx.stroke();
      ctx.beginPath(); ctx.arc(x + u * 0.4, y, u * 0.3, 0, 2 * Math.PI); ctx.stroke();
      line([[-0.1, -0.05], [0.1, -0.05]]); break;
    default: dyn(k);
  }
  ctx.restore();
}

export class Marks {
  // save(data): called (a moment after) each change; enabled(): whether drawing is allowed now (not locked, say)
  constructor({ save, enabled = () => true } = {}) {
    this.pages = {};
    this.layers = new Map(); // page -> its canvas on screen
    this.tool = { kind: "pen", color: INKS.black }; // kind: pen, highlight, text, stamp, finger (digit), erase, move
    this.hlColor = HIGHLIGHTS.yellow;
    this.digit = "1";
    this.stamp = "mf";
    this.size = 1; // stroke size, 0.3 to 3 (1 is the usual pen)
    this.onText = null; // (page, x, y, clientX, clientY, note): the page asks for the words of a text note there (note: one to change)
    this.resizing = null; // a marking being pinched, turned or resized by a handle ({ page, s, from, mid, A })
    this.selected = null; // the marking picked with Select ({ page, s }): handles to turn and resize it, a panel to edit it
    this.onSelect = null; // (selected or null): the selection appeared, changed or went
    this.guides = []; // alignment lines shown while moving or turning ({ x } or { y } page fractions, or { angle })
    this.markMode = false; // fingers draw too
    this.undoStack = [];
    this.save = save;
    this.enabled = enabled;
    this.active = null;
    this.lastPen = -1e9;
    this.saveTimer = 0;
  }

  load(data) {
    this.pages = (data && data.pages) || {};
    this.undoStack = [];
    for (const page of this.layers.keys()) this.draw(page);
  }

  data() { return { v: 1, pages: this.pages }; }
  count() { return Object.values(this.pages).reduce((n, list) => n + list.length, 0); }

  // save at once anything not saved yet (before another piece opens)
  flush() {
    if (!this.saveTimer) return;
    clearTimeout(this.saveTimer);
    this.saveTimer = 0;
    if (this.save) this.save(this.data());
  }

  changed() {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => { this.saveTimer = 0; if (this.save) this.save(this.data()); }, 400);
  }

  // A transparent canvas the size of the page, with this page's markings
  // crop: the part of the page showing ({ x0, y0, x1, y1 } as page fractions; the whole page if not given)
  layer(page, w, h, crop, res = 1) {
    const c = document.createElement("canvas");
    c.crop = crop || { x0: 0, y0: 0, x1: 1, y1: 1 };
    c.className = "marks";
    const dpr = Math.min(window.devicePixelRatio || 1, 2) * res; // (res: finer, for a page that is drawn larger)
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    c.style.width = `${w}px`;
    c.style.height = `${h}px`;
    c.dataset.page = String(page);
    this.layers.set(page, c);
    this.draw(page);
    if (this.selected && this.selected.page === page && this.onSelect) setTimeout(() => this.onSelect && this.onSelect(this.selected), 0); // drawn again: the panel follows
    return c;
  }

  draw(page) {
    const c = this.layers.get(page);
    if (!c) return;
    c.getContext("2d").clearRect(0, 0, c.width, c.height);
    for (const s of this.pages[page] || []) this.paintOn(c, s);
    const t = this.resizing, sel = this.selected;
    if (t && t.page === page) this.decorate(c, t.s, true);
    else if (sel && sel.page === page && this.markMode) this.decorate(c, sel.s, this.tool.kind === "move");
  }

  // how much taller than wide a page is (from its layer on screen; a US letter page if not shown)
  aspect(page) {
    const c = this.layers.get(page);
    if (!c || !c.width) return 1.294;
    const k = c.crop;
    return (c.height / (k.y1 - k.y0)) / (c.width / (k.x1 - k.x0));
  }

  // paint a stroke on a layer, through the layer's crop
  paintOn(c, s) {
    const k = c.crop, ctx = c.getContext("2d");
    const W = c.width / (k.x1 - k.x0), H = c.height / (k.y1 - k.y0);
    ctx.save();
    ctx.translate(-k.x0 * W, -k.y0 * H);
    this.paint(ctx, s, W, H);
    ctx.restore();
  }

  // a page's markings drawn onto any canvas of the whole page (for exporting)
  drawPageInto(ctx, page, W, H) {
    for (const s of this.pages[page] || []) this.paint(ctx, s, W, H);
  }

  paint(ctx, s, W, H) {
    ctx.save();
    if (!isStroke(s) && s.r) { // a turned stamp, number or note: turned around its middle
      const [cx, cy] = this.center(s, H / W);
      ctx.translate(cx * W, cy * H);
      ctx.rotate((s.r * Math.PI) / 180);
      ctx.translate(-cx * W, -cy * H);
    }
    if (s.t === "stamp") {
      drawStamp(ctx, s.k, s.x * W, s.y * H, 0.022 * W * (s.z || 1), s.c);
    } else if (s.t === "note") {
      ctx.fillStyle = s.c;
      const px = Math.round(0.02 * W * (s.z || 1));
      ctx.font = `600 ${px}px "Atkinson Hyperlegible", "Helvetica Neue", Arial, sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      String(s.s).split("\n").forEach((ln, i) => ctx.fillText(ln, s.x * W, s.y * H + i * px * 1.2));
    } else if (s.t === "text") {
      ctx.fillStyle = s.c;
      ctx.font = `700 ${Math.round(0.026 * W * Math.sqrt(s.z || 1))}px "Atkinson Hyperlegible", "Helvetica Neue", Arial, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(s.s, s.x * W, s.y * H);
    } else if (s.t === "hl") {
      ctx.globalCompositeOperation = "multiply";
      ctx.strokeStyle = s.c ? washOf(s.c) : HIGHLIGHT;
      ctx.lineCap = ctx.lineJoin = "round";
      ctx.lineWidth = s.w * W;
      ctx.beginPath();
      for (let i = 0; i < s.p.length; i += 3) (i ? ctx.lineTo : ctx.moveTo).call(ctx, s.p[i] * W, s.p[i + 1] * H);
      if (s.p.length === 3) ctx.lineTo(s.p[0] * W + 0.1, s.p[1] * H);
      ctx.stroke();
    } else {
      ctx.strokeStyle = s.c;
      ctx.fillStyle = s.c;
      ctx.lineCap = ctx.lineJoin = "round";
      if (s.p.length === 3) { // a dot
        ctx.beginPath();
        ctx.arc(s.p[0] * W, s.p[1] * H, (s.w * W * (0.6 + s.p[2])) / 2, 0, 2 * Math.PI);
        ctx.fill();
      }
      for (let i = 3; i < s.p.length; i += 3) {
        ctx.lineWidth = s.w * W * (0.6 + (s.p[i + 2] + s.p[i - 1]) / 2); // firmer pressure, thicker line
        ctx.beginPath();
        ctx.moveTo(s.p[i - 3] * W, s.p[i - 2] * H);
        ctx.lineTo(s.p[i] * W, s.p[i + 1] * H);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Pencil and finger input on the music
  attach(root) {
    const swallow = (e) => { e.stopPropagation(); e.preventDefault(); };
    root.addEventListener("pointerdown", (e) => {
      const pen = e.pointerType === "pen";
      // the hand resting on the screen while writing: ignore it
      if (!pen && (this.active || performance.now() - this.lastPen < 600)) { swallow(e); return; }
      if (!this.enabled() || !this.markMode) return;
      const unit = e.target.closest && e.target.closest(".page");
      if (!unit) return;
      const page = Number(unit.dataset.page);
      const c = this.layers.get(page);
      if (!c || !c.isConnected) return;
      swallow(e);
      if (pen) this.lastPen = performance.now();
      const r = c.getBoundingClientRect(), k = c.crop;
      // where on the page (fractions of the whole page, whatever part of it shows)
      const at = (ev) => [k.x0 + ((ev.clientX - r.left) / r.width) * (k.x1 - k.x0), k.y0 + ((ev.clientY - r.top) / r.height) * (k.y1 - k.y0), ev.pressure > 0 && ev.pointerType === "pen" ? ev.pressure : 0.5];
      const scale = { x: r.width / (k.x1 - k.x0), y: r.height / (k.y1 - k.y0) }; // screen pixels per page fraction
      const [x, y, p] = at(e);
      const kind = this.tool.kind;
      // Select: the picked marking's knobs turn or resize it; a marking under the finger or Pencil is picked and can be
      // dragged; an empty spot lets go of it (and the page moves instead, when zoomed in)
      if (kind === "move") {
        const handle = this.handleAt(page, x, y, scale);
        if (handle) {
          swallow(e);
          try { root.setPointerCapture(e.pointerId); } catch {}
          const sel = this.selected;
          this.startResize(sel);
          const m = this.resizing.mid;
          this.active = { id: e.pointerId, page, c, r: scale, at, handle, s: sel.s, m, a0: Math.atan2((y - m[1]) * scale.y, (x - m[0]) * scale.x), d0: Math.max(4, Math.hypot((x - m[0]) * scale.x, (y - m[1]) * scale.y)) };
          if (this.onSelect) this.onSelect(null);
          return;
        }
        const hit = this.hitAt(page, x, y, scale);
        if (!hit) { this.active = null; this.deselect(); return; } // not ours: the music stand handles it
        swallow(e);
        try { root.setPointerCapture(e.pointerId); } catch {}
        this.active = { id: e.pointerId, page, c, r: scale, at, move: hit, from: snapshot(hit), start: [x, y], last: [x, y] };
        const was = this.selected;
        this.selected = { page, s: hit };
        if (was && was.page !== page) this.draw(was.page);
        this.draw(page);
        return;
      }
      swallow(e);
      try { root.setPointerCapture(e.pointerId); } catch {}
      // stamps, finger numbers and text go where the finger lifts (a second finger turns it into a pinch instead)
      if (kind === "finger" || kind === "stamp" || kind === "text") {
        this.active = { id: e.pointerId, page, c, r: scale, at, tap: { x, y, cx: e.clientX, cy: e.clientY, kind } };
        return;
      }
      this.active = { id: e.pointerId, page, c, r: scale, at, erased: [] };
      if (this.tool.kind === "erase") { this.eraseAt(this.active, x, y); return; }
      const hl = this.tool.kind === "highlight";
      this.active.stroke = hl ? { t: "hl", c: this.hlColor, w: 0.018 * this.size, p: [x, y, p] } : { t: "pen", c: this.tool.color, w: 0.0022 * this.size, p: [x, y, p] };
      this.paintOn(c, this.active.stroke);
    }, true);
    root.addEventListener("pointermove", (e) => {
      const a = this.active;
      if (!a || e.pointerId !== a.id) return;
      swallow(e);
      if (e.pointerType === "pen") this.lastPen = performance.now();
      if (a.tap) return;
      if (a.handle) {
        const [x, y] = a.at(e), m = a.m, dx = (x - m[0]) * a.r.x, dy = (y - m[1]) * a.r.y;
        if (a.handle === "turn") this.resizeTo(1, ((Math.atan2(dy, dx) - a.a0) * 180) / Math.PI);
        else this.resizeTo(Math.hypot(dx, dy) / a.d0, 0);
        return;
      }
      if (a.move) {
        const [x, y] = a.at(e);
        if (!a.moving && Math.hypot((x - a.start[0]) * a.r.x, (y - a.start[1]) * a.r.y) > 3 && this.onSelect) { a.moving = true; this.onSelect(null); }
        a.last = [x, y];
        restore(a.move, a.from);
        const [ddx, ddy] = this.alignMove(a.page, a.move, x - a.start[0], y - a.start[1], a.r);
        this.shift(a.move, ddx, ddy);
        this.draw(a.page);
        return;
      }
      const events = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const ev of events.length ? events : [e]) {
        const [x, y, p] = a.at(ev);
        if (this.tool.kind === "erase") { this.eraseAt(a, x, y); continue; }
        const s = a.stroke, n = s.p.length;
        const dx = (x - s.p[n - 3]) * a.r.x, dy = (y - s.p[n - 2]) * a.r.y;
        if (dx * dx + dy * dy < 1.5) continue;
        s.p.push(x, y, p);
        if (s.t === "pen") this.paintOn(a.c, { ...s, p: s.p.slice(-6) });
      }
      if (a.stroke && a.stroke.t === "hl") this.drawWith(a.page, a.stroke);
    }, true);
    const end = (e) => {
      const a = this.active;
      if (!a || e.pointerId !== a.id) return;
      swallow(e);
      if (e.pointerType === "pen") this.lastPen = performance.now();
      this.active = null;
      if (a.tap) {
        const [x, y] = a.at(e), t = a.tap;
        if (Math.hypot((x - t.x) * a.r.x, (y - t.y) * a.r.y) > 14 || e.type === "pointercancel") return;
        if (t.kind === "finger") this.add(a.page, { t: "text", s: this.digit, x: t.x, y: t.y, c: this.tool.color === INKS.black ? INKS.blue : this.tool.color, z: this.size });
        else if (t.kind === "stamp") this.add(a.page, { t: "stamp", k: this.stamp, x: t.x, y: t.y, c: this.tool.color, z: this.size });
        else if (this.onText) this.onText(a.page, t.x, t.y, t.cx, t.cy, this.hitAt(a.page, t.x, t.y, a.r, (s) => s.t === "note"));
        return;
      }
      if (a.handle) { this.endResize(); return; }
      if (a.move) {
        const moved = Math.hypot((a.last[0] - a.start[0]) * a.r.x, (a.last[1] - a.start[1]) * a.r.y) > 1;
        if (moved) { this.undoStack.push({ page: a.page, moved: a.move, from: a.from }); this.changed(); }
        else restore(a.move, a.from);
        this.guides = [];
        this.select(a.page, a.move); // picked: its panel shows (change its color, size, angle, words)
        return;
      }
      if (this.tool.kind === "erase") {
        if (a.erased.length) { this.undoStack.push({ page: a.page, erased: a.erased }); this.changed(); }
        return;
      }
      this.add(a.page, a.stroke);
    };
    root.addEventListener("pointerup", end, true);
    root.addEventListener("pointercancel", end, true);
  }

  // the page as it will look with a stroke still being drawn (for the highlighter, drawn whole each time), or with a
  // marking outlined (a text note whose words are being changed)
  drawWith(page, stroke, picked = null) {
    this.draw(page);
    const c = this.layers.get(page);
    if (!c) return;
    if (stroke) this.paintOn(c, stroke);
    if (picked) this.decorate(c, picked, false);
  }

  // the marking's box before turning (page fractions; roughly, for text and stamps). A: page height / width
  rawBox(s, A = 1.294) {
    if (isStroke(s)) {
      let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
      for (let i = 0; i < s.p.length; i += 3) { x0 = Math.min(x0, s.p[i]); x1 = Math.max(x1, s.p[i]); y0 = Math.min(y0, s.p[i + 1]); y1 = Math.max(y1, s.p[i + 1]); }
      const h = (s.w || 0) / 2;
      return { x0: x0 - h, y0: y0 - h / A, x1: x1 + h, y1: y1 + h / A };
    }
    const z = s.z || 1;
    if (s.t === "note") {
      const lines = String(s.s).split("\n"), w = 0.011 * z * Math.max(...lines.map((l) => l.length));
      return { x0: s.x, y0: s.y, x1: s.x + w, y1: s.y + (0.024 * z * lines.length) / A };
    }
    const r = s.t === "stamp" ? 0.03 * z : 0.016 * Math.sqrt(z);
    return { x0: s.x - r, y0: s.y - r * 0.8, x1: s.x + r, y1: s.y + r * 0.8 };
  }

  // the point a marking turns and grows around
  center(s, A = 1.294) {
    if (!isStroke(s) && s.t !== "note") return [s.x, s.y];
    const b = this.rawBox(s, A);
    return [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
  }

  // a point turned by deg around (cx, cy), on a page A times taller than wide (page fractions)
  static turnPoint(x, y, cx, cy, deg, A) {
    const t = (deg * Math.PI) / 180, X = x - cx, Y = (y - cy) * A;
    return [cx + X * Math.cos(t) - Y * Math.sin(t), cy + (X * Math.sin(t) + Y * Math.cos(t)) / A];
  }

  // a marking's box on the page, turned (page fractions)
  bounds(s, A = 1.294) {
    const b = this.rawBox(s, A);
    if (isStroke(s) || !s.r) return b;
    const [cx, cy] = this.center(s, A);
    const pts = [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]].map(([x, y]) => Marks.turnPoint(x, y, cx, cy, s.r, A));
    return { x0: Math.min(...pts.map((p) => p[0])), y0: Math.min(...pts.map((p) => p[1])), x1: Math.max(...pts.map((p) => p[0])), y1: Math.max(...pts.map((p) => p[1])) };
  }

  // the outline of a picked marking, its handles and the alignment lines, in units of sx, sy per page fraction
  // (u: those units per screen pixel): { c, corners, handle, corner, r }
  geometry(s, sx, sy, u = 1) {
    const A = sy / sx, b = this.rawBox(s, A), [cx, cy] = this.center(s, A);
    const r = isStroke(s) ? 0 : s.r || 0, t = (r * Math.PI) / 180, co = Math.cos(t), si = Math.sin(t);
    const c = [cx * sx, cy * sy];
    const hw = ((b.x1 - b.x0) * sx) / 2 + 7 * u, hh = ((b.y1 - b.y0) * sy) / 2 + 7 * u;
    const ox = ((b.x0 + b.x1) / 2 - cx) * sx, oy = ((b.y0 + b.y1) / 2 - cy) * sy; // box middle off the turning point
    const at = (lx, ly) => [c[0] + (lx + ox) * co - (ly + oy) * si, c[1] + (lx + ox) * si + (ly + oy) * co];
    const corners = [at(-hw, -hh), at(hw, -hh), at(hw, hh), at(-hw, hh)];
    return { c, corners, top: at(0, -hh), handle: at(0, -hh - 28 * u), corner: corners[2], r };
  }

  // draw the dashed outline (with handles to turn and resize when `handles`) and any alignment lines on a layer
  decorate(c, s, handles) {
    const k = c.crop, ctx = c.getContext("2d");
    const W = c.width / (k.x1 - k.x0), H = c.height / (k.y1 - k.y0), dpr = c.width / (parseFloat(c.style.width) || c.width);
    const g = this.geometry(s, W, H, dpr), blue = "#0068db";
    ctx.save();
    ctx.translate(-k.x0 * W, -k.y0 * H);
    ctx.lineWidth = 1.5 * dpr;
    for (const l of this.guides) { // alignment lines across the page
      ctx.strokeStyle = "rgba(31, 138, 208, 0.85)";
      ctx.setLineDash([4 * dpr, 3 * dpr]);
      ctx.beginPath();
      if (l.x !== undefined) { ctx.moveTo(l.x * W, 0); ctx.lineTo(l.x * W, H); }
      if (l.y !== undefined) { ctx.moveTo(0, l.y * H); ctx.lineTo(W, l.y * H); }
      if (l.angle !== undefined) { // a right angle reached while turning: a line through the marking along it
        const t = (l.angle * Math.PI) / 180, R = Math.max(W, H);
        ctx.moveTo(g.c[0] - Math.cos(t) * R, g.c[1] - Math.sin(t) * R);
        ctx.lineTo(g.c[0] + Math.cos(t) * R, g.c[1] + Math.sin(t) * R);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = blue;
    ctx.setLineDash([6 * dpr, 4 * dpr]);
    ctx.beginPath();
    g.corners.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.stroke();
    if (handles) {
      ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(...g.top); ctx.lineTo(...g.handle); ctx.stroke();
      const knob = (x, y, square) => {
        ctx.fillStyle = "#fffdf8";
        ctx.strokeStyle = blue;
        ctx.lineWidth = 2 * dpr;
        ctx.beginPath();
        if (square) ctx.rect(x - 6 * dpr, y - 6 * dpr, 12 * dpr, 12 * dpr);
        else ctx.arc(x, y, 7.5 * dpr, 0, 2 * Math.PI);
        ctx.fill();
        ctx.stroke();
      };
      knob(...g.handle, false);
      knob(...g.corner, true);
      if (this.resizing && this.resizing.turning) { // the angle, beside the turning handle
        const deg = Math.round(((s.r || 0) % 360 + 360) % 360);
        ctx.font = `700 ${Math.round(12 * dpr)}px "Atkinson Hyperlegible", Arial, sans-serif`;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillStyle = blue;
        ctx.fillText(`${deg}°`, g.handle[0] + 12 * dpr, g.handle[1]);
      }
    }
    ctx.restore();
  }

  // inside (or within reach of) a marking's turned box? (screen pixels from page fractions by scale)
  nearBox(s, x, y, scale, reach) {
    const A = scale.y / scale.x, b = this.rawBox(s, A);
    if (!isStroke(s) && s.r) { const [cx, cy] = this.center(s, A); [x, y] = Marks.turnPoint(x, y, cx, cy, -s.r, A); }
    const dx = Math.max(b.x0 - x, 0, x - b.x1) * scale.x, dy = Math.max(b.y0 - y, 0, y - b.y1) * scale.y;
    return Math.hypot(dx, dy) < reach;
  }

  // the topmost marking at (x, y) on a page, within a finger's width (scale: screen pixels per page fraction);
  // the picked marking first, anywhere in its box
  hitAt(page, x, y, scale, which = null) {
    const list = this.pages[page] || [];
    const reach = 16, sel = this.selected;
    if (sel && sel.page === page && list.includes(sel.s) && (!which || which(sel.s)) && this.nearBox(sel.s, x, y, scale, reach)) return sel.s;
    for (let i = list.length - 1; i >= 0; i--) {
      const s = list[i];
      if (which && !which(s)) continue;
      if (isStroke(s)) {
        for (let j = 0; j < s.p.length; j += 3) if (Math.hypot((s.p[j] - x) * scale.x, (s.p[j + 1] - y) * scale.y) < reach + (s.t === "hl" ? 10 : 2)) return s;
        continue;
      }
      if (this.nearBox(s, x, y, scale, reach)) return s;
    }
    return null;
  }

  // the picked marking's turning knob or resizing corner under (x, y): "turn", "size" or null
  handleAt(page, x, y, scale) {
    const sel = this.selected;
    if (!sel || sel.page !== page || this.tool.kind !== "move") return null;
    const g = this.geometry(sel.s, scale.x, scale.y, 1), px = [x * scale.x, y * scale.y];
    const d = (q) => Math.hypot(q[0] - px[0], q[1] - px[1]);
    if (d(g.handle) < 22) return "turn";
    if (d(g.corner) < 20) return "size";
    return null;
  }

  // pick a marking (Select): handles show, the page asks for its panel; null lets go
  select(page, s) {
    const was = this.selected;
    this.selected = s ? { page, s } : null;
    if (was && (!s || was.page !== page)) this.draw(was.page);
    if (s) this.draw(page);
    if (this.onSelect) this.onSelect(this.selected);
  }

  deselect() { if (this.selected) this.select(null, null); }

  // where the picked marking is on the screen ({ left, top, right, bottom }), or null when its page isn't showing
  selectionRect() {
    const sel = this.selected, c = sel && this.layers.get(sel.page);
    if (!c || !c.isConnected) return null;
    const r = c.getBoundingClientRect(), k = c.crop, sx = r.width / (k.x1 - k.x0), sy = r.height / (k.y1 - k.y0);
    const g = this.geometry(sel.s, sx, sy, 1), xs = [...g.corners, g.handle].map((p) => r.left + p[0] - k.x0 * sx), ys = [...g.corners, g.handle].map((p) => r.top + p[1] - k.y0 * sy);
    return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
  }

  // the picked marking changed by fn, as one Undo step
  editSelected(fn) {
    const sel = this.selected;
    if (!sel) return false;
    const from = snapshot(sel.s);
    fn(sel.s);
    this.undoStack.push({ page: sel.page, moved: sel.s, from });
    this.draw(sel.page);
    this.changed();
    if (this.onSelect) this.onSelect(this.selected);
    return true;
  }

  recolor(color) { return this.editSelected((s) => { s.c = color; }); }

  // turn the picked marking by deg (Turn left / right), or onto the nearest right angle (Straighten)
  turnBy(deg) {
    const sel = this.selected;
    if (!sel) return false;
    this.startResize(sel);
    this.resizeTo(1, deg, false);
    this.endResize();
    return true;
  }

  straighten() {
    const sel = this.selected;
    if (!sel) return false;
    const r = sel.s.r || 0, n = Math.round(r / 90) * 90;
    return n !== r ? this.turnBy(n - r) : false;
  }

  // the picked marking's size (1 = as placed at the usual size): live while a slider moves, one Undo step at its end
  sizeTo(z, done = false) {
    const sel = this.selected;
    if (!sel) return;
    if (!this.resizing) this.startResize(sel);
    this.resizeTo(z / this.resizing.from.z, 0, false);
    if (done) this.endResize();
  }

  removeSelected() {
    const sel = this.selected, list = sel && this.pages[sel.page];
    if (!list || !list.includes(sel.s)) return false;
    list.splice(list.indexOf(sel.s), 1);
    this.undoStack.push({ page: sel.page, erased: [sel.s] });
    this.selected = null;
    this.draw(sel.page);
    this.changed();
    if (this.onSelect) this.onSelect(null);
    return true;
  }

  // a move by (dx, dy) nudged so the marking's middle lines up with another marking's middle (within 6 pixels), with
  // the lines it lines up on shown; the nudged move is returned
  alignMove(page, s, dx, dy, scale) {
    const A = scale.y / scale.x, [cx, cy] = this.center(s, A), mx = cx + dx, my = cy + dy;
    let bx = null, by = null;
    for (const o of this.pages[page] || []) {
      if (o === s) continue;
      const [ox, oy] = this.center(o, A);
      if (Math.abs(ox - mx) * scale.x < 6 && (bx === null || Math.abs(ox - mx) < Math.abs(bx - mx))) bx = ox;
      if (Math.abs(oy - my) * scale.y < 6 && (by === null || Math.abs(oy - my) < Math.abs(by - my))) by = oy;
    }
    this.guides = [];
    if (bx !== null) { dx += bx - mx; this.guides.push({ x: bx }); }
    if (by !== null) { dy += by - my; this.guides.push({ y: by }); }
    return [dx, dy];
  }

  shift(s, dx, dy) {
    if (s.p) for (let i = 0; i < s.p.length; i += 3) { s.p[i] += dx; s.p[i + 1] += dy; }
    if (s.x !== undefined) { s.x += dx; s.y += dy; }
  }

  // stop a stroke or tap being made (two fingers came down: it's a pinch)
  cancelActive() {
    const a = this.active;
    if (!a) return;
    this.active = null;
    if (a.move) restore(a.move, a.from);
    if (a.handle) this.resizing = null;
    this.guides = [];
    if (a.erased && a.erased.length) { this.undoStack.push({ page: a.page, erased: a.erased }); this.changed(); }
    this.draw(a.page);
  }

  // a text note typed at (x, y) on a page
  addNote(page, x, y, text) {
    const s = String(text || "").trim();
    if (s) this.add(page, { t: "note", s, x, y, c: this.tool.color, z: this.size });
  }

  // new words for a text note already on a page (no words: the note goes; Undo brings either back)
  editNote(page, note, text) {
    const s = String(text || "").trim(), list = this.pages[page] || [];
    if (!list.includes(note) || s === note.s) return false;
    if (!s) { list.splice(list.indexOf(note), 1); this.undoStack.push({ page, erased: [note] }); }
    else { this.undoStack.push({ page, moved: note, from: { s: note.s } }); note.s = s; }
    this.draw(page);
    this.changed();
    return true;
  }

  // the marking under a point on the screen (where a pinch would resize and turn it), or null
  sizedAt(cx, cy) {
    for (const [page, c] of this.layers) {
      if (!c.isConnected) continue;
      const r = c.getBoundingClientRect(), k = c.crop;
      if (cx < r.left - 16 || cx > r.right + 16 || cy < r.top - 16 || cy > r.bottom + 16) continue;
      const x = k.x0 + ((cx - r.left) / r.width) * (k.x1 - k.x0), y = k.y0 + ((cy - r.top) / r.height) * (k.y1 - k.y0);
      // pen and highlighter strokes only once picked (strokes cover the page: a pinch near one would rarely mean it)
      const sel = this.selected;
      const s = this.hitAt(page, x, y, { x: r.width / (k.x1 - k.x0), y: r.height / (k.y1 - k.y0) }, (m) => !isStroke(m) || (sel && sel.s === m));
      if (s) return { page, s };
    }
    return null;
  }

  // change a marking's size and angle: begin; by f (bigger) and deg (turned, landing on a right angle within SNAP when
  // snap); end (one Undo step). Pen and highlighter strokes are redrawn bigger and turned; the others keep z and r.
  startResize(hit) {
    const s = hit.s, A = this.aspect(hit.page);
    this.resizing = { page: hit.page, s, from: snapshot(s), mid: this.center(s, A), A };
    this.draw(hit.page);
  }

  resizeTo(f, deg = 0, snap = true) {
    const t = this.resizing;
    if (!t) return;
    const s = t.s, A = t.A, from = t.from;
    restore(s, from);
    let r = norm(from.r + deg);
    this.guides = [];
    const snapped = snap && deg ? snapAngle(r) : null;
    if (snapped !== null) { r = snapped; this.guides = [{ angle: r }, { angle: r + 90 }]; }
    t.turning = !!deg;
    if (isStroke(s)) {
      const z = Math.min(8, Math.max(0.2, from.z * f)), k = z / from.z, turn = r - from.r, [mx, my] = t.mid;
      for (let i = 0; i < s.p.length; i += 3) {
        const x = mx + (s.p[i] - mx) * k, y = my + (s.p[i + 1] - my) * k;
        [s.p[i], s.p[i + 1]] = turn ? Marks.turnPoint(x, y, mx, my, turn, A) : [x, y];
      }
      s.w = from.w * k;
      s.z = z;
      s.r = r;
    } else {
      s.z = Math.min(8, Math.max(0.3, from.z * f));
      s.r = r;
      const [cx, cy] = this.center(s, A); // keep the marking's middle where it was (text notes grow from a corner)
      s.x += t.mid[0] - cx;
      s.y += t.mid[1] - cy;
    }
    this.draw(t.page);
  }

  endResize() {
    const t = this.resizing;
    if (!t) return;
    this.resizing = null;
    this.guides = [];
    const s = t.s, from = t.from;
    if (Math.abs((s.z || 1) - from.z) > 0.005 || Math.abs((s.r || 0) - from.r) > 0.01) { this.undoStack.push({ page: t.page, moved: s, from }); this.changed(); }
    if (this.tool.kind === "move" && (this.pages[t.page] || []).includes(s)) this.select(t.page, s);
    else this.draw(t.page);
    if (this.onSelect && this.selected) this.onSelect(this.selected);
  }

  add(page, stroke) {
    (this.pages[page] ||= []).push(stroke);
    this.undoStack.push({ page, added: stroke });
    this.draw(page);
    this.changed();
  }

  eraseAt(a, x, y) {
    const list = this.pages[a.page] || [];
    const rad = 10; // pixels on screen
    const near = (s) => {
      if (s.t === "text" || s.t === "stamp") return Math.hypot((s.x - x) * a.r.x, (s.y - y) * a.r.y) < rad + 12 * (s.z || 1);
      if (s.t === "note") {
        const w = 0.012 * String(s.s).length * (s.z || 1), h = 0.025 * (s.z || 1) * String(s.s).split("\n").length;
        return x >= s.x - 0.01 && x <= s.x + w + 0.01 && y >= s.y - 0.01 && y <= s.y + h + 0.01;
      }
      for (let i = 0; i < s.p.length; i += 3) if (Math.hypot((s.p[i] - x) * a.r.x, (s.p[i + 1] - y) * a.r.y) < rad + (s.t === "hl" ? 8 : 2)) return true;
      return false;
    };
    const keep = [];
    for (const s of list) { if (near(s)) a.erased.push(s); else keep.push(s); }
    if (keep.length !== list.length) { this.pages[a.page] = keep; this.draw(a.page); }
  }

  undo() {
    const u = this.undoStack.pop();
    if (!u) return false;
    const list = (this.pages[u.page] ||= []);
    if (u.added) { const i = list.lastIndexOf(u.added); if (i >= 0) list.splice(i, 1); }
    if (u.erased) list.push(...u.erased);
    if (u.cleared) this.pages[u.page] = u.cleared;
    if (u.moved) restore(u.moved, u.from);
    if (this.selected && !(this.pages[this.selected.page] || []).includes(this.selected.s)) this.selected = null;
    this.draw(u.page);
    if (this.onSelect) this.onSelect(this.selected);
    this.changed();
    return true;
  }

  clearPage(page) {
    const list = this.pages[page];
    if (!list || !list.length) return false;
    this.undoStack.push({ page, cleared: list });
    this.pages[page] = [];
    if (this.selected && this.selected.page === page) { this.selected = null; if (this.onSelect) this.onSelect(null); }
    this.draw(page);
    this.changed();
    return true;
  }
}
