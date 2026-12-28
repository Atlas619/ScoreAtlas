// A sheet that isn't flat (docs/scanner.md): paper bends, but doesn't stretch, so it is a plane rolled along one direction. What the photo shows of it,
// its four edges and the staff lines (each lies at one height on the page), says how it lies before the camera and how it is rolled;
// every spot of the page is then looked up where it really is in the photo.
import { edgesNear, proportion, toCorners } from "./scanpage.js";
import { staffEnds, straighten } from "./layout.js";

const PIN = 10, ENDS = 4; // (how much a staff's end says next to a spot of the edge)
const STEP = 0.01; // the roll's profile: spots a hundredth of the page's height apart
const turnOf = ([x, y, z]) => { const a = Math.hypot(x, y, z) || 1e-12, c = Math.cos(a), s = Math.sin(a), t = 1 - c, i = x / a, j = y / a, k = z / a; return [c + i * i * t, i * j * t - k * s, i * k * t + j * s, i * j * t + k * s, c + j * j * t, j * k * t - i * s, i * k * t - j * s, j * k * t + i * s, c + k * k * t]; };
const times = (a, b) => { const o = new Array(9); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[c + 3] + a[r * 3 + 2] * b[c + 6]; return o; };

// p: [turn x, y, z, place x, y, z, width (the height is 1), the roll's slant, how it bends: 1st, 2nd ... degree]; base: the turn it starts from
function sheet(p, base) {
  const HALF = Math.max(90, Math.ceil((Math.hypot(p[6], 1) / 2 + 0.1) / STEP)); // (to both sides of the middle, past the corners)
  const R = times(base, turnOf(p)), t = [p[3], p[4], p[5]], c = Math.cos(p[7]), s = Math.sin(p[7]), A = p[6], X = new Float64Array(2 * HALF + 1), Z = new Float64Array(2 * HALF + 1);
  const angle = (q) => { let v = 0; for (let k = p.length - 1; k >= 8; k--) v = (v + p[k]) * q; return v; }; // (none in the middle)
  for (const d of [1, -1]) for (let i = 1, x = 0, z = 0; i <= HALF; i++) { const a = angle(d * (i - 0.5) * STEP / 0.7); x += d * STEP * Math.cos(a); z += d * STEP * Math.sin(a); X[HALF + d * i] = x; Z[HALF + d * i] = z; }
  const o = [0, 1, 2].map((i) => -(R[i] * t[0] + R[i + 3] * t[1] + R[i + 6] * t[2])); // (the camera, seen from the page)
  return {
    // a spot of the page (x: 0 to A, y: 0 to 1) in the photo, from its middle, in parts of the camera's distance
    seen(x, y) {
      const a = x - A / 2, b = y - 0.5, q = Math.max(0, Math.min(2 * HALF - 1e-9, (a * c + b * s) / STEP + HALF)), g = b * c - a * s, i = q | 0, f = q - i, px = X[i] + f * (X[i + 1] - X[i]), pz = Z[i] + f * (Z[i + 1] - Z[i]);
      const z = R[6] * px + R[7] * g + R[8] * pz + t[2]; return [(R[0] * px + R[1] * g + R[2] * pz + t[0]) / z, (R[3] * px + R[4] * g + R[5] * pz + t[1]) / z];
    },
    // and back: the spot of the page that is seen there
    spot(u, v) {
      const dx = R[0] * u + R[3] * v + R[6], dy = R[1] * u + R[4] * v + R[7], dz = R[2] * u + R[5] * v + R[8], side = (i) => (X[i] - o[0]) * dz - (Z[i] - o[2]) * dx;
      let i = Math.max(0, Math.min(2 * HALF - 1, Math.round((o[0] - (o[2] * dx) / dz) / STEP) + HALF)), h = side(i); const up = side(Math.min(2 * HALF, i + 1)) - side(Math.min(2 * HALF - 1, i)) > 0, go = h < 0 === up ? 1 : -1;
      let n = side(i + go >= 0 && i + go <= 2 * HALF ? i + go : i); while (h < 0 === n < 0 && i + 2 * go >= 0 && i + 2 * go <= 2 * HALF) { i += go; h = n; n = side(i + go); }
      const q = i + go * (h / (h - n || 1e-12)), r = (q - HALF) * STEP, j = Math.max(0, Math.min(2 * HALF - 1, Math.floor(q))), f = q - j, px = X[j] + f * (X[j + 1] - X[j]), pz = Z[j] + f * (Z[j + 1] - Z[j]);
      const far = Math.abs(dz) > Math.abs(dx) ? (pz - o[2]) / dz : (px - o[0]) / dx, g = o[1] + far * dy; return [r * c - g * s + A / 2, r * s + g * c + 0.5];
    },
  };
}

// corners and bow: realEdges() in scanpage.js; lines: [[{ x, y }, ...], ...] spots of the photo (parts of its width and height) at the same height of the page.
// { shape: width / height, at(u, v): where a spot of the page is in the photo, in pixels, off: how much of what the photo shows (edges, lines
// and ends a third each; an edge that wasn't found counts in full) isn't where it should be, 0 to 1, fit: to go on from }
export function rolled(corners, bow, w, h, { lines = [], ends = [], from = null, degree = 5, far = 0.8, trust = [1, 1, 1, 1], pin = false, stiff = false } = {}) {
  const big = Math.max(w, h), F = far * big, C = corners.map((q) => ({ x: ((q.x - 0.5) * w) / F, y: ((q.y - 0.5) * h) / F })); let base, p;
  if (from) ({ base, p } = from); else {
    // as if it were flat
    const A = proportion(corners, w, h, far), [a, b, c, d, e, f, g, i] = toCorners(C), k = 1 / Math.hypot(b, e, i), r2 = [b * k, e * k, i * k], n1 = Math.hypot(a, d, g), r1 = [a / n1, d / n1, g / n1];
    const dot = r1[0] * r2[0] + r1[1] * r2[1] + r1[2] * r2[2], q1 = r1.map((v, j) => v - dot * r2[j]), m = Math.hypot(...q1), x = q1.map((v) => v / m), z = [x[1] * r2[2] - x[2] * r2[1], x[2] * r2[0] - x[0] * r2[2], x[0] * r2[1] - x[1] * r2[0]];
    base = [x[0], r2[0], z[0], x[1], r2[1], z[1], x[2], r2[2], z[2]]; const o = [c * k, f * k, k]; p = [0, 0, 0, ...o.map((v, j) => v + (x[j] * A) / 2 + r2[j] / 2), A, 0, ...new Array(degree).fill(0)];
  }
  const E = []; for (let s = 0; s < 4; s++) { const a = C[s], b = C[(s + 1) % 4], L = Math.hypot(b.x - a.x, b.y - a.y), nx = (b.y - a.y) / L, ny = -(b.x - a.x) / L; for (let k = 0; k <= 24; k++) { const t = 0.01 + (0.98 * k) / 24, o = bow[s] ? (bow[s](t) * big) / F : 0; E.push([a.x + t * (b.x - a.x) + o * nx, a.y + t * (b.y - a.y) + o * ny, s]); } }
  const Q = lines.map((l) => l.map((q) => [((q.x - 0.5) * w) / F, ((q.y - 0.5) * h) / F]));
  const V = ends.map((l) => l.map((q) => [((q.x - 0.5) * w) / F, ((q.y - 0.5) * h) / F]));
  const pins = pin ? 8 : 0;
  const miss = (p) => {
    const S = sheet(p, base), r = []; if (pin) C.forEach((q, i) => { const [x, y] = S.spot(q.x, q.y); r.push(PIN * (x - (i % 3 ? p[6] : 0)), PIN * (y - (i > 1 ? 1 : 0))); }); // (first: they count in full)
    for (const [u, v, s] of E) { const [x, y] = S.spot(u, v); r.push(trust[s] * (s === 0 ? y : s === 1 ? x - p[6] : s === 2 ? y - 1 : x)); }
    for (const l of Q) { const y = l.map(([u, v]) => S.spot(u, v)[1]), m = y.slice().sort((a, b) => a - b)[y.length >> 1]; for (const v of y) r.push(v - m); }
    for (const l of V) { const x = l.map(([u, v]) => S.spot(u, v)[0]), near = (a) => x.reduce((s, b) => s + 1 / (1 + ((a - b) / 0.004) ** 2), 0), m = x.reduce((a, b) => (near(b) > near(a) ? b : a)), g = x.reduce((s, b) => { const k = 1 / (1 + ((m - b) / 0.004) ** 2); return [s[0] + k * b, s[1] + k]; }, [0, 0]); for (const v of x) r.push(ENDS * (v - g[0] / g[1])); } return r;
  };
  const soft = (r, c) => r.map((v, j) => (j < pins ? 1 : 1 / (1 + (v / c) ** 2))), N = p.length, hold = p.map((_, k) => (k < 7 ? 0 : stiff ? 1 : k === 7 ? 0.004 : 0.0008)); // (hold: a roll no stronger than what is seen asks for; stiff: none)
  const cost = (r, p, c) => r.reduce((s, v, j) => s + (j < pins ? v * v : c * c * Math.log(1 + (v / c) ** 2)), 0) + p.reduce((s, v, k) => s + (hold[k] * v) ** 2 * E.length, 0);
  let r = miss(p), damp = 1e-3; const M = (k) => (k < 12 ? 0.02 : k < 24 ? 0.008 : 0.004);
  for (let k = 0; k < 40; k++) {
    const c = M(from ? k + 12 : k), W = soft(r, c), J = p.map((v, i) => { const q = p.slice(), e = 1e-5; q[i] += e; return miss(q).map((x, j) => (x - r[j]) / e); }), now = cost(r, p, c); let better = false;
    const G = J.map((a, i) => J.map((b) => { let s = 0; for (let j = 0; j < r.length; j++) s += W[j] * a[j] * b[j]; return s; }).concat(-(J[i].reduce((s, a, j) => s + W[j] * a * r[j], 0) + hold[i] ** 2 * p[i] * E.length)));
    for (let i = 0; i < N; i++) G[i][i] += hold[i] ** 2 * E.length;
    for (let tries = 0; tries < 6 && !better; tries++) { const D = G.map((l, i) => l.map((v, j) => (i === j ? v * (1 + damp) + 1e-12 : v))), step = solve(D), q = p.map((v, i) => v + step[i]), n = miss(q); const v = cost(n, q, c); if (v < now) { better = true; const small = now - v < 1e-5 * now; p = q; r = n; damp = Math.max(1e-7, damp / 5); if (small && c === M(99)) k = 99; } else damp *= 8; }
    if (!better) { if (c === M(99)) break; damp = 1e-3; k = Math.max(k, k < 12 ? 11 : 23); }
  }
  const S = sheet(p, base), strange = (v) => v * v / (v * v + 0.003 ** 2), mean = (l) => (l.length ? l.reduce((t, v) => t + strange(v), 0) / l.length : 1), n = pins + E.length, m = n + Q.reduce((s, l) => s + l.length, 0);
  return { shape: p[6], off: (E.reduce((t, e, j) => t + (trust[e[2]] === 1 ? strange(r[pins + j]) : 1), 0) / E.length + mean(r.slice(n, m)) + mean(r.slice(m).map((v) => v / ENDS))) / 3, fit: { base, p }, at: (u, v) => { const [x, y] = S.seen(u * p[6], v); return [x * F + w / 2 - 0.5, y * F + h / 2 - 0.5]; } };
}
function solve(M) { const n = M.length; for (let i = 0; i < n; i++) { let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r; [M[i], M[p]] = [M[p], M[i]]; for (let r = 0; r < n; r++) if (r !== i && M[i][i]) { const f = M[r][i] / M[i][i]; for (let k = i; k <= n; k++) M[r][k] -= f * M[i][k]; } } return M.map((r, i) => (r[i] ? r[n] / r[i] : 0)); }

// How a page lies in a photo: the edges (realEdges) say it roughly; the staff lines on the page made flat with that say it better, and where to look
// for the edges again. look(at, W, H): the page made flat, small and gray, on white paper; keep: sides that are no edges (a book's fold); set: the corners
// were set by hand, the page is what lies between them.
// null: a flat page, its corners say it all, or nothing that a sheet could be
// shortcut: a sheet that curls at its top or bottom instead of its sides comes out up to 4% too wide; a second start for it made ordinary bent pages worse
export function howItLies(rgba, w, h, { corners, bow }, { keep = [], set = false } = {}, look, W = 1100) {
  const plain = proportion(corners, w, h), fair = (s) => s.shape > plain / 1.6 && s.shape < plain * 1.6;
  const moved = (s) => Math.max(...[[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v], i) => { const [x, y] = s.at(u, v); return Math.hypot(x + 0.5 - corners[i].x * w, y + 0.5 - corners[i].y * h) / Math.max(w, h); }));
  // far: how far off the upper and lower edge may be (0: the corners hold and no edge is looked for); trust: how much each edge counts at first
  const from = (far, trust) => {
    let e = { corners, bow }, s = rolled(corners, bow, w, h, { trust }), flat;
    for (let k = 0; k < 3; k++) {
      if (!fair(s)) return null;
      const { at, fit } = s, H = Math.round(W / s.shape), gray = look(at, W, H), back = (x, y) => { const [a, b] = at(x / W, y / H); return { x: (a + 0.5) / w, y: (b + 0.5) / h }; };
      const seen = straighten(gray, W, H, true), lines = ((seen && seen.lines) || []).map((l) => l.map((q) => back(q.x, q.y))), st = staffEnds(gray, W, H), ends = st.length > 3 ? [st.map((q) => back(q.left, q.y)), st.map((q) => back(q.right, q.y))] : [];
      if (k && far) {
        const free = (x, y, u, v, inside) => { const [a, b] = at(x / W, y / H), [c, d] = at(u / W, v / H); return (Math.hypot(a - c, b - d) * (inside ? 1 : -1)) / Math.max(w, h) - 0.002; }, top = st[0], low = st[st.length - 1], M = W / 2; // (an edge is never within the music)
        const room = top ? [free(M, 0, M, top.y - 3 * top.space, top.y > 3 * top.space), Math.min(...st.map((q) => free(W, q.y, q.right, q.y, true))), free(M, H, M, low.y + 3 * low.space, low.y + 3 * low.space < H), Math.min(...st.map((q) => free(0, q.y, q.left, q.y, true)))] : undefined;
        e = edgesNear(rgba, w, h, at, keep, k === 1 ? [far, 0.015, far, 0.015] : undefined, room); trust = e.found.map((v) => (v ? 1 : 0.1)); // (an edge that isn't seen stays about where it was)
      }
      s = rolled(e.corners, e.bow, w, h, { lines, ends, from: fit, trust, pin: !far }); if (k === 2) flat = rolled(e.corners, e.bow, w, h, { lines, ends, trust, pin: !far, stiff: true });
    }
    if (process.env.SAY) console.log('  ', far, 'rolled', s.off.toFixed(3), 'flat', flat.off.toFixed(3), 'moved', moved(s).toFixed(4), moved(flat).toFixed(4));
    return { ...s, flat: fair(flat) && flat.off < 1.2 * s.off };
  };
  let s = from(0.05, [1, 1, 1, 1]); if (s && s.flat && !bow.some(Boolean)) return null; // (straight edges, and a flat page explains the lines as well: then the edges alone say it best, the music is often printed a little askew)
  if (set) {
    const m = s ? moved(s) : 1;
    if (m > 0.006) { // (only a part of the paper is wanted, or the corners are a little off: a sheet through them only if the lines agree with it; 0.33 is a perfect one, no edge counts)
      const t = from(0, [0.1, 0.1, 0.1, 0.1]); if (t && moved(t) <= 0.006 && t.off < 0.4) s = t; else if (m > 0.015 || s.off > 0.35) s = null;
    }
  }
  else if (!s || s.off > 0.35) { const t = from(0.1, [0.1, 1, 0.1, 1]); if (t && (!s || t.off < s.off)) s = t; } // (corners that were found on a slant fit no sheet)
  return s && fair(s) ? s : null;
}
