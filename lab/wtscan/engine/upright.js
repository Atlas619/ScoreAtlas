// Which way round is a scanned page of music? The staff lines say whether it lies on its side; the clefs whether it stands on its head: at the
// start of every line there is the same clef, over and over, and at the end of the lines there isn't.
import { systemsOnPage } from "./layout.js";

export const UPRIGHT = { lines: 3, sure: 0.2, side: 0.06 }; // how much stronger the lines run one way than the other; how much more alike the starts are than the ends (`side`: at least, before a page that seems to lie on its side is turned at all)

// { turn: quarter turns clockwise (0-3) that make the page upright (0 when it can't tell), sure }. clean: the page in gray, its paper white
export function upright(clean, w, h, cfg = UPRIGHT) {
  const gray = clean.map((v) => Math.max(0, 255 - 2.5 * (255 - v))); // (thin lines are faint in a small picture)
  const a = lined(gray, w, h, false), b = lined(gray, w, h, true), side = b > cfg.lines * a; if (!side && a < cfg.lines * b) return { turn: 0, sure: 0 };
  const g = side ? turned(gray, w, h) : gray, [W, H] = side ? [h, w] : [w, h], d = headed(g, W, H);
  return d === null || (side && Math.abs(d) < cfg.side) ? { turn: 0, sure: 0 } : { turn: (side ? 1 : 0) + (d < (side ? 0 : -cfg.sure) ? 2 : 0), sure: Math.abs(d) };
}

// how strongly thin lines run across the page (or down it): in strips, since they are never quite level
export function lined(gray, w, h, down) {
  const [n, m, along, step] = down ? [w, h, w, 1] : [h, w, 1, w], S = 16, part = Math.floor(m / S); let sum = 0;
  for (let s = 0; s < S; s++) { const p = new Float32Array(n); for (let y = 0; y < n; y++) { let v = 0; for (let x = s * part; x < (s + 1) * part; x += 2) v += 255 - gray[y * step + x * along]; p[y] = v / part; } for (let y = 3; y < n - 3; y++) sum += Math.max(0, p[y] - Math.max(p[y - 3], p[y + 3])) ** 2; }
  return sum;
}
const turned = (g, w, h) => { const o = new Uint8Array(g.length); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) o[x * h + h - 1 - y] = g[y * w + x]; return o; }; // (a quarter turn clockwise)

// how much more the lines' starts are alike than their ends (negative: upside down); null: no page of music
export function headed(g, w, h) {
  const GX = 18, GY = 36, ends = [[], []]; // first and last staves apart: [start, end]
  for (const s of systemsOnPage(g, w, h)) for (const top of s.staves > 1 ? [s.top, s.bottom - 4 * s.space] : [s.top]) for (const e of [0, 1]) {
    const sp = s.space, x0 = e ? s.right - 5 * sp : s.left + 0.8 * sp, f = new Float32Array(GX * GY); let ink = 0;
    for (let j = 0; j < GY; j++) { let m = 0; for (let i = 0; i < GX; i++) { let v = 0; for (let k = 0; k < 4; k++) { const x = Math.round(x0 + (4.2 * sp * (i + 0.25 + 0.5 * (k & 1))) / GX), y = Math.round(top - 2 * sp + (8 * sp * (j + 0.25 + 0.5 * (k >> 1))) / GY); v += x < 0 || y < 0 || x >= w || y >= h ? 0 : 255 - g[y * w + x]; } f[j * GX + i] = v / 1020; m += v / 1020 / GX; } for (let i = 0; i < GX; i++) { f[j * GX + i] -= m; ink += f[j * GX + i] ** 2; } } // (without the row's average: the staff lines are gone)
    ends[e].push({ f, ink: Math.sqrt(ink) });
  }
  const same = (l) => { let s = 0, n = 0; for (let i = 0; i < l.length; i++) { const c = []; for (let k = 0; k < l.length; k++) if (k !== i) { let best = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { let v = 0; for (let y = 2; y < GY - 2; y++) for (let x = 2; x < GX - 2; x++) v += l[i].f[y * GX + x] * l[k].f[(y + dy) * GX + x + dx]; best = Math.max(best, v / (l[i].ink * l[k].ink + 1e-6)); } c.push(best); } c.sort((a, b) => b - a); if (c.length) { s += (c[0] + c[Math.min(c.length - 1, 1)] + c[Math.min(c.length - 1, 2)]) / 3; n++; } } return n ? s / n : 0; }; // (the three most like it)
  return ends[0].length < 2 ? null : same(ends[0]) - same(ends[1]);
}
