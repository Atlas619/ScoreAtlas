// The scanner's heavy work, off the screen's thread (docs/scanner.md). { id, task, ... } in, { id, ... } or { id, error } out:
//   net: the page finder's numbers (engine/pagenet.bin)
//   live: a small camera picture (and a piece of the big one, for how sharp it is) -> where the page is and what is wrong with the picture
//   pages: a photo (and its corners, if the pianist set them) -> its page, or both pages of an open book: cut out, flat, clean, and measured
import { openNet } from "./engine/pagenet.js";
import { findPage, FINDER } from "./engine/pagefinder.js";
import { realEdges, edgesAt, proportion, cutOut, smaller, cleanLook, sharpen, grayOf, slant, toCorners, glance } from "./engine/scanpage.js";
import { photoNumbers, blur } from "./engine/photocheck.js";
import { straighten } from "./engine/layout.js";
import { upright } from "./engine/upright.js";
import { howItLies, rolled } from "./engine/scansheet.js";

let net = null;
const LONG = 3300; // pixels along a page's longer side at most (300 dots an inch on Letter paper)
const SHARP = 0.07; // a blur wider than this (in staff spaces) is taken out of the clean page
const sharper = (rgba, { w, h, numbers: n }, from) => { if (!n.wide || n.edge < from) return rgba; const [x, y] = n.wide.map((v) => Math.sqrt(Math.max(0.16, (v / 1.349) ** 2 - 0.16))); return sharpen(rgba, w, h, x, y); }; // (from a quarter to three quarters of the way is 1.349 widths of a Gauss curve; a sharp edge has 0.4 of its own)
const side = (p, q, w, h) => Math.hypot((p.x - q.x) * w, (p.y - q.y) * h);
const longest = (q, w, h) => Math.max(side(q[0], q[3], w, h), side(q[1], q[2], w, h), side(q[0], q[1], w, h), side(q[3], q[2], w, h));
const middle = (l) => ({ x: l.reduce((s, p) => s + p.x, 0) / l.length, y: l.reduce((s, p) => s + p.y, 0) / l.length }), towards = (q, o, w, h) => { const m = middle(o), d = q.map((p, i) => side(middle([p, q[(i + 1) % 4]]), m, w, h)); return d.indexOf(Math.min(...d)); }; // which side of a page is next to the other one
const onPage = (q, w, h) => { const [a, b, c, d, e, f, g, i] = toCorners(q.map((p) => ({ x: p.x * w - 0.5, y: p.y * h - 0.5 }))); return (u, v) => { const z = g * u + i * v + 1; return [(a * u + b * v + c) / z, (d * u + e * v + f) / z]; }; }; // where a spot of a flat page is in the picture
const WHOLE = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];

const TASKS = {
  net({ buf }) { net = openNet(buf); return {}; },

  // big: the longer side of a photo, video: of the camera's picture (piece: { rgba, w, h }, cut out of it at its full size), both in pixels
  live({ rgba, w, h, piece, big, video }) {
    const page = findPage(rgba, w, h, net); if (!page || page.score < FINDER.good) return { page: null };
    const long = Math.max(...page.pages.map((q) => longest(q, w, h))) / Math.max(w, h), looks = page.pages.map((q) => glance(rgba, w, h, q)), most = (k) => Math.max(...looks.map((l) => l[k]));
    const step = piece && blur(grayOf(piece.rgba), piece.w, piece.h); // (null: no ink there, nothing to be sharp)
    return { page, tilt: Math.max(...page.pages.map((q) => slant(q, w, h))), long: long * big, paper: Math.min(...looks.map((l) => l.paper)), uneven: most("uneven"), glare: most("glare"), ink: most("ink"), face: Float32Array.from(looks.flatMap((l) => [...l.face])), edge: step ? step / ((long * video) / 150) : 0 };
  },

  // first { step: true, pages: [{ corners, numbers, tilt, way, fold }], found, cut }, soon; then the same with the pages' pictures. The corners start at the
  // page's own top left: a page that lies on its side or its head is set upright (way: quarter turns; not with `corners`); fold: which side is the book's fold (-1: none)
  pages({ id, rgba, w, h, corners, look = "clean", fold = -1, reach = 0.004, sharp = SHARP }) {
    let found = null, list = corners ? [corners] : null;
    if (!list) { found = findPage(rgba, w, h, net); if (found && found.score < FINDER.good - 0.04) found = null; list = found ? found.pages : [WHOLE]; }
    const small = 1100, two = list.length > 1, edges = list.map((q, k) => { const f = two ? towards(q, list[1 - k], w, h) : found && found.fold >= 0 ? found.fold : fold, e = found || corners ? (corners ? edgesAt : realEdges)(rgba, w, h, q, { ...(corners ? { reach } : {}), book: f >= 0, keep: f < 0 ? [] : [f] }) : { corners: q, bow: [null, null, null, null] }; return { ...e, fold: f }; }); // (the fold is no edge)
    const formOf = (c, bow) => { const plain = { at: null, shape: found || corners ? proportion(c, w, h) : (side(c[0], c[1], w, h) + side(c[2], c[3], w, h)) / (side(c[0], c[3], w, h) + side(c[1], c[2], w, h)) }, s = bow.some(Boolean) && rolled(c, bow, w, h); return s && s.shape > plain.shape / 1.6 && s.shape < plain.shape * 1.6 ? s : plain; };
    const less = [null, { rgba, w, h }], shrunk = (c) => { const n = Math.max(1, Math.floor(Math.min(...c.map((p, i) => side(p, c[(i + 1) % 4], w, h))) / small)); return [n, (less[n] ||= smaller(rgba, w, h, n))]; }; // (small looks from a smaller photo: much faster)
    const lookAt = (c, at, W, H) => { const [n, p] = shrunk(c); return grayOf(cleanLook(cutOut(p.rgba, p.w, p.h, c, W, H, at && ((u, v) => at(u, v).map((x) => (x + 0.5) / n - 0.5))), W, H, { fine: 275 })); }, lookOf = (c, { at, shape }) => lookAt(c, at, small, Math.round(small / shape)); // (small, on white paper)
    if (!corners) { // (both pages of a book lie the same way: the surer one says it)
      const ways = edges.map((e) => { const f = formOf(e.corners, e.bow); e.look = lookOf(e.corners, f); return upright(e.look, small, Math.round(small / f.shape)); }), { turn } = ways.reduce((a, b) => (b.sure > a.sure ? b : a));
      if (turn) { const go = (l) => l.map((_, i) => l[(i - turn + 4) % 4]); for (const e of edges) { e.corners = go(e.corners); e.bow = go(e.bow); e.look = null; if (e.fold >= 0) e.fold = (e.fold + turn) % 4; } if (two && edges[0].fold === 3) edges.reverse(); } for (const e of edges) e.way = turn;
    }
    const cuts = edges.map(({ corners: c, bow, fold: f, look: seen, way = 0 }) => {
      let { shape, at } = formOf(c, bow), gray = seen || lookOf(c, { shape, at }), wave = straighten(gray, small, Math.round(small / shape), true);
      if ((found || corners) && (bow.some(Boolean) || (wave && wave.most > 2.5))) { ({ shape, at } = howItLies(rgba, w, h, { corners: c, bow }, { keep: f < 0 ? [] : [f], set: !!corners }, (at, W, H) => lookAt(c, at, W, H), small) || { shape, at }); gray = lookOf(c, { shape, at }); wave = straighten(gray, small, Math.round(small / shape), true); }
      const tall = Math.max(side(c[0], c[3], w, h), side(c[1], c[2], w, h)), wide = Math.max(side(c[0], c[1], w, h), side(c[3], c[2], w, h));
      const H = Math.round(Math.min(Math.max(tall, wide / shape), LONG / Math.max(1, shape))), W = Math.round(H * shape);
      const flat = at || onPage(c, w, h), sh = Math.round(small / shape); // (what bending is left shows in the staff lines, on white paper: gray hides it)
      const cut = cutOut(rgba, w, h, c, W, H, wave && wave.most >= 1.5 ? (u, v) => flat(u, v + wave.shift(u * small, v * sh) / sh) : at); return { cut, w: W, h: H, corners: at ? [at(0, 0), at(1, 0), at(1, 1), at(0, 1)].map(([x, y]) => ({ x: (x + 0.5) / w, y: (y + 0.5) / h })) : c, numbers: photoNumbers(grayOf(cut), W, H), tilt: slant(c, w, h), way, fold: f };
    });
    const about = { found: !!found, cut: !!found && found.cut };
    self.postMessage({ id, step: true, ...about, pages: cuts.map(({ cut, ...p }) => p) });
    return { ...about, pages: cuts.map(({ cut, ...p }) => ({ ...p, rgba: look === "clean" ? sharper(cleanLook(cut, p.w, p.h), p, sharp) : cut })) };
  },
};

// a page's picture as a file, where the browser can do that off the screen's thread; otherwise the app does it (scanner.js)
async function packed(p) {
  if (!self.OffscreenCanvas) return p; const c = new OffscreenCanvas(p.w, p.h), ctx = c.getContext("2d"); if (!ctx || !c.convertToBlob) return p;
  ctx.putImageData(new ImageData(p.rgba, p.w, p.h), 0, 0); const { rgba, ...rest } = p; return { ...rest, blob: await c.convertToBlob({ type: "image/jpeg", quality: 0.85 }) };
}

self.onmessage = async ({ data }) => {
  try { const r = TASKS[data.task](data); if (r.pages) r.pages = await Promise.all(r.pages.map(packed)); self.postMessage({ id: data.id, ...r }, (r.pages || []).filter((p) => p.rgba).map((p) => p.rgba.buffer)); } catch (err) { self.postMessage({ id: data.id, error: String((err && err.message) || err) }); }
};
