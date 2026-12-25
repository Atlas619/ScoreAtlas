// Where the bars are on a page: also on gray paper, on a photo lit from one side, and with writing that looks like a staff (2026-12-25)
//   node tests/layout-unit.js
import { findMeasures, whitePaper } from "../engine/layout.js";
let fails = 0; const check = (name, ok, info = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${name}${info ? `  (${info})` : ""}`); if (!ok) fails++; };
const W = 1100, H = 1500, counts = [4, 5, 3, 4], page = new Uint8Array(W * H).fill(255), ink = (x0, y0, x1, y1, v = 0) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) page[y * W + x] = v; };
counts.forEach((n, s) => { const y = 150 + 320 * s; // two staves joined at their left end (further apart than one line of music from the next), barlines through both
  for (const top of [y, y + 170]) for (let l = 0; l < 5; l++) ink(80, top + 10 * l, 1020, top + 10 * l + 2);
  for (let b = 0; b <= n; b++) ink(80 + Math.round((938 * b) / n), y, 82 + Math.round((938 * b) / n), y + 212); });
const stray = () => { for (let l = 0; l < 5; l++) ink(300, 60 + 10 * l, 620, 62 + 10 * l); }; // five short even lines, as of text, above the music
const look = (f) => { const g = page.map((v, i) => f(v, i % W, (i / W) | 0)); return findMeasures(whitePaper(g, W, H), W, H, counts); };
const right = (r) => r && r.length === 16 && r.every((b, i) => { let s = 0, k = i; while (k >= counts[s]) k -= counts[s++]; const y = 150 + 320 * s, w = 940 / counts[s] / W; return Math.abs(b.x0 - 80 / W - k * w) < 0.01 && b.y0 * H < y && b.y1 * H > y + 210 && b.y1 * H < y + 260; });
check("white paper", right(look((v) => v))); check("white paper is left exactly as it is", whitePaper(page, W, H) === page);
check("gray paper, faint ink", right(look((v) => 95 + (v * 90) / 255)));
check("white paper, pale print", right(look((v) => (v ? 250 : 205))));
check("lit from one side", right(look((v, x) => (60 + (v * 170) / 255) * (1 - (0.45 * x) / W))));
check("specks brighter than the paper", right(look((v, x, y) => (v && (x * 7 + y * 13) % 97 === 0 ? 255 : 60 + (v * 125) / 255))));
stray(); check("writing that looks like a staff", right(look((v) => v))); check("... on gray paper", right(look((v) => 95 + (v * 90) / 255)));
// lines of `sizes` staves each (joined at the left, `n` bars), the first at 80; grain: how much the paper's brightness scatters
const seeded = (s) => () => ((s = (s * 48271) % 2147483647) / 2147483647), draw = (sizes, n, { paper = 255, print = 0, grain = 0, gap = 40 } = {}) => {
  const g = new Uint8Array(W * H).fill(255), lines = []; let y = 80; const put = (x0, y0, x1, y1) => { for (let b = y0; b < y1; b++) for (let a = x0; a < x1; a++) g[b * W + a] = 0; };
  for (const size of sizes) { const top = y; for (let s = 0; s < size; s++, y += 41 + gap) for (let l = 0; l < 5; l++) put(80, y + 10 * l, 1020, y + 10 * l + 2); const end = y - gap + 1; for (let b = 0; b <= n; b++) if (size > 1 || b) put(80 + Math.round((938 * b) / n), top, 82 + Math.round((938 * b) / n), end); lines.push([top, end]); y += 60; }
  const r = seeded(7), bell = () => (r() + r() + r() + r() - 2) * 1.73; return { lines, n, gray: g.map((v) => Math.max(0, Math.min(255, (v ? paper : print) + grain * bell()))) }; };
const fits = ({ lines, n, gray }) => { const r = findMeasures(whitePaper(gray, W, H), W, H, lines.map(() => n)); return !!r && r.length === lines.length * n && r.every((b, i) => { const [top, end] = lines[(i / n) | 0]; return Math.abs(b.y0 * H - top) < 25 && Math.abs(b.y1 * H - end) < 25 && Math.abs(b.x0 * W - 80 - (938 * (i % n)) / n) < 12; }); };
for (const count of [1, 2, 4]) for (const [paper, print, grain] of [[230, 100, 8], [240, 100, 10], [227, 150, 0], [205, 90, 8]]) check(`${count} line${count > 1 ? "s" : ""} on paper ${paper}, print ${print}, grain ${grain}`, fits(draw(Array(count).fill(2), 4, { paper, print, grain })));
const pianos = draw([4, 4, 4], 4); check("two pianos, a reading that says twice as many lines: left to the picture", findMeasures(pianos.gray, W, H, Array(6).fill(2)) === null);
check("a solo line, a piano's and one of two pianos on one page", fits(draw([1, 2, 4], 3)));
console.log(fails ? `${fails} FAILED` : "all passed"); process.exitCode = fails ? 1 : 0;
