// The scanner's engine without a camera (docs/scanner.md): the tips and when the picture is taken by itself, corners, straightening, light, faults.
//   node tests/scan-unit.js
import { Live, LIVE } from "../engine/scanlive.js";
import { realEdges, edgesAt, flat, proportion, cutOut, cleanLook, sharpen, slant, glance, alike, FACE } from "../engine/scanpage.js";
import { findPage, pagesIn, area } from "../engine/pagefinder.js";
import { photoNumbers, photoFault } from "../engine/photocheck.js";
import { upright } from "../engine/upright.js";
import { straighten } from "../engine/layout.js";

let bad = 0; const check = (name, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra !== "" ? `  (${extra})` : ""}`); if (!ok) bad++; };
const quad = (x0, y0, x1, y1) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];

/* ---- live tips ---- */
let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, faceA = Float32Array.from({ length: FACE[0] * FACE[1] }, () => rnd() - 0.5), faceB = Float32Array.from({ length: FACE[0] * FACE[1] }, () => rnd() - 0.5), page = (dx = 0) => ({ pages: [quad(0.1 + dx, 0.1, 0.9 + dx, 0.9)], cut: false });
const good = { page: page(), tilt: 5, long: 3000, paper: 180, uneven: 1.3, glare: 0, edge: 0.2, ink: 0.1, face: faceA };
const run = (live, f, from, sec, step = 0.1) => { let s, shot = null; for (let t = from; t < from + sec; t += step) { s = live.see(typeof f === "function" ? f(t) : f, t); if (s.shoot && shot === null) shot = t - from; } return { ...s, shot }; };
{ const l = new Live(), r = run(l, good, 0, 2); check("a good page is taken by itself, after a moment", r.shot > 0.6 && r.shot < 1.6, r.shot); }
{ const slow = (f) => { const l = new Live(); for (let t = 0; t < 8; t += 0.7) if (l.see(f(t), t).shoot) return t; return null; }, still = slow(() => good), moving = slow((t) => ({ ...good, page: page(0.02 * t) })); check("a slow device, a look every 0.7 s: taken all the same, but not while moving", still !== null && still < 2.5 && moving === null, `${still} ${moving}`); }
{ const l = new Live({ auto: false }), r = run(l, good, 0, 3); check("Auto off: it waits for the button and says so", r.shot === null && r.what === "ready", r.words); }
for (const [what, f] of Object.entries({ look: { page: null }, cut: { ...good, page: { ...page(), cut: true } }, dark: { ...good, paper: LIVE.paper - 5 }, glare: { ...good, glare: 0.2 }, shadow: { ...good, uneven: 5 }, tilt: { ...good, tilt: 40 }, close: { ...good, long: 1200 }, blank: { ...good, ink: 0 } })) { const l = new Live(), r = run(l, f, 0, 3); check(`tip "${l.words[what]}", no picture`, r.what === what && r.shot === null, r.what); }
{ const l = new Live(), r = run(l, (t) => ({ ...good, page: page(0.02 * Math.sin(12 * t)) }), 0, 3); check("a moving camera takes no picture", r.what === "still" && r.shot === null, r.what); }
{ const l = new Live(), f = { ...good, tilt: 40 }, early = run(l, f, 0, 5), late = run(l, f, 5, 7); check("no picture for ten seconds: the button is mentioned", !/button/.test(early.words) && /button/.test(late.words) && late.shot === null, late.words); }
{ const l = new Live(), r = run(l, { ...good, edge: 0.8 }, 0, 3); check("nor one out of focus", r.what === "still" && r.shot === null); }
{ const l = new Live(); run(l, good, 0, 2); const seen = new Set(); for (let t = 2; t < 6; t += 0.1) seen.add(l.see(Math.round(t * 10) % 20 === 0 ? { page: null } : good, t).what); check("a tip that only flickers by isn't shown", !seen.has("look"), [...seen].join(" ")); }
{
  const l = new Live(); run(l, good, 0, 2); l.taking(); check("while the picture is taken: no second one", run(l, good, 2, 1).shot === null); l.took(faceA, "Page 1 is in", 3);
  let r = run(l, good, 3, 4); check("the same page isn't taken twice", r.shot === null && r.what === "next", r.words); check("first it says that the page is in", l.took(faceA, "Page 1 is in", 7) === undefined && l.see(good, 7.1).words === "Page 1 is in");
  r = run(l, { ...good, page: page(0.004) }, 8, 1); check("nor when the hand shakes a little", r.shot === null); run(l, { page: null }, 9, 0.5); r = run(l, good, 9.5, 3); check("nor when it is seen again", r.shot === null && r.what === "next", r.what); r = run(l, { ...good, face: faceB }, 13, 2); check("the next page is", r.shot !== null, r.shot);
}
{ const l = new Live(), near = faceA.map((v, i) => 0.6 * v + 0.8 * faceB[i]); l.took(faceA, "Page 1 is in", 0); const r = run(l, { ...good, face: near }, 2, 3); check("a page of scales much like the one before, there in an instant: taken too", r.shot !== null, alike(near, faceA).toFixed(2)); }
{ const l = new Live(); run(l, good, 0, 2); l.taking(); l.refused("Blurry. Once more, hold still", 2); check("a picture that wasn't good enough: it says why, and tries again", l.see(good, 2.1).words.startsWith("Blurry") && run(l, good, 2.2, 3).shot !== null); }
{ // an open book: both pages taken, then only one of them in view; and one page taken, then both in view
  const both = (a, b) => { const f = new Float32Array(2 * faceA.length); f.set(a); f.set(b, faceA.length); return { ...good, page: { pages: [quad(0.05, 0.1, 0.5, 0.9), quad(0.5, 0.1, 0.95, 0.9)], score: 0.95, cut: false, size: 0.72, fold: -1 }, face: f }; };
  const l = new Live(); l.took(both(faceA, faceB).face, "Pages 1 and 2 are in", 0); let r = run(l, { ...good, page: page(0.2), face: faceB }, 1, 3); check("one of a book's two pages that are in isn't taken again", r.shot === null && r.what === "next", r.what);
  l.took(faceB, "Page 2 is in", 5); r = run(l, both(faceA, faceB), 6, 3); check("one page is in, then both are seen: taken, and the one that is in is known", r.shot !== null && JSON.stringify(l.twice) === JSON.stringify(quad(0.5, 0.1, 0.95, 0.9)), JSON.stringify(l.twice));
}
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
{ const curved = draw(truth, { bend: 0.02 }), r = realEdges(curved, W, H, off), f = flat(r.corners, r.bow, W, H); const g = cleanLook(cutOut(curved, W, H, r.corners, PW, PH, f && f.lift, f && f.along), PW, PH), row = (x) => { let best = 0, y0 = 0; for (let y = 300; y < 380; y++) { let s = 0; for (let k = 0; k < 5; k++) s += 255 - g[(Math.round(y + k * 8) * PW + x) * 4]; if (s > best) { best = s; y0 = y; } } return y0; }; const ys = [70, 200, 300, 400, 530].map(row); check("a page that bends comes out flat", !!f && Math.max(...ys) - Math.min(...ys) <= 3, ys.join(" "));
  const again = edgesAt(curved, W, H, r.corners), g2 = flat(again.corners, again.bow, W, H); check("made again from its corners (another look): still flat", !!g2 && Math.abs(g2.lift(0.5, 0.5) - f.lift(0.5, 0.5)) < 0.003, g2 && g2.lift(0.5, 0.5).toFixed(4) + " " + f.lift(0.5, 0.5).toFixed(4));
  const moved = edgesAt(photo, W, H, off); check("corners set by hand stay where they were put", moved.corners.every((p, i) => Math.hypot((p.x - off[i].x) * W, (p.y - off[i].y) * H) < 0.0105 * Math.max(W, H)) && moved.bow.every((b) => !b)); }
{ const a = glance(photo, W, H, truth), dark = glance(draw(truth, { light: 0.25 }), W, H, truth); check("a quick look: bright enough or not, shadow, ink", a.paper > 90 && dark.paper < 70 && a.uneven > 1.5 && dark.uneven < 1.3 && a.ink > 0.01 && a.glare === 0, `${a.paper.toFixed(0)} ${dark.paper.toFixed(0)} ${a.uneven.toFixed(2)} ${dark.uneven.toFixed(2)}`); check("the same page looks alike in other light", alike(a.face, dark.face) > LIVE.same, alike(a.face, dark.face).toFixed(2)); }
check("a page's true shape from its corners", Math.abs(proportion(quad(0.1, 0.1, 0.9, 0.9), W, H) - 0.75) < 0.01);

/* ---- upright, sharp, without the thumb ---- */
{ // a page of music as the clean look leaves it: staves with a clef-like sign at their starts, notes that differ
  const w = 800, h = 1100, g = new Uint8Array(w * h).fill(255), box = (x, y, a, b) => { for (let j = y; j < y + b; j++) for (let i = x; i < x + a; i++) g[j * w + i] = 0; }; for (let s = 0; s < 10; s++) { const y = 80 + s * 100; for (let k = 0; k < 5; k++) box(60, y + k * 7, 680, 1); box(60, y, 2, 29); box(70, y - 6, 8, 40); box(66, y + 12, 16, 8); box(84, y + 3, 5, 14); for (let n = 0; n < 14; n++) { const x = 120 + n * 44 + Math.floor(rnd() * 14), v = y + Math.floor(rnd() * 28); box(x, v, 8, 6); box(x + 7, v - 20, 1, 20); } }
  const turn = (p, a, b) => { const q = new Uint8Array(a * b); for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) q[i * b + (b - 1 - j)] = p[j * a + i]; return q; }; let p = g, a = w, b = h; const ways = []; for (let k = 0; k < 4; k++) { ways.push(upright(p, a, b).turn); p = turn(p, a, b); [a, b] = [b, a]; } check("which way up: a page held four ways", ways.join(" ") === "0 3 2 1", ways.join(" ")); check("an empty page isn't turned", upright(new Uint8Array(w * h).fill(255), w, h).turn === 0);
}
{ // ink blurred, then sharpened: closer to what it was
  const w = 240, h = 200, ink1 = (x, y) => (x > 20 && x < 220 && (y - 40) % 12 < 2 && y >= 40 && y < 100) || (x % 40 < 9 && y % 60 > 45 && y % 60 < 53), px = new Uint8ClampedArray(w * h * 4), sharp = Uint8Array.from({ length: w * h }, (_, i) => (ink1(i % w, (i / w) | 0) ? 0 : 255)), s = 2.2, r = 7, k = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * s * s))), sum = k.reduce((x, y) => x + y); const c = (i, n) => Math.max(0, Math.min(n - 1, i)), A = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let i = -r; i <= r; i++) A[y * w + x] += (k[i + r] / sum) * sharp[y * w + c(x + i, w)]; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = 0; for (let i = -r; i <= r; i++) v += (k[i + r] / sum) * A[c(y + i, h) * w + x]; px.fill(v, (y * w + x) * 4, (y * w + x) * 4 + 3); px[(y * w + x) * 4 + 3] = 255; }
  const off = (q) => sharp.reduce((t, v, i) => t + Math.abs(q[i * 4] - v), 0) / (w * h), before = off(px), after = off(sharpen(px, w, h, s, s)); check("a slightly blurred page is made sharp", after < 0.65 * before, `${before.toFixed(1)} -> ${after.toFixed(1)}`);
}
{ // a thumb over the edge and a strip of the desk go, the notes next to them stay
  const w = 1000, h = 1400, px = new Uint8ClampedArray(w * h * 4), set = (x, y, r, g, b) => { const i = (y * w + x) * 4; px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = 255; }, black = (x, y) => x > 80 && x < 920 && ((y - 150) % 130 < 41 && y >= 150 && y < 1250 && (y - 150) % 10 < 2 || ((x * 7 + 31 * ((y / 130) | 0)) % 90 < 12 && (y - 150) % 130 > 12 && (y - 150) % 130 < 22 && y > 150 && y < 1250));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (black(x, y)) set(x, y, 35, 33, 30); else set(x, y, 235, 230, 220); if (((x - 0) / 62) ** 2 + ((y - 700) / 45) ** 2 < 1) set(x, y, 205, 150, 120); if (y > h - 9 && x > 200) set(x, y, 90, 60, 40); }
  const q = cleanLook(px, w, h), lum = (x, y) => q[(y * w + x) * 4 + 1]; let left = 0, lost = 0, n = 0; for (let y = 660; y < 740; y += 4) for (let x = 0; x < 58; x += 4) if (lum(x, y) < 200) left++; for (let x = 220; x < w - 5; x += 10) if (lum(x, h - 4) < 200) left++; for (let y = 160; y < 1240; y += 3) for (let x = 90; x < 910; x += 3) if (black(x, y) && black(x, y + 1) && black(x, y - 1)) { n++; if (lum(x, y) > 128) lost++; } check("a thumb at the edge and a strip of the desk are gone, the notes aren't", left < 8 && lost < 0.01 * n, `${left} left, ${lost} of ${n} lost`);
}

{ const n = photoNumbers(Uint8Array.from({ length: 600 * 800 }, (_, i) => (i % 600 > 200 && i % 600 < 260 && ((i / 600) | 0) > 300 && ((i / 600) | 0) < 306 ? 30 : 240)), 600, 800); check("a title page with hardly any ink isn't called blurry", photoFault(n) === null, String(photoFault(n))); }
{ const n = { wide: [2, 2], ink: 0.7, staves: 10, spacing: 19, lines: 0.3, edge: 0.1, grain: 0.01, uneven: 1.1 }, why = (x, t) => photoFault({ ...n, ...x }, t); // (numbers as the lab's photos had them)
  check("the photo check: good, blurred, too far, too dark, a shadow, slanted", [why({}), why({ edge: 0.3 }), why({ edge: 0.25, spacing: 9 }), why({ spacing: 7.5 }), why({ edge: 0.13, grain: 0.14 }), why({ uneven: 7 }), why({}, 55)].join() === ",blur,far,far,dark,shadow,tilt");
  check("... dark and small is dark, grain without contrast too; a page of text may be a little soft", why({ edge: 0.08, grain: 0.18, spacing: 9 }) === "dark" && why({ wide: null, edge: 1, ink: 0.15, grain: 0.25 }) === "dark" && why({ staves: 0, lines: 0, edge: 0.2 }) === null && why({ staves: 0, lines: 0, edge: 0.4 }) === "blur");
  check("... faint staff lines count against a photo, clear ones for it", why({ edge: 0.2, lines: 0.1 }) === "blur" && why({ edge: 0.2, lines: 0.3 }) === null); }
{ // a page held open: its left side bends down steeply (as the lab's photos of bent pages); the staff lines come out flat
  const w = 1100, h = 1400; for (const [name, sp, ink] of [["", 9, [215, 215]], [", faint and soft lines", 9, [70, 125, 125, 70]], [", thick lines", 16, [215, 215, 215, 215]]]) { const down = (x) => (x < 480 ? 27 * Math.sin((Math.PI / 2) * (1 - x / 480)) ** 2 : 0), g = new Uint8Array(w * h).fill(255); for (let x = 60; x < w - 60; x++) for (let s = 0; s < 8; s++) for (let k = 0; k < 5; k++) ink.forEach((v, j) => { g[Math.round(110 + s * 140 + k * sp + j + down(x)) * w + x] = 255 - v; });
  const s = straighten(g, w, h, true); let most = s ? 0 : 99; for (let x = 80; s && x < w - 80; x += 20) most = Math.max(most, Math.abs(s.shift(x, 700) - down(x)));
  check(`a page that bends strongly comes out flat${name}`, most < 3, `${most.toFixed(1)} px left of 27`); } }
check("a black photo (the lens covered) is too dark", photoFault(photoNumbers(new Uint8Array(600 * 800).fill(6), 600, 800)) === "dark");

/* ---- finding the page in what the network sees ---- */
{ const w = 96, h = 72, m = { w, h, sheet: new Float32Array(w * h).fill(-6), outline: new Float32Array(w * h).fill(-6), fold: new Float32Array(w * h).fill(-6) }; check("nothing there: no page", !pagesIn(m)); }
{ // an open book from x0 to x1 (its fold at f) in a picture 96 wide
  const book = (x0, f, x1) => { const w = 96, h = 72, at = (g) => Float32Array.from({ length: w * h }, (_, i) => (g(i % w, (i / w) | 0) ? 1 : 0)); return pagesIn({ w, h, sheet: at((x, y) => x >= x0 && x < x1 && y >= 8 && y < 64), fold: at((x, y) => x === f && y >= 8 && y < 64) }); }, near = (q, x0, x1) => Math.abs(q[0].x * 96 - x0) < 1.5 && Math.abs(q[1].x * 96 - x1) < 1.5;
  let r = book(6, 47, 90); check("an open book: both pages", r.pages.length === 2 && !r.cut && near(r.pages[0], 6, 47) && near(r.pages[1], 47, 90), JSON.stringify(r));
  r = book(0, 25, 72); check("the camera over one page, a strip of the other in view: that one page, its fold on the left", r.pages.length === 1 && !r.cut && r.fold === 3 && near(r.pages[0], 25, 72), JSON.stringify(r));
  r = book(20, 70, 96); check("... and on the right", r.pages.length === 1 && !r.cut && r.fold === 1 && near(r.pages[0], 20, 70), JSON.stringify(r));
  r = book(0, 42, 90); check("both pages meant, one a little cut off: it says so", r.pages.length === 2 && r.cut, JSON.stringify(r));
}
console.log(bad ? `${bad} failed` : "all passed"); process.exit(bad ? 1 : 0);
