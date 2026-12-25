// A photographed page is made even and sharp before it is read (server/clean.mjs, 2026-12-24); a scan is left exactly as it is.
//   node tests/photo-unit.js
import { evenLight } from "../engine/layout.js";
import { sharper, cleanPage } from "../server/clean.mjs";
let fails = 0;
const check = (name, ok, info = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${name}${info ? `  (${info})` : ""}`); if (!ok) fails++; };
const W = 1200, H = 1600, page = new Uint8Array(W * H).fill(250), line = (y) => y > 200 && y < 1400 && y % 200 < 60 && y % 15 < 2; // five staff lines, six times
for (let y = 0; y < H; y++) if (line(y)) for (let x = 100; x < 1100; x++) page[y * W + x] = 20;
// light from the left, a shadow at the bottom right; the lens softens the lines
const photo = page.map((_, i) => { const x = i % W, y = (i / W) | 0, at = (d) => page[Math.max(0, Math.min(H - 1, y + d)) * W + x]; return ((at(-2) + at(-1) + at(0) + at(1) + at(2)) / 5) * (1 - 0.4 * (x / W)) * (x > 800 && y > 900 ? 0.75 : 1); });
const paper = (g) => { const v = []; for (const x of [150, 600, 1050]) for (const y of [180, 780, 1380]) v.push(g[(y - 20) * W + x]); return Math.min(...v) / Math.max(...v); };
const ink = (g) => { let s = 0, n = 0; for (let y = 0; y < H; y++) if (line(y)) for (let x = 120; x < 1080; x += 40) { s += g[y * W + x]; n++; } return s / n; };
check("a scan's even paper is left alone", evenLight(page, W, H) === null);
const even = evenLight(photo, W, H);
check("a photo's paper becomes even", even && paper(photo) < 0.6 && paper(even) > 0.93, even && `${paper(photo).toFixed(2)} -> ${paper(even).toFixed(2)}`);
const sharp = sharper(even, W, H);
check("its soft staff lines become dark again", ink(sharp) < ink(even) - 25, `${ink(even).toFixed(0)} -> ${ink(sharp).toFixed(0)}`);
check("the cleaning says which pages it took for photos", cleanPage({ gray: photo, w: W, h: H, dpi: 300 }).even === true && cleanPage({ gray: page, w: W, h: H, dpi: 300 }).even === false);
console.log(fails ? `${fails} FAILED` : "all passed");
process.exitCode = fails ? 1 : 0;
