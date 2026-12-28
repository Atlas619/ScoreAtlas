// From a photo to a page (docs/scanner.md): the corners moved onto the paper's real edges, the page cut out and straightened in its true
// proportions, its light made even and its paper white. Pictures are RGBA; corners as in pagefinder.js.

const lum = (d, i) => 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];

// The page finder looks at a small copy: here every side is moved to where the step from paper to desk really is, looked for up to
// `reach` of the longer side to both ways (`book`: farther along the top and bottom, which bend up to the fold). A side without a clear step
// (white paper on a white desk) or in `keep` (the fold) stays where it was.
// Returns { corners, bow }: bow[s](t), how far side s bends outward at t (0-1, clockwise), in parts of the picture's longer side; null: straight.
export function realEdges(rgba, w, h, corners, { reach = 0.014, keep = [], book = false } = {}) {
  let r = lookAlong(rgba, w, h, corners, [null, null, null, null], book ? [0.045, reach, 0.045, reach] : [reach, reach, reach, reach], keep);
  if (r.bow.some(Boolean)) r = lookAlong(rgba, w, h, r.corners, r.bow, [0.006, 0.006, 0.006, 0.006], keep); // (once more along the curve that was found)
  return r;
}
// Corners that are known (set by hand, or found before): only the step close by counts. But a sheet that isn't flat bends farther than that between them
export function edgesAt(rgba, w, h, corners, { reach = 0.004, ...how } = {}) {
  const near = realEdges(rgba, w, h, corners, { reach, ...how }); if (near.bow.some(Boolean)) return near;
  const far = realEdges(rgba, w, h, corners, how), big = Math.max(w, h); return far.bow.some(Boolean) && far.corners.every((p, i) => Math.hypot((p.x - corners[i].x) * w, (p.y - corners[i].y) * h) < 0.006 * big) ? far : near;
}
// The edges looked for close to where they should be: at(u, v) as in cutOut; room: how far into the page each can be at most (where its music starts)
export function edgesNear(rgba, w, h, at, keep = [], reach = [0.008, 0.008, 0.008, 0.008], room = [1, 1, 1, 1]) {
  const big = Math.max(w, h), C = [at(0, 0), at(1, 0), at(1, 1), at(0, 1)].map(([x, y]) => ({ x: x + 0.5, y: y + 0.5 })), way = [(t) => at(t, 0), (t) => at(1, t), (t) => at(1 - t, 1), (t) => at(0, 1 - t)];
  const out = room.map((r) => Math.max(0, -r)); // (an edge that seems to be within the music: at least that far out)
  const known = way.map((f, s) => { const a = C[s], b = C[(s + 1) % 4], L = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / L, uy = (b.y - a.y) / L, P = Array.from({ length: 41 }, (_, i) => { const [x, y] = f(i / 40), p = x + 0.5 - a.x, q = y + 0.5 - a.y; return { t: (p * ux + q * uy) / L, d: (p * uy - q * ux) / big }; }); return (t) => { let i = 1; while (i < 40 && P[i].t < t) i++; const p = P[i - 1], q = P[i]; return out[s] + p.d + ((q.d - p.d) * (t - p.t)) / (q.t - p.t || 1); }; });
  return lookAlong(rgba, w, h, C.map((p) => ({ x: p.x / w, y: p.y / h })), known, reach, keep, room.map((r) => Math.max(0, r)));
}
function lookAlong(rgba, w, h, corners, known, reach, keep, room = null) {
  const big = Math.max(w, h), P = corners.map((p) => ({ x: p.x * w, y: p.y * h })), K = 60, mid = { x: P.reduce((s, p) => s + p.x, 0) / 4, y: P.reduce((s, p) => s + p.y, 0) / 4 };
  const at = (x, y, c) => { x = Math.max(0, Math.min(w - 1.001, x)); y = Math.max(0, Math.min(h - 1.001, y)); const a = x | 0, b = y | 0, u = x - a, v = y - b, i = (b * w + a) * 4 + c, d = w * 4; return (1 - v) * ((1 - u) * rgba[i] + u * rgba[i + 4]) + v * ((1 - u) * rgba[i + d] + u * rgba[i + d + 4]); };
  const sides = [0, 1, 2, 3].map((s) => {
    const a = P[s], b = P[(s + 1) % 4], L = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / L, uy = (b.y - a.y) / L; let nx = -uy, ny = ux; if (nx * (mid.x - a.x) + ny * (mid.y - a.y) < 0) { nx = -nx; ny = -ny; }
    const D = reach[s] * big, step = Math.max(0.5, D / 40), n = Math.round(D / step), ref = (t) => (known[s] ? -known[s](t) * big : 0), side = { a, L, ux, uy, nx, ny, step, D, ref, pts: [] }; if (keep.includes(s)) return side; // (offsets count inward)
    const tries = []; for (let k = 1; k < K; k++) {
      const o = ref(k / K), cx = a.x + (ux * L * k) / K + o * nx, cy = a.y + (uy * L * k) / K + o * ny; if (cx < 0 || cy < 0 || cx >= w || cy >= h) continue;
      // brightness and color along a short line across the side, from outside to inside; three places beside each other averaged
      const row = [0, 1, 2].map((c) => { const r = []; for (let d = -n - 3; d <= n + 3; d++) { let v = 0; for (const o of [-2, 0, 2]) v += at(cx + d * step * nx + o * step * ux, cy + d * step * ny + o * step * uy, c); r.push(v / 3); } return r; });
      const g = new Float32Array(2 * n + 1); for (let d = 0; d <= 2 * n; d++) { for (const r of row) g[d] = Math.max(g[d], Math.abs(r[d + 4] + r[d + 5] + r[d + 6] - r[d] - r[d + 1] - r[d + 2]) / 3); g[d] = Math.min(60, g[d]) * (1 - 0.4 * Math.abs(d - n) / n); }
      // far from where it should be, only paper on one side and none on the other is an edge: a staff line has paper on both
      if (room) g.fill(0, Math.max(0, Math.ceil(n + (room[s] * big) / step)));
      if (room && reach[s] > 0.01) { const m = Math.max(3, Math.round(n / 6)); for (let d = 0; d <= 2 * n; d++) { let far = 0; for (const r of row) { let a = 0, b = 0, p = 0, q = 0; for (let i = 1; i <= m; i++) { if (d + 3 - i - 1 >= 0) { a += r[d + 3 - i - 1]; p++; } if (d + 3 + i + 1 < r.length) { b += r[d + 3 + i + 1]; q++; } } far = Math.max(far, Math.abs(a / (p || 1) - b / (q || 1))); } g[d] = Math.min(g[d], 1.5 * far); } }
      tries.push({ t: k / K, g });
    }
    // the way along the side with the strongest steps that doesn't jump: a straight edge and a bent one alike
    if (tries.length < K / 2) return side;
    const N = 2 * n + 1, from = []; let sum = tries[0].g; for (let k = 1; k < tries.length; k++) { const now = new Float32Array(N), f = new Int16Array(N); for (let d = 0; d < N; d++) { let v = -1; for (let o = -4; o <= 4; o++) if (d + o >= 0 && d + o < N) { const q = sum[d + o] - 1.2 * Math.abs(o); if (q > v) { v = q; f[d] = d + o; } } now[d] = v + tries[k].g[d]; } sum = now; from.push(f); }
    let d = sum.indexOf(Math.max(...sum)); for (let k = tries.length - 1; k >= 0; k--) { if (tries[k].g[d] > 6) side.pts.push({ t: tries[k].t, d: (d - n) * step, g: tries[k].g[d] }); if (k) d = from[k - 1][d]; }
    side.pts.reverse(); if (side.pts.length < K / 2) side.pts = []; return side;
  });
  // a line through the spots of a side (or only those near one end of it), told as its offset from the old side at both ends
  const line = (pts, step) => { let use = pts, a = 0, b = 0; for (let k = 0; k < 6; k++) { let sw = 0, st = 0, sd = 0, tt = 0, td = 0; for (const p of use) { sw += p.g; st += p.g * p.t; sd += p.g * p.d; tt += p.g * p.t * p.t; td += p.g * p.t * p.d; } const q = sw * tt - st * st; if (Math.abs(q) < 1e-9) return null; b = (sw * td - st * sd) / q; a = (sd - b * st) / sw; const off = pts.map((p) => Math.abs(p.d - a - b * p.t)), m = Math.max(1.2 * step, 2.5 * off.slice().sort((x, y) => x - y)[off.length >> 1]); use = pts.filter((_, i) => off[i] <= m); if (use.length < 5) return null; } return { a, b }; };
  sides.forEach((s, i) => { if (!s.pts.length) { s.bent = !!known[i]; return; } const l = line(s.pts, s.step); if (!l) { s.pts = []; return; } s.whole = l; const worst = s.pts.map((p) => Math.abs(p.d - l.a - l.b * p.t)).sort((x, y) => x - y); s.bent = !!known[i] || reach[i] > 0.04 || worst[Math.floor(0.8 * worst.length)] > Math.max(2.5 * s.step, 0.0012 * big); });
  const ends = (s, first) => { // the side as a straight line near one of its ends
    const q = sides[s], m = first ? 0.03 : 0.97; let l = { a: 0, b: 0 }; if (q.pts.length) l = (q.bent && line(q.pts.filter((p) => (first ? p.t < 0.15 : p.t > 0.85)), q.step)) || q.whole;
    const p = (t) => { const o = l.a + l.b * t + q.ref(t); return { x: q.a.x + q.ux * q.L * t + q.nx * o, y: q.a.y + q.uy * q.L * t + q.ny * o }; }, u = known[s] ? p(m - 0.03) : p(0), v = known[s] ? p(m + 0.03) : p(1), k = Math.hypot(v.x - u.x, v.y - u.y); return { x: u.x, y: u.y, ux: (v.x - u.x) / k, uy: (v.y - u.y) / k };
  };
  const C = P.map((p, s) => { // each corner: where its two sides meet
    const a = ends((s + 3) % 4, false), b = ends(s, true), d = a.ux * b.uy - a.uy * b.ux; if (Math.abs(d) < 0.2) return p; const t = ((b.x - a.x) * b.uy - (b.y - a.y) * b.ux) / d, x = a.x + t * a.ux, y = a.y + t * a.uy; return Math.hypot(x - p.x, y - p.y) > 2.5 * Math.max(sides[s].D, sides[(s + 3) % 4].D) ? p : { x, y };
  });
  const bow = sides.map((q, s) => {
    if (!q.bent) return null; const a = C[s], b = C[(s + 1) % 4], L = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / L, uy = (b.y - a.y) / L;
    let spots = (q.pts.length ? q.pts : Array.from({ length: 19 }, (_, i) => ({ t: (i + 1) / 20, d: 0, g: 20 }))).map((p) => { const o = p.d + q.ref(p.t), x = q.a.x + q.ux * q.L * p.t + q.nx * o - a.x, y = q.a.y + q.uy * q.L * p.t + q.ny * o - a.y; return { t: (x * ux + y * uy) / L, d: (x * uy - y * ux) / big, g: p.g }; }); // (outward is positive: the corners go around clockwise)
    // 0 at both corners, smooth between: t (1 - t) times a polynomial, least squares, twice (the second time without what is far off)
    const E = 6, f = (t) => { const v = t * (1 - t), x = 2 * t - 1, o = [v, v * x]; for (let e = 2; e < E; e++) o.push(2 * x * o[e - 1] - o[e - 2]); return o; }; let c = null;
    for (let k = 0; k < 2; k++) { const M = Array.from({ length: E }, () => new Float64Array(E + 1)); for (const p of spots) { const v = f(p.t); for (let i = 0; i < E; i++) { for (let j = 0; j < E; j++) M[i][j] += p.g * v[i] * v[j]; M[i][E] += p.g * v[i] * p.d; } } for (let i = 0; i < E; i++) M[i][i] += 0.02 * (1 + i); c = solve(M); spots = spots.filter((p) => Math.abs(p.d - f(p.t).reduce((s, v, i) => s + v * c[i], 0)) < Math.max(3 * q.step, 0.002 * big) / big); if (spots.length < 15) { q.pts = []; return known[s] || null; } }
    return (t) => f(t).reduce((s, v, i) => s + v * c[i], 0);
  });
  return { corners: C.map((p) => ({ x: p.x / w, y: p.y / h })), bow, found: sides.map((s, i) => keep.includes(i) || (s.pts.length > 0 && (!s.bent || !!bow[i]))) };
}
function solve(M) { const n = M.length; for (let i = 0; i < n; i++) { let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r; [M[i], M[p]] = [M[p], M[i]]; for (let r = 0; r < n; r++) if (r !== i && M[i][i]) { const f = M[r][i] / M[i][i]; for (let k = i; k <= n; k++) M[r][k] -= f * M[i][k]; } } return M.map((r, i) => (r[i] ? r[n] / r[i] : 0)); }

// the map that takes the unit square to four corners: [a, b, c, d, e, f, g, h] with x = (a u + b v + c) / (g u + h v + 1)
export function toCorners([p, q, r, s]) {
  const dx1 = q.x - r.x, dx2 = s.x - r.x, sx = p.x - q.x + r.x - s.x, dy1 = q.y - r.y, dy2 = s.y - r.y, sy = p.y - q.y + r.y - s.y, d = dx1 * dy2 - dx2 * dy1, g = (sx * dy2 - dx2 * sy) / d, h = (dx1 * sy - sx * dy1) / d;
  return [q.x - p.x + g * q.x, s.x - p.x + h * s.x, p.x, q.y - p.y + g * q.y, s.y - p.y + h * s.y, p.y, g, h];
}

// Width / height of the sheet itself, seen at a slant: a tablet's or phone's camera sees about 0.8 of its picture's longer side far
// (28 mm on a film camera), which is enough to work back to the paper's shape.
export function proportion(corners, w, h, far = 0.8) {
  const F = far * Math.max(w, h), [a, b, , d, e, , g, i] = toCorners(corners.map((p) => ({ x: (p.x - 0.5) * w, y: (p.y - 0.5) * h })));
  return Math.hypot(a / F, d / F, g) / Math.hypot(b / F, e / F, i);
}

// the page cut out of the picture and straightened, W x H: every pixel the average of about as many as it covers.
// `at(u, v)`: where a spot of the page is in the picture, in pixels, if it doesn't lie flat between the corners (scansheet.js)
export function cutOut(rgba, w, h, corners, W, H, at = null) {
  const NX = 64, NY = 80, spots = at && Float32Array.from({ length: (NX + 1) * (NY + 1) * 2 }, (_, i) => at(((i >> 1) % (NX + 1)) / NX, (((i >> 1) / (NX + 1)) | 0) / NY)[i & 1]);
  const [a, b, c, d, e, f, g, i] = toCorners(corners.map((p) => ({ x: p.x * w - 0.5, y: p.y * h - 0.5 }))), out = new Uint8ClampedArray(W * H * 4), row = w * 4;
  const len = (p, q) => Math.hypot((p.x - q.x) * w, (p.y - q.y) * h), over = Math.max(1, Math.min(3, Math.round(Math.max(len(corners[0], corners[1]) / W, len(corners[1], corners[2]) / H)))), n = over * over;
  for (let y = 0, o = 0; y < H; y++) for (let x = 0; x < W; x++, o += 4) {
    let R = 0, G = 0, B = 0;
    for (let k = 0; k < n; k++) {
      const u = (x + ((k % over) + 0.5) / over) / W, v = (y + (((k / over) | 0) + 0.5) / over) / H; let X, Y;
      if (!spots) { const z = 1 / (g * u + i * v + 1); X = (a * u + b * v + c) * z; Y = (d * u + e * v + f) * z; }
      else { const x = Math.min(NX - 1e-4, u * NX), y = Math.min(NY - 1e-4, v * NY), i = x | 0, j = y | 0, a = x - i, b = y - j, k = (j * (NX + 1) + i) * 2, q = k + (NX + 1) * 2; X = (1 - b) * ((1 - a) * spots[k] + a * spots[k + 2]) + b * ((1 - a) * spots[q] + a * spots[q + 2]); Y = (1 - b) * ((1 - a) * spots[k + 1] + a * spots[k + 3]) + b * ((1 - a) * spots[q + 1] + a * spots[q + 3]); }
      X = X < 0 ? 0 : X > w - 1.001 ? w - 1.001 : X; Y = Y < 0 ? 0 : Y > h - 1.001 ? h - 1.001 : Y; const xi = X | 0, yi = Y | 0, s = X - xi, t = Y - yi, j = yi * row + xi * 4, p = (1 - s) * (1 - t), q = s * (1 - t), r = (1 - s) * t, m = s * t;
      R += p * rgba[j] + q * rgba[j + 4] + r * rgba[j + row] + m * rgba[j + row + 4]; G += p * rgba[j + 1] + q * rgba[j + 5] + r * rgba[j + row + 1] + m * rgba[j + row + 5]; B += p * rgba[j + 2] + q * rgba[j + 6] + r * rgba[j + row + 2] + m * rgba[j + row + 6];
    }
    out[o] = R / n; out[o + 1] = G / n; out[o + 2] = B / n; out[o + 3] = 255;
  }
  return out;
}

// a photo n times smaller, every pixel the average of n x n
export function smaller(rgba, w, h, n) {
  const W = (w / n) | 0, H = (h / n) | 0, out = new Uint8ClampedArray(W * H * 4);
  for (let y = 0, o = 0; y < H; y++) for (let x = 0; x < W; x++, o += 4) { let r = 0, g = 0, b = 0; for (let j = 0; j < n; j++) for (let i = 0, k = ((y * n + j) * w + x * n) * 4; i < n; i++, k += 4) { r += rgba[k]; g += rgba[k + 1]; b += rgba[k + 2]; } out[o] = r / (n * n); out[o + 1] = g / (n * n); out[o + 2] = b / (n * n); out[o + 3] = 255; }
  return { rgba: out, w: W, h: H };
}

export function grayOf(rgba) { const out = new Uint8Array(rgba.length / 4); for (let i = 0; i < out.length; i++) out[i] = lum(rgba, i * 4); return out; }

// Even light, white paper, dark ink; colored pencil keeps its color. The paper's own color is measured everywhere (a shadow, a lamp and yellow
// light all go): on a copy a quarter the size every spot takes the brightest of its surroundings, then the darkest of those, which washes
// the ink out and leaves the edge of a shadow where it is. The picture is divided by that, and what is nearly paper made white.
export function cleanLook(rgba, w, h, { white = 0.9, black = 0.12, wide = 1 / 90, fine = 620 } = {}) {
  const B = Math.max(2, Math.round(w / fine)), bw = Math.ceil(w / B), bh = Math.ceil(h / B), n = bw * bh, R = Math.max(3, Math.round(bw * wide)), maps = [], raw = []; let green;
  for (let c = 0; c < 3; c++) {
    let p = new Float32Array(n); for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) { let s = 0, k = 0; for (let y = j * B; y < Math.min(h, (j + 1) * B); y++) for (let x = i * B; x < Math.min(w, (i + 1) * B); x++) { s += rgba[(y * w + x) * 4 + c]; k++; } p[j * bw + i] = s / k; }
    if (c === 1) green = p; p = most(p, bw, bh, R, 1); p = most(p, bw, bh, R, -1); raw.push(p); p = soften(soften(p, bw, bh, R >> 1), bw, bh, R >> 1);
    const top = Float32Array.from(p).sort()[Math.floor(0.9 * n)]; for (let i = 0; i < n; i++) p[i] = Math.max(p[i], 0.22 * top, 4); maps.push(p); // (a black picture on the page stays black)
  }
  const out = new Uint8ClampedArray(rgba.length), span = 255 / (white - black);
  for (let y = 0, o = 0; y < h; y++) { const fy = Math.max(0, Math.min(bh - 1.001, (y + 0.5) / B - 0.5)), j = fy | 0, v = fy - j; for (let x = 0; x < w; x++, o += 4) { const fx = Math.max(0, Math.min(bw - 1.001, (x + 0.5) / B - 0.5)), i = fx | 0, u = fx - i, k = j * bw + i, p = (1 - u) * (1 - v), q = u * (1 - v), r = (1 - u) * v, s = u * v; for (let c = 0; c < 3; c++) { const m = maps[c]; out[o + c] = (rgba[o + c] / (p * m[k] + q * m[k + 1] + r * m[k + bw] + s * m[k + bw + 1]) - black) * span; } out[o + 3] = 255; } }
  const hand = fingers(raw, green, bw, bh, R); if (hand) for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o += 4) { const m = hand[((y / B) | 0) * bw + ((x / B) | 0)]; if (m === 2 || (m === 1 && Math.min(out[o], out[o + 1], out[o + 2]) > 100)) out[o] = out[o + 1] = out[o + 2] = 255; }
  return edgesOff(out, w, h);
}
// The fingers that hold the page down: skin-colored against the paper, coming in over an edge, no larger than a finger, no ink on it
// (an old page's brown stain has some). 2: a finger, 1: right
// beside it (its outline and its shadow go, ink stays), 0: the page; or null
function fingers([red, green, blue], seen, w, h, R) {
  const n = w * h, mid = (f) => Float32Array.from({ length: n >> 2 }, (_, i) => f(i * 4)).sort()[n >> 3], rb = (i) => Math.log(red[i] + 4) - Math.log(blue[i] + 4), rg = (i) => Math.log(red[i] + 4) - Math.log(green[i] + 4), b0 = mid(rb), g0 = mid(rg), skin = (i) => rb(i) - b0 > 0.16 && rb(i) - b0 < 1.6 && rg(i) - g0 > 0.07;
  const fine = most(most(seen, w, h, 2, 1), w, h, 2, -1), ink = (i) => seen[i] < 0.75 * fine[i], id = new Uint8Array(n), stack = []; let any = false; const start = (i) => { if (id[i] || !skin(i)) return; const all = [i]; id[i] = 3; stack.push(i); let x0 = w, x1 = 0, y0 = h, y1 = 0; while (stack.length) { const j = stack.pop(), x = j % w, y = (j / w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); for (const k of [x > 0 ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w]) if (k >= 0 && k < n && !id[k] && skin(k)) { id[k] = 3; all.push(k); stack.push(k); } } if (Math.min(x1 - x0, y1 - y0) > 0.02 * w && Math.min(x1 - x0, y1 - y0) < 0.2 * w && Math.max(x1 - x0, y1 - y0) < 0.4 * w && all.filter(ink).length < 0.01 * all.length) { any = true; for (const j of all) id[j] = 2; } };
  for (let x = 0; x < w; x++) { start(w * 2 + x); start((h - 3) * w + x); } for (let y = 0; y < h; y++) { start(y * w + 2); start(y * w + w - 3); } if (!any) return null;
  const on = Float32Array.from(id, (v) => (v === 2 ? 1 : 0)), in_ = most(on, w, h, Math.ceil(R / 3), 1), by = most(on, w, h, 2 * R, 1); return Uint8Array.from(on, (_, i) => (in_[i] ? 2 : by[i] ? 1 : 0));
}
// a strip of desk (or of the next page) left along an edge: something dark that starts at the edge and runs along it
function edgesOff(out, w, h) {
  const deep = Math.round(0.016 * w), run = Math.round(0.03 * w);
  for (const [n, m, along, into, at] of [[w, h, 4, w * 4, 0], [w, h, 4, -w * 4, (h - 1) * w * 4], [h, w, w * 4, 4, 0], [h, w, w * 4, -4, (w - 1) * 4]]) {
    const d = new Int16Array(n); for (let i = 0; i < n; i++) { let last = -1; for (let k = 0, miss = 0; k < deep && miss < 3; k++) { const o = at + i * along + k * into; if (Math.min(out[o], out[o + 1], out[o + 2]) < 215) { last = k; miss = 0; } else miss++; } d[i] = last + 1; }
    for (let i = 0; i < n; ) { if (!d[i]) { i++; continue; } let j = i, gap = 0; while (j < n && gap < 4) { if (d[j]) gap = 0; else gap++; j++; } if (j - i > run) for (let k = i; k < j; k++) for (let q = 0; q < Math.min(m, d[k] + 2); q++) { const o = at + k * along + q * into; out[o] = out[o + 1] = out[o + 2] = 255; } i = j; }
  }
  return out;
}
// A slightly blurred page made sharp again: sx, sy how wide the blur is along the rows and down the columns (a Gauss curve's width in pixels; a
// hand that moved blurs one way more). The sharp page is the one that, blurred like that, gives the photo; ink is never lighter than
// paper or darker than black, which keeps the noise down. Only where there is ink. Changes the picture itself
export function sharpen(rgba, w, h, sx, sy, rounds = 8) {
  const T = 224, gx = gauss(sx), gy = gauss(sy), rx = gx.length - 1, ry = gy.length - 1, mx = 2 * rx + 1, my = 2 * ry + 1, W = T + 2 * mx, H = T + 2 * my, seen = new Float32Array(W * H), x = new Float32Array(W * H), a = new Float32Array(W * H), old = rgba.slice();
  for (let ty = 0; ty < h; ty += T) for (let tx = 0; tx < w; tx += T) {
    let ink = false; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const o = (Math.max(0, Math.min(h - 1, ty + j - my)) * w + Math.max(0, Math.min(w - 1, tx + i - mx))) * 4, v = 1 - lum(old, o) / 255; seen[j * W + i] = v; if (v > 0.25) ink = true; } if (!ink) continue;
    x.set(seen); for (let k = 0; k < rounds; k++) {
      for (let j = 0; j < H; j++) for (let o = j * W + rx, e = (j + 1) * W - rx; o < e; o++) { let s = gx[0] * x[o]; for (let q = 1; q <= rx; q++) s += gx[q] * (x[o - q] + x[o + q]); a[o] = s; }
      for (let j = ry; j < H - ry; j++) for (let o = j * W + rx, e = (j + 1) * W - rx; o < e; o++) { let s = gy[0] * a[o]; for (let q = 1, d = W; q <= ry; q++, d += W) s += gy[q] * (a[o - d] + a[o + d]); const v = x[o] + seen[o] - s; x[o] = v < 0 ? 0 : v > 1 ? 1 : v; }
    }
    for (let j = 0; j < T && ty + j < h; j++) for (let i = 0; i < T && tx + i < w; i++) { const o = ((ty + j) * w + tx + i) * 4, k = (j + my) * W + i + mx, was = seen[k], v = x[k]; for (let c = 0; c < 3; c++) { const d = 255 - old[o + c]; rgba[o + c] = 255 - (was > 0.02 ? Math.min(255, (d * v) / was) : v * 255); } }
  }
  return rgba;
}
// (its middle and one side)
function gauss(s) { const g = Float32Array.from({ length: Math.max(1, Math.ceil(2.5 * s)) + 1 }, (_, i) => Math.exp((-i * i) / (2 * s * s))), n = g.reduce((p, q) => p + 2 * q, -g[0]); return g.map((v) => v / n); }

// the largest (sign 1) or smallest (-1) value up to R away, along the rows and then the columns, in the same time for any R (van Herk)
function most(p, w, h, R, sign) {
  const S = 2 * R + 1; let src = p; for (const [n, m, step, next] of [[w, h, 1, w], [h, w, w, 1]]) {
    const out = new Float32Array(p.length), N = n + 2 * R, a = new Float32Array(N), l = new Float32Array(N), r = new Float32Array(N);
    for (let k = 0; k < m; k++) { const o = k * next; for (let i = 0; i < N; i++) a[i] = i < R || i >= R + n ? -1e9 : sign * src[o + (i - R) * step]; for (let i = 0; i < N; i++) l[i] = i % S ? Math.max(l[i - 1], a[i]) : a[i]; for (let i = N - 1; i >= 0; i--) r[i] = i === N - 1 || (i + 1) % S === 0 ? a[i] : Math.max(r[i + 1], a[i]); for (let i = 0; i < n; i++) out[o + i * step] = sign * Math.max(r[i], l[i + 2 * R]); }
    src = out;
  }
  return src;
}
function soften(p, w, h, R) { let src = p; for (const [n, m, step, next] of [[w, h, 1, w], [h, w, w, 1]]) { const out = new Float32Array(p.length); for (let k = 0; k < m; k++) { const o = k * next, at = (i) => src[o + Math.max(0, Math.min(n - 1, i)) * step]; let s = 0; for (let i = -R; i <= R; i++) s += at(i); for (let i = 0; i < n; i++) { out[o + i * step] = s / (2 * R + 1); s += at(i + R + 1) - at(i - R); } } src = out; } return src; }

// how slanted the sheet is seen, in degrees (0: from straight above)
export function slant(corners, w, h, far = 0.8) {
  const F = far * Math.max(w, h), [a, b, , d, e, , g, i] = toCorners(corners.map((p) => ({ x: (p.x - 0.5) * w, y: (p.y - 0.5) * h }))), x = d * i * F - F * g * e, y = F * g * b - a * i * F, z = a * e - d * b; // (across x down, both in the camera's space)
  return (Math.acos(Math.min(1, Math.abs(z) / Math.hypot(x, y, z))) * 180) / Math.PI;
}

// A quick look at the page in a camera picture: how bright its paper is, brightest / darkest paper, the share wiped out by a lamp, how much ink,
// and its face, to tell whether it is the page taken last (alike, below)
export const FACE = [96, 128];
export function glance(rgba, w, h, corners) {
  const [a, b, c, d, e, f, g, i] = toCorners(corners.map((p) => ({ x: p.x * w, y: p.y * h }))), [FX, FY] = FACE, S = 3, big = new Float32Array(FX * FY); let hot = 0;
  for (let y = 0; y < FY; y++) for (let x = 0; x < FX; x++) { let s = 0; for (let k = 0; k < S * S; k++) { // (between the pixels: staff lines are as thin as one here)
    const u = 0.03 + (0.94 * (x + ((k % S) + 0.5) / S)) / FX, v = 0.03 + (0.94 * (y + (((k / S) | 0) + 0.5) / S)) / FY, z = g * u + i * v + 1, X = Math.max(0, Math.min(w - 1.001, (a * u + b * v + c) / z - 0.5)), Y = Math.max(0, Math.min(h - 1.001, (d * u + e * v + f) / z - 0.5)), m = X | 0, n = Y | 0, p = X - m, q = Y - n, o = (n * w + m) * 4;
    s += (1 - q) * ((1 - p) * lum(rgba, o) + p * lum(rgba, o + 4)) + q * ((1 - p) * lum(rgba, o + w * 4) + p * lum(rgba, o + w * 4 + 4)); if (rgba[o] > 251 && rgba[o + 1] > 251 && rgba[o + 2] > 251) hot++; } big[y * FX + x] = s / (S * S); }
  const paper = most(most(big, FX, FY, 3, 1), FX, FY, 3, -1), s = Float32Array.from(paper).sort(), mid = s[s.length >> 1], near = soften(big, FX, FY, 5), top = most(big, FX, FY, 5, 1), face = new Float32Array(FX * FY); let ink = 0;
  for (let k = 0; k < face.length; k++) { face[k] = (big[k] - near[k]) / Math.max(8, top[k]); ink += Math.max(0, 1 - big[k] / paper[k] - 0.04) / face.length; }
  return { paper: mid, uneven: s[Math.floor(0.95 * s.length)] / Math.max(1, s[Math.floor(0.05 * s.length)]), glare: mid < 236 ? hot / (face.length * S * S) : 0, ink, face }; // (a page that is white all over is only brightly lit)
}
// two such faces (of one page, or of both in a book one after the other), 1: the same page. In eight parts, each allowed to have moved a little
export function alike(a, b) { // (a book's two pages against one page alone: each page of the first is looked for in the second)
  if (!a || !b) return 0; if (a.length === b.length) return same(a, b); return Math.min(...faces(a).map((p) => Math.max(...faces(b).map((q) => same(p, q)))));
}
export const faces = (f) => { const n = FACE[0] * FACE[1], out = []; for (let i = 0; i < f.length; i += n) out.push(f.subarray(i, i + n)); return out; };
function same(a, b) {
  const [FX, FY] = FACE, PX = FX / 2, PY = FY / 4, Z = 2; let sum = 0, all = 0;
  for (let at = 0; at < a.length; at += FX * FY) for (let j = 0; j < 4; j++) for (let k = 0; k < 2; k++) {
    let best = 0, ink = 0; for (let dy = -Z; dy <= Z; dy++) for (let dx = -Z; dx <= Z; dx++) { let ab = 0, aa = 0, bb = 0; for (let y = Z; y < PY - Z; y++) { const o = at + (j * PY + y) * FX + k * PX, q = o + dy * FX + dx; for (let x = Z; x < PX - Z; x++) { const u = a[o + x], v = b[q + x]; ab += u * v; aa += u * u; bb += v * v; } } best = Math.max(best, ab / Math.sqrt(aa * bb + 1e-12)); ink = aa; }
    sum += best * ink; all += ink;
  }
  return all ? sum / all : 0;
}
