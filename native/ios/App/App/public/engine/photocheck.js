// Is this photo of a page good enough to read? Measured on the page alone, straightened, in shades of gray (docs/scanner.md).
// photoNumbers: what matters to the reader, each relative to the page's own staff lines, so that the size of the photo doesn't count:
//   spacing: pixels between two staff lines · edge: how wide the step from paper to ink is, in spacings (blur, movement, too far away)
//   lines: how dark the staff lines are between their gaps (0-1) · grain: the paper's noise (a dark room) · uneven: brightest paper / darkest (a shadow) · bright: the paper (0-255)
export function photoNumbers(gray, w, h) {
  const { dark, ink, uneven, bright, q } = shades(gray, w, h);
  // grain: neighbors two pixels apart, both paper
  const g = []; for (let y = 3; y < h - 3; y += 11) for (let x = 3; x < w - 3; x += 11) { const a = dark(x, y), b = dark(x + 2, y); if (Math.abs(a) < 0.35 && Math.abs(b) < 0.35) g.push(Math.abs(a - b)); }
  g.sort((a, b) => a - b); const grain = q(g, 0.5);
  const wide = edgeWidth(dark, w, h);
  // staff lines: in strips of the page, five dark rows with four light gaps between them; the spacing that fits most strips
  const S = 24, sw = Math.floor(w / S), rows = []; for (let s = 1; s < S - 1; s++) { const r = new Float32Array(h); for (let y = 0; y < h; y++) { let t = 0; for (let x = s * sw; x < (s + 1) * sw; x += 3) t += dark(x, y); r[y] = t / Math.ceil(sw / 3); } rows.push(r); }
  const peaks = (d) => { const out = []; for (const r of rows) { const D = new Float32Array(h); for (let y = 0; Math.round(y + 4 * d) < h; y++) { let on = 1, off = 0; for (let k = 0; k < 5 && on > 0.04; k++) on = Math.min(on, r[Math.round(y + k * d)]); if (on <= 0.04) continue; for (let k = 0; k < 4; k++) off = Math.max(off, r[Math.round(y + (k + 0.5) * d)]); D[y] = on - off; }
    for (let y = 0; y < h; y++) { if (D[y] <= 0.04) continue; let top = true; for (let k = Math.max(0, y - Math.round(3 * d)); k < Math.min(h, y + 3 * d); k++) if (D[k] > D[y] || (D[k] === D[y] && k < y)) { top = false; break; } if (top) out.push(D[y]); } } return out.sort((a, b) => a - b); };
  let best = { sum: 0, d: 0, p: [] }; for (let d = h / 260; d < h / 80; d *= 1.02) { const p = peaks(d), sum = p.reduce((a, b) => a + b, 0); if (sum > best.sum) best = { sum, d, p }; }
  const d = best.d || h / 150;
  return { spacing: d, staves: best.p.length / rows.length, lines: best.p.length ? q(best.p, 0.5) : 0, edge: wide ? Math.max(...wide) / d : 1, wide, grain, uneven, ink, bright };
}

// paper and ink by blocks (a shadow changes both): dark(x, y) is 0 on paper and 1 on black ink
function shades(gray, w, h) {
  const B = Math.max(16, Math.round(w / 40)), bw = Math.floor(w / B), bh = Math.floor(h / B), paper = new Float32Array(bw * bh), all = new Uint32Array(256);
  for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) {
    const hist = new Uint32Array(256); let n = 0;
    for (let y = j * B; y < (j + 1) * B; y += 2) for (let x = i * B; x < (i + 1) * B; x += 2) { hist[gray[y * w + x]]++; n++; }
    let v = 255; for (let acc = 0; v > 0 && acc < 0.3 * n; v--) acc += hist[v];
    paper[j * bw + i] = Math.max(8, v);
  }
  const at = (x, y) => paper[Math.min(bh - 1, (y / B) | 0) * bw + Math.min(bw - 1, (x / B) | 0)];
  const inner = []; for (let j = Math.ceil(bh * 0.08); j < bh * 0.92; j++) for (let i = Math.ceil(bw * 0.08); i < bw * 0.92; i++) inner.push(paper[j * bw + i]);
  inner.sort((a, b) => a - b); const q = (l, p) => l[Math.min(l.length - 1, Math.floor(p * l.length))];
  const uneven = q(inner, 0.95) / q(inner, 0.05), bright = q(inner, 0.5);
  // darkness of a pixel against its paper (0 paper, 1 black); the darkest 1% of the page is ink
  let n = 0; for (let y = 1; y < h; y += 5) for (let x = 1; x < w; x += 5) { all[Math.max(0, Math.min(255, Math.round(255 * (1 - gray[y * w + x] / at(x, y)))))]++; n++; }
  let v = 255; for (let acc = 0; v > 0 && acc < 0.01 * n; v--) acc += all[v];
  const ink = Math.max(0.1, v / 255), dark = (x, y) => (1 - gray[y * w + x] / at(x, y)) / ink;
  return { dark, ink, uneven, bright, q };
}

// how many pixels the step from paper to ink takes, from a quarter to three quarters dark, down the columns and along the rows; [along the rows, down the columns] (movement blurs one way only); null: too little ink to tell
function edgeWidth(dark, w, h) {
  const widths = (N, M, val) => { const out = []; for (let k = 5; k < M; k += 9) for (let i = 1, from = -1; i < N; i++) { const a = val(i - 1, k), b = val(i, k); if (a < 0.25 && b >= 0.25) from = i - 1 + (0.25 - a) / (b - a); if (b < a - 0.08 && b < 0.75) from = -1; if (from >= 0 && a < 0.75 && b >= 0.75) { out.push(i - 1 + (0.75 - a) / (b - a) - from); from = -1; } } return out.sort((a, b) => a - b); };
  const ev = widths(h, w, (y, x) => dark(x, y)), eh = widths(w, h, (x, y) => dark(x, y));
  return ev.length > 50 && eh.length > 50 ? [eh[eh.length >> 1], ev[ev.length >> 1]] : null;
}
// the same for a piece of a camera picture; null where there is hardly any ink
export function blur(gray, w, h) { const s = shades(gray, w, h); const e = s.ink > 0.2 && edgeWidth(s.dark, w, h); return e ? Math.max(...e) : null; }

// Why a page can't be read from its photo, or null: fitted on how well the notes were read (docs/scanner.md)
// soft: soft edges and grain, less the staff lines that are still clear (420 photos of 20 pieces, tried on 546 of 26: refuses 4 of 100 that read well, lets through 5 of 100 that read badly)
export const LIMITS = { soft: 0.17, text: 0.36, dark: 0.2, black: 40, shadow: 6, far: 8, tilt: 50 }; // (text: a page without staves; black: a covered lens, a photo that broke off)
export function photoFault(n, tilt = 0, c = LIMITS) {
  const music = n.staves > 0.5;
  if (n.grain > c.dark || n.bright < c.black) return "dark";
  if (n.wide && n.ink > 0.2 && (music ? n.edge + n.grain - 0.2 * Math.min(n.lines, 0.4) > c.soft : n.edge > c.text)) return n.grain > n.edge / 2 ? "dark" : music && n.spacing < c.far * 1.4 ? "far" : "blur";
  if (n.uneven > c.shadow) return "shadow";
  if (music && n.spacing < c.far) return "far";
  return tilt > c.tilt ? "tilt" : null;
}
