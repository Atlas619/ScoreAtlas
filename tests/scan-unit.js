// The scanner's engine without a camera (docs/scanner.md): the tips and when the picture is taken by itself, corners, straightening, light, faults.
//   node tests/scan-unit.js
import { Live, LIVE } from "../engine/scanlive.js";
import { realEdges, flat, proportion, cutOut, cleanLook, slant, glance, alike, FACE } from "../engine/scanpage.js";
import { findPage, pagesIn, area } from "../engine/pagefinder.js";
import { photoNumbers, photoFault } from "../engine/photocheck.js";

let bad = 0; const check = (name, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra !== "" ? `  (${extra})` : ""}`); if (!ok) bad++; };
const quad = (x0, y0, x1, y1) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];

/* ---- live tips ---- */
let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, faceA = Float32Array.from({ length: FACE[0] * FACE[1] }, () => rnd() - 0.5), faceB = Float32Array.from({ length: FACE[0] * FACE[1] }, () => rnd() - 0.5), page = (dx = 0) => ({ pages: [quad(0.1 + dx, 0.1, 0.9 + dx, 0.9)], cut: false });
const good = { page: page(), tilt: 5, long: 3000, paper: 180, uneven: 1.3, glare: 0, edge: 0.2, ink: 0.1, face: faceA };
const run = (live, f, from, sec, step = 0.1) => { let s, shot = null; for (let t = from; t < from + sec; t += step) { s = live.see(typeof f === "function" ? f(t) : f, t); if (s.shoot && shot === null) shot = t - from; } return { ...s, shot }; };
{ const l = new Live(), r = run(l, good, 0, 2); check("a good page is taken by itself, after a moment", r.shot > 0.6 && r.shot < 1.6, r.shot); }
{ const l = new Live({ auto: false }), r = run(l, good, 0, 3); check("Auto off: it waits for the button and says so", r.shot === null && r.what === "ready", r.words); }
for (const [what, f] of Object.entries({ look: { page: null }, cut: { ...good, page: { ...page(), cut: true } }, dark: { ...good, paper: LIVE.paper - 5 }, glare: { ...good, glare: 0.2 }, shadow: { ...good, uneven: 5 }, tilt: { ...good, tilt: 40 }, close: { ...good, long: 1200 }, blank: { ...good, ink: 0 } })) { const l = new Live(), r = run(l, f, 0, 3); check(`tip "${l.words[what]}", no picture`, r.what === what && r.shot === null, r.what); }
{ const l = new Live(), r = run(l, (t) => ({ ...good, page: page(0.02 * Math.sin(12 * t)) }), 0, 3); check("a moving camera takes no picture", r.what === "still" && r.shot === null, r.what); }
{ const l = new Live(), r = run(l, { ...good, edge: 0.8 }, 0, 3); check("nor one out of focus", r.what === "still" && r.shot === null); }
{ const l = new Live(); run(l, good, 0, 2); const seen = new Set(); for (let t = 2; t < 6; t += 0.1) seen.add(l.see(Math.round(t * 10) % 20 === 0 ? { page: null } : good, t).what); check("a tip that only flickers by isn't shown", !seen.has("look"), [...seen].join(" ")); }
{
  const l = new Live(); run(l, good, 0, 2); l.taking(); check("while the picture is taken: no second one", run(l, good, 2, 1).shot === null); l.took(faceA, "Page 1 is in", 3);
  let r = run(l, good, 3, 4); check("the same page isn't taken twice", r.shot === null && r.what === "next", r.words); check("first it says that the page is in", l.took(faceA, "Page 1 is in", 7) === undefined && l.see(good, 7.1).words === "Page 1 is in");
  r = run(l, { ...good, page: page(0.004) }, 8, 1); check("nor when the hand shakes a little", r.shot === null); run(l, { page: null }, 9, 0.5); r = run(l, good, 9.5, 3); check("nor when it is seen again", r.shot === null && r.what === "next", r.what); r = run(l, { ...good, face: faceB }, 13, 2); check("the next page is", r.shot !== null, r.shot);
}
{ const l = new Live(); run(l, good, 0, 2); l.taking(); l.refused("Blurry. Once more, hold still", 2); check("a picture that wasn't good enough: it says why, and tries again", l.see(good, 2.1).words.startsWith("Blurry") && run(l, good, 2.2, 3).shot !== null); }
check("alike: itself 1, another page low, one page against two 0", alike(faceA, faceA) > 0.999 && alike(faceA, faceB) < 0.3 && alike(faceA, new Float32Array(2 * FACE[0] * FACE[1])) === 0);

/* ---- a page drawn into a photo, in perspective, with a shadow; its corners, its shape, its cut-out ---- */
const W = 900, H = 1200, PW = 600, PH = 800; const ink = (u, v) => { const y = v * PH, x = u * PW; for (let s = 90; s < PH - 90; s += 120) if (x > 40 && x < PW - 40 && y >= s && y < s + 32.9 && (y - s) % 8 < 1.3) return true; return (x - 80) % 50 < 6 && x > 80 && x < PW - 60 && (y - 100) % 120 < 7 && y > 100 && y < PH - 60; };
const draw = (Q, { bend = 0, shadow = 0, light = 1 } = {}) => { // the photo of a page whose corners are at Q; bend: its middle lies higher in the picture
  const px = new Uint8ClampedArray(W * H * 4), h = inverse(Q); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let r = 0; for (let k = 0; k < 4; k++) { const X = x + 0.25 + 0.5 * (k % 2), Y = y + 0.25 + 0.5 * (k >> 1), z = h[6] * X + h[7] * Y + 1, u = (h[0] * X + h[1] * Y + h[2]) / z, v = (h[3] * X + h[4] * Y + h[5]) / z + bend * 4 * u * (1 - u); r += u > 0 && u < 1 && v > 0 && v < 1 ? (ink(u, v) ? 40 : 230) : 95 + 12 * Math.sin(x / 9); } const l = light * (1 - (shadow && x + y > 1200 ? shadow : 0)), i = (y * W + x) * 4; px[i] = (r / 4) * l; px[i + 1] = (r / 4) * l * 0.95; px[i + 2] = (r / 4) * l * 0.8; px[i + 3] = 255; } return px;
};
function inverse(Q) { const M = []; for (const [p, [u, v]] of [[Q[0], [0, 0]], [Q[1], [1, 0]], [Q[2], [1, 1]], [Q[3], [0, 1]]]) { const x = p.x * W, y = p.y * H; M.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]); } for (let i = 0; i < 8; i++) { let p = i; for (let r = i + 1; r < 8; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r; [M[i], M[p]] = [M[p], M[i]]; for (let r = 0; r < 8; r++) if (r !== i) { const f = M[r][i] / M[i][i]; for (let k = i; k < 9; k++) M[r][k] -= f * M[i][k]; } } return M.map((r, i) => r[8] / r[i]); }
const truth = [{ x: 0.13, y: 0.09 }, { x: 0.86, y: 0.12 }, { x: 0.9, y: 0.9 }, { x: 0.08, y: 0.88 }], off = truth.map((p, i) => ({ x: p.x + [0.008, -0.006, 0.007, -0.008][i], y: p.y + [-0.005, 0.006, 0.004, -0.006][i] })), err = (a, b) => Math.max(...a.map((p, i) => Math.hypot((p.x - b[i].x) * W, (p.y - b[i].y) * H)));
const photo = draw(truth, { shadow: 0.45 }); const found = realEdges(photo, W, H, off);
check("rough corners move onto the page's real ones", err(found.corners, truth) < 2, `${err(off, truth).toFixed(1)} -> ${err(found.corners, truth).toFixed(1)} px`); check("a flat page isn't taken for a bent one", found.bow.every((b) => !b));
check("slant: 0 from above, more from the side", slant(quad(0.1, 0.1, 0.9, 0.9), W, H) < 1 && slant([{ x: 0.3, y: 0.2 }, { x: 0.7, y: 0.2 }, { x: 0.9, y: 0.8 }, { x: 0.1, y: 0.8 }], W, H) > 25);
const cut = cutOut(photo, W, H, found.corners, PW, PH), clean = cleanLook(cut, PW, PH), at = (p, x, y) => p[(y * PW + x) * 4]; let wrong = 0, n = 0; for (let y = 60; y < PH - 60; y += 3) for (let x = 60; x < PW - 60; x += 3) { const i = [-1, 0, 1].map((d) => ink((x + 0.5) / PW, (y + 0.5 + d) / PH)); if (i[0] !== i[1] || i[1] !== i[2]) continue; n++; if (ink((x + 0.5) / PW, (y + 0.5) / PH) !== at(clean, x, y) < 128) wrong++; }
check("cut out and cleaned: paper white and ink dark, in the shadow and out of it", wrong / n < 0.02, `${wrong} of ${n} wrong`);
{ const curved = draw(truth, { bend: 0.02 }), r = realEdges(curved, W, H, off), f = flat(r.corners, r.bow, W, H); const g = cleanLook(cutOut(curved, W, H, r.corners, PW, PH, f && f.lift, f && f.along), PW, PH), row = (x) => { let best = 0, y0 = 0; for (let y = 300; y < 380; y++) { let s = 0; for (let k = 0; k < 5; k++) s += 255 - g[(Math.round(y + k * 8) * PW + x) * 4]; if (s > best) { best = s; y0 = y; } } return y0; }; const ys = [70, 200, 300, 400, 530].map(row); check("a page that bends comes out flat", !!f && Math.max(...ys) - Math.min(...ys) <= 3, ys.join(" ")); }
{ const a = glance(photo, W, H, truth), dark = glance(draw(truth, { light: 0.25 }), W, H, truth); check("a quick look: bright enough or not, shadow, ink", a.paper > 90 && dark.paper < 70 && a.uneven > 1.5 && dark.uneven < 1.3 && a.ink > 0.01 && a.glare === 0, `${a.paper.toFixed(0)} ${dark.paper.toFixed(0)} ${a.uneven.toFixed(2)} ${dark.uneven.toFixed(2)}`); check("the same page looks alike in other light", alike(a.face, dark.face) > LIVE.same, alike(a.face, dark.face).toFixed(2)); }
check("a page's true shape from its corners", Math.abs(proportion(quad(0.1, 0.1, 0.9, 0.9), W, H) - 0.75) < 0.01);

/* ---- finding the page in what the network sees ---- */
{ const w = 96, h = 72, m = { w, h, sheet: new Float32Array(w * h).fill(-6), outline: new Float32Array(w * h).fill(-6), fold: new Float32Array(w * h).fill(-6) }; check("nothing there: no page", !pagesIn(m)); }
console.log(bad ? `${bad} failed` : "all passed"); process.exit(bad ? 1 : 0);
