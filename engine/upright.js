// Which way round is a scanned page of music? The staff lines say whether it lies on its side; the clefs whether it stands on its head: at the
// start of every line there is the same clef, over and over, and at the end of the lines there isn't.
import { systemsOnPage } from "./layout.js";

export const UPRIGHT = { lines: 3, sure: 0.2, side: 0.06 }; // how much stronger the lines run one way than the other; how much more alike the starts are than the ends (`side`: at least, before a page that seems to lie on its side is turned at all)

// { turn: quarter turns clockwise (0-3) that make the page upright (0 when it can't tell), sure }. clean: the page in gray, its paper white
export function upright(clean, w, h, cfg = UPRIGHT) {
  const gray = clean.map((v) => Math.max(0, 255 - 2.5 * (255 - v))); // (thin lines are faint in a small picture)
  const a = lined(gray, w, h, false), b = lined(gray, w, h, true), side = b > cfg.lines * a; if (!side && a < cfg.lines * b) return { turn: 0, sure: 0 };
  const g = side ? turned(gray, w, h) : gray, [W, H] = side ? [h, w] : [w, h], d = headed(g, W, H);
  return d == null || (side && Math.abs(d) < cfg.side) ? { turn: 0, sure: 0 } : { turn: (side ? 1 : 0) + (d < (side ? 0 : -cfg.sure) ? 2 : 0), sure: Math.abs(d) };
}

// how strongly thin lines run across the page (or down it): in strips, since they are never quite level
export function lined(gray, w, h, down) {
  const [n, m, along, step] = down ? [w, h, w, 1] : [h, w, 1, w], S = 16, part = Math.floor(m / S); let sum = 0;
  for (let s = 0; s < S; s++) { const p = new Float32Array(n); for (let y = 0; y < n; y++) { let v = 0; for (let x = s * part; x < (s + 1) * part; x += 2) v += 255 - gray[y * step + x * along]; p[y] = v / part; } for (let y = 3; y < n - 3; y++) sum += Math.max(0, p[y] - Math.max(p[y - 3], p[y + 3])) ** 2; }
  return sum;
}
const turned = (g, w, h) => { const o = new Uint8Array(g.length); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) o[x * h + h - 1 - y] = g[y * w + x]; return o; }; // (a quarter turn clockwise)

// how much more the lines' starts are alike than their ends (negative: upside down); null: too little music to say, undefined: none
export function headed(g, w, h) {
  const GX = 18, GY = 36, ends = [[], []]; // first and last staves apart: [start, end]
  for (const s of systemsOnPage(g, w, h)) for (const top of s.staves > 1 ? [s.top, s.bottom - 4 * s.space] : [s.top]) for (const e of [0, 1]) {
    const sp = s.space, x0 = e ? s.right - 5 * sp : s.left + 0.8 * sp, f = new Float32Array(GX * GY); let ink = 0;
    for (let j = 0; j < GY; j++) { let m = 0; for (let i = 0; i < GX; i++) { let v = 0; for (let k = 0; k < 4; k++) { const x = Math.round(x0 + (4.2 * sp * (i + 0.25 + 0.5 * (k & 1))) / GX), y = Math.round(top - 2 * sp + (8 * sp * (j + 0.25 + 0.5 * (k >> 1))) / GY); v += x < 0 || y < 0 || x >= w || y >= h ? 0 : 255 - g[y * w + x]; } f[j * GX + i] = v / 1020; m += v / 1020 / GX; } for (let i = 0; i < GX; i++) { f[j * GX + i] -= m; ink += f[j * GX + i] ** 2; } } // (without the row's average: the staff lines are gone)
    ends[e].push({ f, ink: Math.sqrt(ink) });
  }
  const same = (l) => { let s = 0, n = 0; for (let i = 0; i < l.length; i++) { const c = []; for (let k = 0; k < l.length; k++) if (k !== i) { let best = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { let v = 0; for (let y = 2; y < GY - 2; y++) for (let x = 2; x < GX - 2; x++) v += l[i].f[y * GX + x] * l[k].f[(y + dy) * GX + x + dx]; best = Math.max(best, v / (l[i].ink * l[k].ink + 1e-6)); } c.push(best); } c.sort((a, b) => b - a); if (c.length) { s += (c[0] + c[Math.min(c.length - 1, 1)] + c[Math.min(c.length - 1, 2)]) / 3; n++; } } return n ? s / n : 0; }; // (the three most like it)
  return ends[0].length < 3 ? (ends[0].length ? null : undefined) : same(ends[0]) - same(ends[1]); // (one line of piano music: its two clefs differ, so they say nothing; two lines of melody look the same)
}

// Two pages of a book on one sheet: where to cut it (a part of its width), or 0; null: one half is empty, so it can't tell. No staff line crosses the fold;
// on a single wide page they all do.
// clean: as above, its lines running across
export function foldOf(clean, w, h) {
  if (w < 1.1 * h) return 0;
  const N = 200, all = Array.from({ length: N }, (_, i) => { const p = new Float32Array(h); for (let y = 0; y < h; y++) for (let x = Math.floor((i * w) / N); x < Math.floor(((i + 1) * w) / N); x++) p[y] += 255 - clean[y * w + x]; let s = 0; for (let y = 3; y < h - 3; y++) s += Math.max(0, p[y] - Math.max(p[y - 3], p[y + 3])); return s; });
  const usual = (a, b) => all.slice(a * N, b * N).sort((x, y) => x - y)[((b - a) * N) >> 1], [a, b] = [usual(0.15, 0.4), usual(0.6, 0.85)], low = 0.3 * Math.min(a, b);
  if (Math.min(a, b) < 0.1 * Math.max(a, b)) return null;
  let best = [0, 0]; for (let i = 0.38 * N, from = i; i <= 0.62 * N; i++) if (i === 0.62 * N || all[i] >= low) { if (i - from > best[1] - best[0]) best = [from, i]; from = i + 1; }
  return best[1] - best[0] < 3 ? 0 : (best[0] + best[1]) / 2 / N;
}

// How a sheet from a PDF lies: { side: its lines run down the page (null: no music there), turn: quarter turns clockwise to put it right, cut: where to cut
// it in two then (0: one page, null: can't tell), sure: 0 when its music doesn't say which way is up }
export function sheetWays(clean, w, h, cfg = UPRIGHT) {
  const gray = clean.map((v) => Math.max(0, 255 - 2.5 * (255 - v))), side = lined(gray, w, h, true) > cfg.lines * lined(gray, w, h, false), g = side ? turned(gray, w, h) : gray, [W, H] = side ? [h, w] : [w, h], cut = foldOf(g, W, H), at = Math.round(cut * W);
  const half = (from, to) => { const o = new Uint8Array((to - from) * H); for (let y = 0; y < H; y++) o.set(g.subarray(y * W + from, y * W + to), y * (to - from)); return headed(o, to - from, H); };
  const says = cut ? [half(0, at), half(at, W)] : [headed(g, W, H)], told = says.filter((d) => d != null), d = told.reduce((a, b) => a + b, 0) / (told.length || 1);
  if (says.every((x) => x === undefined)) return { side: null, turn: 0, cut: null, sure: 0 };
  const sure = Math.abs(d) >= (side ? cfg.side : d < 0 ? cfg.sure : 0) ? Math.abs(d) : 0, over = d < 0 && sure > 0;
  return { side, turn: (side ? 1 : 0) + (over ? 2 : 0), cut: cut && over ? 1 - cut : cut, sure };
}

// The same for all sheets of a piece ([{ side, turn, cut, sure, w, h }]): a sheet that can't tell (a cover, one line of music) goes the way
// of the others that lie as it does; one that is half empty is cut where at least half the others like it are
export function waysOf(sheets) {
  const like = (a, b) => Math.abs((a.w * b.h) / (a.h * b.w) - 1) < 0.05;
  return sheets.map((s) => {
    const votes = [0, 0, 0, 0]; for (const o of sheets) if (s.side === null ? like(s, o) : o.side === s.side) votes[o.turn] += o.sure;
    const best = votes.indexOf(Math.max(...votes)), turn = s.sure >= UPRIGHT.sure || !votes[best] ? s.turn : best;
    const flip = Math.abs(turn - s.turn) === 2; if (s.cut !== null) return { turn, cut: s.cut && flip ? 1 - s.cut : s.cut };
    const told = sheets.filter((o) => o.cut !== null && like(s, o) && (o.turn - turn) % 2 === 0), cuts = told.map((o) => o.cut).filter(Boolean).sort((a, b) => a - b);
    return { turn, cut: cuts.length && cuts.length * 2 >= told.length ? cuts[cuts.length >> 1] : 0 };
  });
}
