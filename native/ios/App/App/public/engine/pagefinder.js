// Where is the page in a camera picture? (docs/scanner.md) A small network (pagenet.js) says which spots belong to the sheet or open book
// in front, and where its fold is; here straight sides are laid through that, and then moved onto the real edges of the full picture.
// Corners go around from the top left, in parts of the picture's width and height (0-1); a corner may lie outside of it.
import { runNet } from "./pagenet.js";

export const FINDER = {
  size: 192, // the longer side of the copy the network looks at
  minArea: 0.06, // of the picture: smaller is no page, or much too far away
  good: 0.86, // how well the four sides fit what the network sees (shared area / area of both), from which on it counts as found
  fold: 0.45, // how much of the fold has to be seen
  strip: 0.8, // of an open book: a page that runs out of the picture and shows less than this much of the other one isn't meant
};

// a smaller copy of an RGBA picture, each pixel the average of the ones it covers: all red, then all green, then all blue, 0-1
export function shrink(rgba, w, h, W, H) {
  const out = new Float32Array(W * H * 3), n = W * H, sx = Math.max(1, Math.floor(w / W / 4)), sy = Math.max(1, Math.floor(h / H / 4)); // (four samples across are enough)
  for (let y = 0; y < H; y++) {
    const y0 = Math.floor((y * h) / H), y1 = Math.max(y0 + 1, Math.floor(((y + 1) * h) / H));
    for (let x = 0; x < W; x++) {
      const x0 = Math.floor((x * w) / W), x1 = Math.max(x0 + 1, Math.floor(((x + 1) * w) / W)); let r = 0, g = 0, b = 0, k = 0;
      for (let yy = y0; yy < y1; yy += sy) for (let xx = x0; xx < x1; xx += sx) { const i = (yy * w + xx) * 4; r += rgba[i]; g += rgba[i + 1]; b += rgba[i + 2]; k++; }
      const i = y * W + x; k *= 255; out[i] = r / k; out[n + i] = g / k; out[2 * n + i] = b / k;
    }
  }
  return out;
}

export const area = (q) => Math.abs(q.reduce((s, p, i) => s + p.x * q[(i + 1) % q.length].y - q[(i + 1) % q.length].x * p.y, 0)) / 2;
const cross = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

// { pages: one or two times [top left, top right, bottom right, bottom left], score, cut: a page goes on outside the picture, size: its part of the picture,
// fold: which side of the one page is the fold of the book whose other page isn't meant (-1: none) }, or null
export function findPage(rgba, w, h, net, cfg = FINDER) {
  const k = cfg.size / Math.max(w, h), W = Math.max(48, Math.round((w * k) / 16) * 16), H = Math.max(48, Math.round((h * k) / 16) * 16);
  return pagesIn(runNet(net, shrink(rgba, w, h, W, H), W, H), cfg);
}

export function pagesIn({ w, h, sheet, fold }, cfg = FINDER) {
  const P = 3, W = w + 2 * P, H = h + 2 * P, map = largest(sheet, w, h, P, W, H); // (a rim of nothing around it: where the page leaves the picture, there is an edge too)
  if (map.reduce((a, b) => a + b, 0) < cfg.minArea * w * h) return null;
  const line = foldLine(map, fold, w, h, P, W, H, cfg), halves = line ? [-1, 1].map((s) => map.map((v, i) => v * Math.max(0, Math.min(1, 0.5 + s * line.side(i % W, (i / W) | 0))))) : [map];
  const off = 0.004, rim = 1.2 / w, spots = (q) => q.corners.map((p) => ({ x: (p.x + 0.5 - P) / w, y: (p.y + 0.5 - P) / h })), leaves = (q) => q.some((p, i) => { const n = q[(i + 1) % 4], out = (v) => v < -off || v > 1 + off, along = (a, b) => (a < rim && b < rim) || (a > 1 - rim && b > 1 - rim); return out(p.x) || out(p.y) || along(p.x, n.x) || along(p.y, n.y); });
  let quads = halves.map((m) => fitQuad(m, W, H));
  // the camera over one page of an open book: of the other one only a strip is in the picture
  if (line) for (const k of [0, 1]) { const q = quads[k], much = (m) => m.reduce((s, v) => s + (v >= 0.5), 0); if (!q || q.score < cfg.good || leaves(spots(q)) || much(halves[1 - k]) > cfg.strip * much(halves[k]) || !atRim(halves[1 - k], w, h, P, W)) continue; const page = spots(q); return { pages: [page], score: q.score, cut: false, size: area(page), fold: nearest(page.map((p) => ({ x: p.x * w + P - 0.5, y: p.y * h + P - 0.5 })), line.side) }; }
  if (line && quads.some((q) => !q || q.score < cfg.good - 0.06)) quads = [fitQuad(map, W, H)];
  if (quads.some((q) => !q)) return null;
  const pages = quads.map(spots);
  if (pages.length > 1) { const mid = (q) => [q.reduce((a, p) => a + p.x, 0), q.reduce((a, p) => a + p.y, 0)], [a, b] = pages.map(mid); if (Math.abs(a[0] - b[0]) * w > Math.abs(a[1] - b[1]) * h ? a[0] > b[0] : a[1] > b[1]) pages.reverse(); }
  return { pages, score: Math.min(...quads.map((q) => q.score)), cut: pages.some(leaves), size: pages.reduce((s, q) => s + area(q), 0), fold: -1 };
}
const atRim = (m, w, h, P, W) => m.some((v, i) => { const x = (i % W) - P, y = ((i / W) | 0) - P; return v >= 0.5 && (x < 1 || y < 1 || x >= w - 1 || y >= h - 1); });
// the side (0 top, 1 right ...) whose middle lies nearest to the fold's line
const nearest = (q, side) => { const d = q.map((p, i) => { const n = q[(i + 1) % 4]; return Math.abs(side((p.x + n.x) / 2, (p.y + n.y) / 2)); }); return d.indexOf(Math.min(...d)); };

// the biggest patch of paper only, holes (a finger, a dark picture) filled, inside the rim
function largest(sheet, w, h, P, W, H) {
  const m = new Float32Array(W * H), id = new Int32Array(W * H), stack = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) m[(y + P) * W + x + P] = sheet[y * w + x];
  const flood = (from, tag, ok) => { let n = 0; stack.push(from); id[from] = tag; while (stack.length) { const i = stack.pop(), x = i % W; n++; for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < W * H && !id[j] && ok(j)) { id[j] = tag; stack.push(j); } } return n; };
  let best = 0, most = 0, tag = 0; for (let i = 0; i < W * H; i++) if (m[i] >= 0.5 && !id[i]) { const n = flood(i, ++tag, (j) => m[j] >= 0.5); if (n > most) { most = n; best = tag; } }
  const mine = id.map((v) => (v === best && best ? 1 : 0)); id.fill(0); for (let i = 0; i < W * H; i++) id[i] = mine[i]; flood(0, 2, (j) => !mine[j]); // (what the outside can't reach is a hole)
  const near = (i) => id[i - 1] === 1 || id[i + 1] === 1 || id[i - W] === 1 || id[i + W] === 1;
  return m.map((v, i) => (id[i] === 1 ? v : id[i] === 0 ? 1 : near(i) ? Math.min(v, 0.499) : 0));
}

// the fold of an open book, a straight line all the way through the sheet (or null): side(x, y) how far to the right of it a spot is
function foldLine(map, fold, w, h, P, W, H, cfg) {
  let n = 0, sx = 0, sy = 0, xx = 0, xy = 0, yy = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = fold[y * w + x]; if (v < 0.3) continue; n += v; sx += v * x; sy += v * y; xx += v * x * x; xy += v * x * y; yy += v * y * y; }
  if (n < 6) return null;
  const mx = sx / n, my = sy / n, a = xx / n - mx * mx, b = xy / n - mx * my, d = yy / n - my * my, t = 0.5 * Math.atan2(2 * b, a - d), dx = Math.cos(t), dy = Math.sin(t); if (a * dy * dy - 2 * b * dx * dy + d * dx * dx > 4) return null; // (spread out: no line)
  let inside = 0, seen = 0; for (let k = -W; k < W; k++) { const x = Math.round(mx + k * dx), y = Math.round(my + k * dy); if (x < 0 || y < 0 || x >= w || y >= h || map[(y + P) * W + x + P] < 0.5) continue; inside++; let v = 0; for (let o = -1; o <= 1; o++) { const X = Math.round(x - o * dy), Y = Math.round(y + o * dx); if (X >= 0 && Y >= 0 && X < w && Y < h) v = Math.max(v, fold[Y * w + X]); } if (v > 0.35) seen++; }
  if (seen < cfg.fold * inside || inside < 10) return null;
  return { side: (x, y) => (x - P - mx) * dy * (dy < 0 ? -1 : 1) - (y - P - my) * dx * (dy < 0 ? -1 : 1) };
}

// four straight sides around a patch: the lines that run along its outline (each a vote of the outline's spots), and the four of them that enclose it best
function fitQuad(m, W, H) {
  const gx = new Float32Array(W * H), gy = new Float32Array(W * H), pts = [];
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x, u = i - W, d = i + W; gx[i] = (m[u + 1] + 2 * m[i + 1] + m[d + 1] - m[u - 1] - 2 * m[i - 1] - m[d - 1]) / 8; gy[i] = (m[d - 1] + 2 * m[d] + m[d + 1] - m[u - 1] - 2 * m[u] - m[u + 1]) / 8;
    // where it crosses one half, between this spot and the next
    for (const [j, ax, ay] of [[i + 1, 1, 0], [d, 0, 1]]) if (m[i] >= 0.5 !== m[j] >= 0.5) { const f = (0.5 - m[i]) / (m[j] - m[i]); pts.push({ x: x + f * ax, y: y + f * ay, i, j, f }); }
  }
  if (pts.length < 12) return null;
  for (const p of pts) { const a = gx[p.i] * (1 - p.f) + gx[p.j] * p.f, b = gy[p.i] * (1 - p.f) + gy[p.j] * p.f, n = Math.hypot(a, b) || 1; p.a = a / n; p.b = b / n; }
  const T = 120, R = Math.ceil(Math.hypot(W, H) / 2) * 2, N = 2 * R + 1, acc = new Float32Array(T * N), X = W / 2, Y = H / 2, cos = [], sin = []; for (let t = 0; t < T; t++) { cos.push(Math.cos((2 * Math.PI * t) / T)); sin.push(Math.sin((2 * Math.PI * t) / T)); }
  for (const p of pts) { const t0 = Math.round((Math.atan2(p.b, p.a) * T) / (2 * Math.PI)); for (let k = -6; k <= 6; k++) { const t = (t0 + k + T) % T, r = 2 * ((p.x - X) * cos[t] + (p.y - Y) * sin[t]) + R, r0 = Math.floor(r); acc[t * N + r0] += 1 - (r - r0); acc[t * N + r0 + 1] += r - r0; } }
  // the strongest lines of each quarter turn, inward direction first: the left side of a sheet, its top, its right side, its bottom
  const sides = [0, 1, 2, 3].map((q) => {
    const l = []; for (let t = Math.round(((q - 0.5) * T) / 4); t < Math.round(((q + 0.5) * T) / 4); t++) for (let r = 2; r < N - 2; r++) { const tt = (t + T) % T, v = acc[tt * N + r]; if (v > 3) l.push({ v, t, r }); }
    l.sort((a, b) => b.v - a.v); const kept = []; for (const c of l) { if (kept.length >= 5) break; if (!kept.some((o) => Math.abs(o.t - c.t) < 6 && Math.abs(o.r - c.r) < 7)) kept.push(c); }
    return kept.map((c) => settle({ c: cos[(c.t + T) % T], s: sin[(c.t + T) % T], r: (c.r - R) / 2 + X * cos[(c.t + T) % T] + Y * sin[(c.t + T) % T] }, pts));
  });
  const ink = []; for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) if (m[y * W + x] >= 0.5) ink.push(x, y);
  const meet = (a, b) => { const d = a.c * b.s - a.s * b.c; return Math.abs(d) < 0.25 ? null : { x: (a.r * b.s - b.r * a.s) / d, y: (b.r * a.c - a.r * b.c) / d }; }, whole = ink.length / 2; let best = null;
  for (const l of sides[0]) for (const t of sides[1]) { const tl = meet(t, l); if (!tl) continue; for (const r of sides[2]) { const tr = meet(t, r); if (!tr || (tr.x - tl.x) * l.c + (tr.y - tl.y) * l.s < 4) continue; for (const b of sides[3]) {
    const br = meet(b, r), bl = meet(b, l); if (!br || !bl) continue; const q = [tl, tr, br, bl]; if (cross(tl, tr, br) <= 0 || cross(tr, br, bl) <= 0 || cross(br, bl, tl) <= 0 || cross(bl, tl, tr) <= 0) continue;
    const a = area(q) / 4; if (a > 1.6 * whole || a < 0.6 * whole) continue;
    let both = 0; for (let i = 0; i < ink.length; i += 2) { const x = ink[i], y = ink[i + 1]; if (l.c * x + l.s * y >= l.r && t.c * x + t.s * y >= t.r && r.c * x + r.s * y >= r.r && b.c * x + b.s * y >= b.r) both++; }
    const score = both / (a + whole - both); if (!best || score > best.score) best = { score: Math.min(1, score), corners: q };
  } } }
  return best;
}
// a line moved to where the spots along it really are (least squares, twice)
function settle(l, pts) {
  for (let k = 0; k < 2; k++) {
    let n = 0, sx = 0, sy = 0, xx = 0, xy = 0, yy = 0; for (const p of pts) { const d = l.c * p.x + l.s * p.y - l.r; if (Math.abs(d) > (k ? 0.8 : 1.5) || p.a * l.c + p.b * l.s < 0.8) continue; n++; sx += p.x; sy += p.y; xx += p.x * p.x; xy += p.x * p.y; yy += p.y * p.y; }
    if (n < 5) return l; const mx = sx / n, my = sy / n, t = 0.5 * Math.atan2(2 * (xy / n - mx * my), xx / n - mx * mx - (yy / n - my * my)); let c = -Math.sin(t), s = Math.cos(t); if (c * l.c + s * l.s < 0) { c = -c; s = -s; } if (c * l.c + s * l.s < 0.96) return l; l = { c, s, r: c * mx + s * my };
  }
  return l;
}
