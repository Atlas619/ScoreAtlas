// From a photo to a page (docs/scanner.md): the corners moved onto the paper's real edges, the page cut out and straightened in its true
// proportions, its light made even and its paper white. Pictures are RGBA; corners as in pagefinder.js.

const lum = (d, i) => 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];

// The page finder looks at a small copy: here every side is moved to where the step from paper to desk really is, looked for up to
// `reach` of the longer side to both ways. A side without a clear step (white paper on a white desk, a fold: `keep`) stays where it was.
// Returns { corners, bow }: bow[s](t), how far side s bends outward at t (0-1, clockwise), in parts of the picture's longer side; null: straight.
export function realEdges(rgba, w, h, corners, { reach = 0.014, keep = [] } = {}) {
  const big = Math.max(w, h), P = corners.map((p) => ({ x: p.x * w, y: p.y * h })), D = reach * big, step = Math.max(0.5, D / 40), n = Math.round(D / step), K = 60, mid = { x: P.reduce((s, p) => s + p.x, 0) / 4, y: P.reduce((s, p) => s + p.y, 0) / 4 };
  const at = (x, y, c) => { x = Math.max(0, Math.min(w - 1.001, x)); y = Math.max(0, Math.min(h - 1.001, y)); const a = x | 0, b = y | 0, u = x - a, v = y - b, i = (b * w + a) * 4 + c, d = w * 4; return (1 - v) * ((1 - u) * rgba[i] + u * rgba[i + 4]) + v * ((1 - u) * rgba[i + d] + u * rgba[i + d + 4]); };
  const sides = [0, 1, 2, 3].map((s) => {
    const a = P[s], b = P[(s + 1) % 4], L = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / L, uy = (b.y - a.y) / L; let nx = -uy, ny = ux; if (nx * (mid.x - a.x) + ny * (mid.y - a.y) < 0) { nx = -nx; ny = -ny; }
    const side = { a, L, ux, uy, nx, ny, pts: [] }; if (keep.includes(s)) return side;
    const tries = []; for (let k = 1; k < K; k++) {
      const cx = a.x + (ux * L * k) / K, cy = a.y + (uy * L * k) / K; if (cx < 0 || cy < 0 || cx >= w || cy >= h) continue;
      // brightness and color along a short line across the side, from outside to inside; three places beside each other averaged
      const row = [0, 1, 2].map((c) => { const r = []; for (let d = -n - 3; d <= n + 3; d++) { let v = 0; for (const o of [-2, 0, 2]) v += at(cx + d * step * nx + o * step * ux, cy + d * step * ny + o * step * uy, c); r.push(v / 3); } return r; });
      const g = new Float32Array(2 * n + 1); for (let d = 0; d <= 2 * n; d++) { for (const r of row) g[d] = Math.max(g[d], Math.abs(r[d + 4] + r[d + 5] + r[d + 6] - r[d] - r[d + 1] - r[d + 2]) / 3); g[d] = Math.min(60, g[d]) * (1 - 0.4 * Math.abs(d - n) / n); }
      tries.push({ t: k / K, g });
    }
    // the way along the side with the strongest steps that doesn't jump: a straight edge and a bent one alike
    if (tries.length < K / 2) return side;
    const N = 2 * n + 1, from = []; let sum = tries[0].g; for (let k = 1; k < tries.length; k++) { const now = new Float32Array(N), f = new Int16Array(N); for (let d = 0; d < N; d++) { let v = -1; for (let o = -4; o <= 4; o++) if (d + o >= 0 && d + o < N) { const q = sum[d + o] - 1.2 * Math.abs(o); if (q > v) { v = q; f[d] = d + o; } } now[d] = v + tries[k].g[d]; } sum = now; from.push(f); }
    let d = sum.indexOf(Math.max(...sum)); for (let k = tries.length - 1; k >= 0; k--) { if (tries[k].g[d] > 6) side.pts.push({ t: tries[k].t, d: (d - n) * step, g: tries[k].g[d] }); if (k) d = from[k - 1][d]; }
    side.pts.reverse(); if (side.pts.length < K / 2) side.pts = []; return side;
  });
  // a line through the spots of a side (or only those near one end of it), told as its offset from the old side at both ends
  const line = (pts) => { let use = pts, a = 0, b = 0; for (let k = 0; k < 6; k++) { let sw = 0, st = 0, sd = 0, tt = 0, td = 0; for (const p of use) { sw += p.g; st += p.g * p.t; sd += p.g * p.d; tt += p.g * p.t * p.t; td += p.g * p.t * p.d; } const q = sw * tt - st * st; if (Math.abs(q) < 1e-9) return null; b = (sw * td - st * sd) / q; a = (sd - b * st) / sw; const off = pts.map((p) => Math.abs(p.d - a - b * p.t)), m = Math.max(1.2 * step, 2.5 * off.slice().sort((x, y) => x - y)[off.length >> 1]); use = pts.filter((_, i) => off[i] <= m); if (use.length < 5) return null; } return { a, b, on: use.length / pts.length }; };
  for (const s of sides) if (s.pts.length) { const l = line(s.pts); if (!l) { s.pts = []; continue; } s.whole = l; const worst = s.pts.map((p) => Math.abs(p.d - l.a - l.b * p.t)).sort((x, y) => x - y); s.bent = worst[Math.floor(0.8 * worst.length)] > Math.max(2.5 * step, 0.0012 * big); }
  const ends = (s, first) => { const q = sides[s]; let l = { a: 0, b: 0 }; if (q.pts.length) l = (q.bent && line(q.pts.filter((p) => (first ? p.t < 0.2 : p.t > 0.8)))) || q.whole; const p = (t) => ({ x: q.a.x + q.ux * q.L * t + q.nx * (l.a + l.b * t), y: q.a.y + q.uy * q.L * t + q.ny * (l.a + l.b * t) }), u = p(0), v = p(1), m = Math.hypot(v.x - u.x, v.y - u.y); return { x: u.x, y: u.y, ux: (v.x - u.x) / m, uy: (v.y - u.y) / m }; };
  const C = P.map((p, s) => { // each corner: where its two sides meet
    const a = ends((s + 3) % 4, false), b = ends(s, true), d = a.ux * b.uy - a.uy * b.ux; if (Math.abs(d) < 0.2) return p; const t = ((b.x - a.x) * b.uy - (b.y - a.y) * b.ux) / d, x = a.x + t * a.ux, y = a.y + t * a.uy; return Math.hypot(x - p.x, y - p.y) > 2.5 * D ? p : { x, y };
  });
  const bow = sides.map((q, s) => {
    if (!q.bent) return null; const a = C[s], b = C[(s + 1) % 4], L = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / L, uy = (b.y - a.y) / L;
    const spots = q.pts.map((p) => { const x = q.a.x + q.ux * q.L * p.t + q.nx * p.d - a.x, y = q.a.y + q.uy * q.L * p.t + q.ny * p.d - a.y; return { t: (x * ux + y * uy) / L, d: (x * uy - y * ux) / big, g: p.g }; }); // (outward is positive: the corners go around clockwise)
    // 0 at both corners, smooth between: t (1 - t) (c0 + c1 t + c2 t^2 + c3 t^3), least squares, twice (the second time without what is far off)
    let c = null, use = spots; for (let k = 0; k < 2; k++) { const M = Array.from({ length: 4 }, () => new Float64Array(5)); for (const p of use) { const f = [0, 1, 2, 3].map((e) => p.t * (1 - p.t) * p.t ** e); for (let i = 0; i < 4; i++) { for (let j = 0; j < 4; j++) M[i][j] += p.g * f[i] * f[j]; M[i][4] += p.g * f[i] * p.d; } } for (let i = 0; i < 4; i++) M[i][i] += 1e-3; c = solve(M); const v = (t) => t * (1 - t) * (c[0] + t * (c[1] + t * (c[2] + t * c[3]))); use = spots.filter((p) => Math.abs(p.d - v(p.t)) < (3 * step) / big); if (use.length < 20) return null; }
    return (t) => t * (1 - t) * (c[0] + t * (c[1] + t * (c[2] + t * c[3])));
  });
  return { corners: C.map((p) => ({ x: p.x / w, y: p.y / h })), bow };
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

// the page cut out of the picture and straightened, W x H: every pixel the average of about as many as it covers. `lift(u, v)`: how far
// below its place on a flat page a spot is found, in parts of the page's height (paper that bends: flat() below)
export function cutOut(rgba, w, h, corners, W, H, lift = null) {
  const GX = 32, GY = 24, net = lift && Float32Array.from({ length: (GX + 1) * (GY + 1) }, (_, i) => lift((i % (GX + 1)) / GX, ((i / (GX + 1)) | 0) / GY));
  const bent = (u, v) => { const x = Math.min(GX - 1e-6, u * GX), y = Math.min(GY - 1e-6, v * GY), i = x | 0, j = y | 0, a = x - i, b = y - j, k = j * (GX + 1) + i; return v + (1 - b) * ((1 - a) * net[k] + a * net[k + 1]) + b * ((1 - a) * net[k + GX + 1] + a * net[k + GX + 2]); };
  const [a, b, c, d, e, f, g, i] = toCorners(corners.map((p) => ({ x: p.x * w - 0.5, y: p.y * h - 0.5 }))), out = new Uint8ClampedArray(W * H * 4), row = w * 4;
  const len = (p, q) => Math.hypot((p.x - q.x) * w, (p.y - q.y) * h), over = Math.max(1, Math.min(3, Math.round(Math.max(len(corners[0], corners[1]) / W, len(corners[1], corners[2]) / H)))), n = over * over;
  for (let y = 0, o = 0; y < H; y++) for (let x = 0; x < W; x++, o += 4) {
    let R = 0, G = 0, B = 0;
    for (let k = 0; k < n; k++) {
      const u = (x + ((k % over) + 0.5) / over) / W, v0 = (y + (((k / over) | 0) + 0.5) / over) / H, v = net ? bent(u, v0) : v0, z = 1 / (g * u + i * v + 1); let X = (a * u + b * v + c) * z, Y = (d * u + e * v + f) * z;
      X = X < 0 ? 0 : X > w - 1.001 ? w - 1.001 : X; Y = Y < 0 ? 0 : Y > h - 1.001 ? h - 1.001 : Y; const xi = X | 0, yi = Y | 0, s = X - xi, t = Y - yi, j = yi * row + xi * 4, p = (1 - s) * (1 - t), q = s * (1 - t), r = (1 - s) * t, m = s * t;
      R += p * rgba[j] + q * rgba[j + 4] + r * rgba[j + row] + m * rgba[j + row + 4]; G += p * rgba[j + 1] + q * rgba[j + 5] + r * rgba[j + row + 1] + m * rgba[j + row + 5]; B += p * rgba[j + 2] + q * rgba[j + 6] + r * rgba[j + row + 2] + m * rgba[j + row + 6];
    }
    out[o] = R / n; out[o + 1] = G / n; out[o + 2] = B / n; out[o + 3] = 255;
  }
  return out;
}

// paper that bends (a book, a sheet that curls): its upper and lower edge bend with it, and what lies between them bends in between
export function flat(corners, bow, w, h) {
  const big = Math.max(w, h), tall = (s) => { const a = corners[s], b = corners[(s + 3) % 4]; return Math.hypot((a.x - b.x) * w, (a.y - b.y) * h); };
  if (!bow[0] && !bow[2]) return null; const L = tall(0), R = tall(2), high = (u) => (1 - u) * L + u * R; // (the page's height in the picture, at its left and right)
  return (u, v) => ((1 - v) * -(bow[0] ? bow[0](u) : 0) + v * (bow[2] ? bow[2](1 - u) : 0)) * (big / high(u));
}

export function grayOf(rgba) { const out = new Uint8Array(rgba.length / 4); for (let i = 0; i < out.length; i++) out[i] = lum(rgba, i * 4); return out; }

// Even light, white paper, dark ink; colored pencil keeps its color. The paper's own color is measured everywhere (a shadow, a lamp and yellow
// light all go): on a copy a quarter the size every spot takes the brightest of its surroundings, then the darkest of those, which washes
// the ink out and leaves the edge of a shadow where it is. The picture is divided by that, and what is nearly paper made white.
export function cleanLook(rgba, w, h, { white = 0.9, black = 0.12, wide = 1 / 90 } = {}) {
  const B = Math.max(2, Math.round(w / 620)), bw = Math.ceil(w / B), bh = Math.ceil(h / B), n = bw * bh, R = Math.max(3, Math.round(bw * wide)), maps = [];
  for (let c = 0; c < 3; c++) {
    let p = new Float32Array(n); for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) { let s = 0, k = 0; for (let y = j * B; y < Math.min(h, (j + 1) * B); y++) for (let x = i * B; x < Math.min(w, (i + 1) * B); x++) { s += rgba[(y * w + x) * 4 + c]; k++; } p[j * bw + i] = s / k; }
    p = most(p, bw, bh, R, 1); p = most(p, bw, bh, R, -1); p = soften(soften(p, bw, bh, R >> 1), bw, bh, R >> 1);
    const top = Float32Array.from(p).sort()[Math.floor(0.9 * n)]; for (let i = 0; i < n; i++) p[i] = Math.max(p[i], 0.22 * top, 4); maps.push(p); // (a black picture on the page stays black)
  }
  const out = new Uint8ClampedArray(rgba.length), span = 255 / (white - black);
  for (let y = 0, o = 0; y < h; y++) { const fy = Math.max(0, Math.min(bh - 1.001, (y + 0.5) / B - 0.5)), j = fy | 0, v = fy - j; for (let x = 0; x < w; x++, o += 4) { const fx = Math.max(0, Math.min(bw - 1.001, (x + 0.5) / B - 0.5)), i = fx | 0, u = fx - i, k = j * bw + i, p = (1 - u) * (1 - v), q = u * (1 - v), r = (1 - u) * v, s = u * v; for (let c = 0; c < 3; c++) { const m = maps[c]; out[o + c] = (rgba[o + c] / (p * m[k] + q * m[k + 1] + r * m[k + bw] + s * m[k + bw + 1]) - black) * span; } out[o + 3] = 255; } }
  return out;
}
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

// A quick look at the page in a camera picture: how bright its paper is, brightest / darkest paper, the share wiped out by a lamp, and its
// face: how much ink there is where (24 x 32), to tell whether it is the page taken last
export function glance(rgba, w, h, corners) {
  const [a, b, c, d, e, f, g, i] = toCorners(corners.map((p) => ({ x: p.x * w, y: p.y * h }))), FX = 24, FY = 32, S = 4, light = new Float32Array(FX * S * FY * S), blown = new Uint8Array(light.length);
  // first a copy a third the size, averaged: staff lines are as thin as a pixel here, and single pixels would hit or miss them
  const B = 3, bw = Math.floor(w / B), bh = Math.floor(h / B), soft = new Float32Array(bw * bh), hot = new Uint8Array(bw * bh); for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { let s = 0, m = 255; for (let j = 0; j < B; j++) for (let k = 0; k < B; k++) { const o = ((y * B + j) * w + x * B + k) * 4; s += lum(rgba, o); m = Math.min(m, rgba[o], rgba[o + 1], rgba[o + 2]); } soft[y * bw + x] = s / (B * B); hot[y * bw + x] = m > 251; }
  for (let y = 0; y < FY * S; y++) for (let x = 0; x < FX * S; x++) { const u = 0.03 + (0.94 * (x + 0.5)) / (FX * S), v = 0.03 + (0.94 * (y + 0.5)) / (FY * S), z = g * u + i * v + 1, X = Math.max(0, Math.min(bw - 1, ((a * u + b * v + c) / z / B) | 0)), Y = Math.max(0, Math.min(bh - 1, ((d * u + e * v + f) / z / B) | 0)); light[y * FX * S + x] = soft[Y * bw + X]; blown[y * FX * S + x] = hot[Y * bw + X]; }
  const BX = 12, BY = 16, paper = new Float32Array(BX * BY), white = new Float32Array(BX * BY), sx = (FX * S) / BX, sy = (FY * S) / BY;
  for (let j = 0; j < BY; j++) for (let k = 0; k < BX; k++) { const l = []; let n = 0; for (let y = j * sy; y < (j + 1) * sy; y++) for (let x = k * sx; x < (k + 1) * sx; x++) { l.push(light[y * FX * S + x]); n += blown[y * FX * S + x]; } paper[j * BX + k] = l.sort((p, q) => p - q)[Math.floor(0.8 * l.length)]; white[j * BX + k] = n / l.length; }
  const s = Float32Array.from(paper).sort(), mid = s[s.length >> 1]; let glare = 0; if (mid < 236) for (const v of white) glare += v / white.length; // (a page that is white all over is only brightly lit)
  const face = new Float32Array(FX * FY); for (let y = 0; y < FY; y++) for (let x = 0; x < FX; x++) { const p = paper[Math.min(BY - 1, ((y * BY) / FY) | 0) * BX + Math.min(BX - 1, ((x * BX) / FX) | 0)]; let v = 0; for (let q = 0; q < S; q++) for (let r = 0; r < S; r++) v += Math.max(0, 1 - light[(y * S + q) * FX * S + x * S + r] / p); face[y * FX + x] = v / (S * S); }
  let ink = 0; for (const v of face) ink += v / face.length;
  return { ink, paper: mid, uneven: s[Math.floor(0.95 * s.length)] / Math.max(1, s[Math.floor(0.05 * s.length)]), glare, face: soften(face, FX, FY, 1) };
}
