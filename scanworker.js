// The scanner's heavy work, off the screen's thread (docs/scanner.md). { id, task, ... } in, { id, ... } or { id, error } out:
//   net: the page finder's numbers (engine/pagenet.bin)
//   live: a small camera picture (and a piece of the big one, for how sharp it is) -> where the page is and what is wrong with the picture
//   pages: a photo (and its corners, if the pianist set them) -> its page, or both pages of an open book: cut out, flat, clean, and measured
import { openNet } from "./engine/pagenet.js";
import { findPage, FINDER } from "./engine/pagefinder.js";
import { realEdges, flat, proportion, cutOut, cleanLook, grayOf, slant, glance } from "./engine/scanpage.js";
import { photoNumbers } from "./engine/photocheck.js";
import { straighten } from "./engine/layout.js";

let net = null;
const LONG = 3300; // pixels along a page's longer side at most (300 dots an inch on Letter paper)
const side = (p, q, w, h) => Math.hypot((p.x - q.x) * w, (p.y - q.y) * h);

const TASKS = {
  net({ buf }) { net = openNet(buf); return {}; },

  live({ rgba, w, h, piece, big }) {
    const page = findPage(rgba, w, h, net); if (!page || page.score < FINDER.good) return { page: null };
    const long = Math.max(...page.pages.map((q) => Math.max(side(q[0], q[3], big, (big * h) / w), side(q[1], q[2], big, (big * h) / w), side(q[0], q[1], big, (big * h) / w)))), looks = page.pages.map((q) => glance(rgba, w, h, q));
    let edge = 0; if (piece) { const n = photoNumbers(grayOf(piece.rgba), piece.w, piece.h); edge = n.ink > 0.2 ? (n.edge * n.spacing) / (long / 150) : 0; } // (no ink there: nothing to be sharp)
    return { page, tilt: Math.max(...page.pages.map((q) => slant(q, w, h))), long, paper: Math.min(...looks.map((l) => l.paper)), uneven: Math.max(...looks.map((l) => l.uneven)), glare: Math.max(...looks.map((l) => l.glare)), face: Float32Array.from(looks.flatMap((l) => [...l.face])), edge };
  },

  pages({ rgba, w, h, corners, clean = true }) {
    let found = null, list = corners ? [corners] : null;
    if (!list) { found = findPage(rgba, w, h, net); if (found && found.score >= FINDER.good - 0.04) list = found.pages; else { found = null; list = [[{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }]]; } }
    const out = list.map((q, k) => {
      let c = q, bow = [null, null, null, null];
      if (found || corners) ({ corners: c, bow } = realEdges(rgba, w, h, q, { reach: corners ? 0.006 : 0.014, keep: list.length > 1 ? [k ? 3 : 1] : [] })); // (the fold is no edge)
      const shape = found || corners ? proportion(c, w, h) : w / h, tall = Math.max(side(c[0], c[3], w, h), side(c[1], c[2], w, h)), wide = Math.max(side(c[0], c[1], w, h), side(c[3], c[2], w, h)), H = Math.round(Math.min(Math.max(tall, wide / shape), LONG / Math.max(1, shape))), W = Math.round(H * shape);
      let lift = flat(c, bow, w, h); const small = 1100, sh = Math.round(small / shape), s = straighten(grayOf(cutOut(rgba, w, h, c, small, sh, lift)), small, sh); // what bending is left shows in the staff lines
      if (s) { const edge = lift; lift = (u, v) => { const v2 = v + s.shift(u * small, v * sh) / sh; return v2 - v + (edge ? edge(u, Math.max(0, Math.min(1, v2))) : 0); }; }
      const cut = cutOut(rgba, w, h, c, W, H, lift), numbers = photoNumbers(grayOf(cut), W, H);
      return { rgba: clean ? cleanLook(cut, W, H) : cut, w: W, h: H, corners: c, numbers, tilt: slant(c, w, h), face: glance(rgba, w, h, c).face };
    });
    return { pages: out, found: !!found, cut: !!found && found.cut };
  },
};

self.onmessage = ({ data }) => {
  try { const r = TASKS[data.task](data); self.postMessage({ id: data.id, ...r }, (r.pages || []).filter((p) => p.rgba).map((p) => p.rgba.buffer)); } catch (err) { self.postMessage({ id: data.id, error: String((err && err.message) || err) }); }
};
