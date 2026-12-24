// Cleaner pages for Audiveris: every page of a PDF is drawn at 300 dpi in shades of gray (pdftoppm), straightened
// when the scan is curved (a bound book on a scanner or a phone photo: staff lines that bend across the page confuse
// Audiveris), its paper made white and its ink black-ish (faint scans, gray paper), and the pages are put back into a
// new PDF; pencil markings are taken out (removePencil: on the owner's Henle, following on a practice memo went from 47%
// to 58% of moments on the right bars). The straightening is the app's own (layout.js, a copy of engine/layout.js kept in step by the tests).
//
//   node clean.mjs IN.pdf OUT.pdf      (or: import { cleanPdf } from "./clean.mjs")
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import zlib from "node:zlib";
import { straighten } from "./layout.js";

const run = (cmd, args) => new Promise((res, rej) => execFile(cmd, args, { maxBuffer: 1 << 26 }, (e, out, err) => (e ? rej(new Error(`${cmd}: ${err || e.message}`)) : res(out))));

function readPgm(buf) {
  let pos = 0;
  const tok = () => {
    while (buf[pos] === 35 || /\s/.test(String.fromCharCode(buf[pos]))) { if (buf[pos] === 35) while (buf[pos] !== 10) pos++; pos++; }
    let s = "";
    while (!/\s/.test(String.fromCharCode(buf[pos]))) s += String.fromCharCode(buf[pos++]);
    return s;
  };
  if (tok() !== "P5") throw new Error("not a PGM");
  const w = +tok(), h = +tok(), max = +tok();
  pos++;
  if (max !== 255) throw new Error("16-bit PGM");
  return { w, h, gray: new Uint8Array(buf.buffer, buf.byteOffset + pos, w * h) };
}

// smaller copy (box average), for measuring the curve at the size the app's layout code is tuned for
function shrink(img, W) {
  const s = img.w / W, H = Math.round(img.h / s);
  const out = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    const y0 = Math.floor(y * s), y1 = Math.max(y0 + 1, Math.floor((y + 1) * s));
    for (let x = 0; x < W; x++) {
      const x0 = Math.floor(x * s), x1 = Math.max(x0 + 1, Math.floor((x + 1) * s));
      let sum = 0, n = 0;
      for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { sum += img.gray[yy * img.w + xx]; n++; }
      out[y * W + x] = sum / n;
    }
  }
  return { w: W, h: H, gray: out, scale: s };
}

// paper white, ink dark: stretch the levels between the ink and the paper (from the page's own brightness spread)
function levels(gray, w) {
  const hist = new Uint32Array(256);
  for (let i = 0; i < gray.length; i++) hist[gray[i]]++;
  const at = (q) => { let acc = 0; for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= q * gray.length) return v; } return 255; };
  // The darkest 1% of a page is ink, but for a last page with a line or two: there it was the shadow of the binding, made so
  // dark and grainy that Audiveris refused the page. So at most the darkest 30% of the print: what is darker than the paper
  // 12 pixels above or below it (a shadow or a black edge isn't).
  let print = 0;
  for (let i = 12 * w; i < gray.length - 12 * w; i++) if (gray[i] < Math.max(gray[i - 12 * w], gray[i + 12 * w]) - 35) print++;
  const paper = at(0.5), ink = Math.min(at(Math.min(0.01, (0.3 * print) / gray.length)), paper - 40);
  if (paper - ink < 40) return gray;
  const lut = new Uint8Array(256);
  for (let v = 0; v < 256; v++) lut[v] = Math.max(0, Math.min(255, Math.round(((v - ink) / (paper - ink)) * 255)));
  for (let i = 0; i < gray.length; i++) gray[i] = lut[gray[i]];
  return gray;
}

// pure black and white at the threshold between ink and paper (Otsu's method on the page's brightness histogram)
function binarize(gray) {
  const hist = new Float64Array(256);
  for (let i = 0; i < gray.length; i++) hist[gray[i]]++;
  let sum = 0;
  for (let v = 0; v < 256; v++) sum += v * hist[v];
  let wB = 0, sumB = 0, best = 0, t = 128;
  for (let v = 0; v < 256; v++) {
    wB += hist[v];
    if (!wB) continue;
    const wF = gray.length - wB;
    if (!wF) break;
    sumB += v * hist[v];
    const mB = sumB / wB, mF = (sum - sumB) / wF, between = wB * wF * (mB - mF) ** 2;
    if (between > best) { best = between; t = v; }
  }
  for (let i = 0; i < gray.length; i++) gray[i] = gray[i] <= t ? 0 : 255;
  return gray;
}

// how many lines a wide mark has one above the other (its middle count at five places): a staff five or more, a pencil arc
// or the gray edge of a scan one or two
function linesOf(pix, x0, cw, w) {
  const cols = new Map([1, 3, 5, 7, 9].map((k) => [x0 + Math.round((k * cw) / 10), []]));
  for (const i of pix) cols.get(i % w)?.push((i / w) | 0);
  return [...cols.values()].map((ys) => ys.sort((a, b) => a - b).filter((y, k) => !k || y > ys[k - 1] + 1).length).sort((a, b) => a - b)[2];
}
// the gray value a tenth of these pixels are darker than (0: print as black as it gets)
function darkest(gray, pix) {
  const hist = new Uint32Array(256);
  for (const i of pix) hist[gray[i]]++;
  let v = 0;
  for (let n = hist[0]; n < 0.1 * pix.length; n += hist[++v]);
  return v;
}

// Pencil markings (fingerings, words written in): on a cleaned page printed ink reaches near-black in its middle,
// pencil never does (its darkest parts stay mid-gray). Every connected mark that never gets that dark is taken out.
// A pencil line that crosses printed ink joins it and stays (only the parts away from the print go).
// Print too thin to get near-black on a scan is kept (until version 13 it went too: triplet and sextuplet numbers, dots,
// ledger lines, bar numbers, and the dashes of 8va lines, so that the notes under them were read an octave low): small
// marks, up to 1.7 staff spaces, a tenth of whose ink is darker than most pencil (dim), and thin level lines, 70% of whose
// ink lies in one narrow band. Handwriting is bigger and slanted, dust and paper noise are fainter.
export function removePencil(gray, w, h, { mark = 230, core = 40, minCore = 0.02, faint = 150, dim = 125, spacing = staffSpacing(gray, w, h) } = {}) {
  const small = 1.7 * spacing;
  const label = new Int32Array(w * h).fill(-1);
  const stack = new Int32Array(w * h);
  let removed = 0;
  const pix = [], pale = [], staves = [];
  for (let start = 0; start < w * h; start++) {
    if (label[start] !== -1 || gray[start] >= mark) continue;
    let sp = 0, cores = 0, seen = 0, dims = 0, x0 = w, x1 = 0, y0 = h, y1 = 0;
    pix.length = 0;
    stack[sp++] = start;
    label[start] = 1;
    while (sp) {
      const i = stack[--sp];
      pix.push(i);
      if (gray[i] < core) cores++;
      if (gray[i] < faint) seen++;
      if (gray[i] < dim) dims++;
      const x = i % w, y = (i - x) / w;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= w) continue;
          const j = yy * w + xx;
          if (label[j] === -1 && gray[j] < mark) { label[j] = 1; stack[sp++] = j; }
        }
      }
    }
    const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
    if (cw >= 0.3 * w && ch >= 3.5 * spacing && linesOf(pix, x0, cw, w) >= 5) staves.push({ y0, y1, ink: darkest(gray, pix) });
    let print = cores >= Math.max(3, minCore * pix.length) || (dims >= Math.max(3, 0.1 * pix.length) && cw <= small && ch <= small);
    if (!print && cw >= 0.6 * small && cw >= 3 * ch && seen >= 0.15 * cw) {
      const band = Math.round(0.3 * small + 0.02 * cw), rows = new Uint32Array(ch + 1); // ink in the rows above each row
      for (const i of pix) rows[((i / w) | 0) - y0 + 1]++;
      for (let y = 1; y <= ch; y++) rows[y] += rows[y - 1];
      for (let y = 0; y < ch && !print; y++) print = rows[Math.min(ch, y + band)] - rows[y] >= 0.7 * pix.length;
    }
    if (!print) pale.push({ pix: Int32Array.from(pix), y: (y0 + y1) / 2, small: cw <= small && ch <= small });
  }
  // Where the print itself is pale (a system in gray on a page of a scan in two inks: whole systems went), a mark is
  // judged against the ink of the staves beside it (a little gray, as on most scans, changes nothing: only words, accents
  // and pencil would come back)
  for (const { pix, y, small: tiny } of pale) {
    const far = (s) => Math.max(0, s.y0 - y, y - s.y1), near = staves.reduce((a, s) => (!a || far(s) < far(a) ? s : a), null), ink = near ? near.ink : 0;
    let cores = 0, dims = 0;
    for (const i of pix) { if (gray[i] < Math.max(core, ink + 20)) cores++; if (gray[i] < Math.max(dim, ink + 60)) dims++; }
    if (cores >= Math.max(3, minCore * pix.length) || (tiny && dims >= Math.max(3, 0.1 * pix.length))) continue;
    for (const i of pix) gray[i] = 255;
    removed += pix.length;
  }
  return removed;
}

export function cleanPage(img, { straight = true, contrast = true, bw = false, pencil = true } = {}) {
  const even = evenLight(img.gray, img.w, img.h);
  if (even) img = { ...img, gray: sharper(even, img.w, img.h) };
  let gray = img.gray;
  let curved = 0;
  if (straight) {
    const small = shrink(img, 1100);
    const s = straighten(small.gray, small.w, small.h);
    if (s) {
      curved = s.most * small.scale;
      const out = new Uint8Array(img.w * img.h).fill(255);
      const k = small.scale;
      for (let x = 0; x < img.w; x++) {
        const xs = x / k;
        for (let y = 0; y < img.h; y++) {
          const ys = y + s.shift(xs, y / k) * k, y0 = Math.floor(ys), f = ys - y0;
          if (y0 < 0 || y0 + 1 >= img.h) continue;
          out[y * img.w + x] = (1 - f) * gray[y0 * img.w + x] + f * gray[(y0 + 1) * img.w + x];
        }
      }
      gray = out;
    }
  }
  if (contrast) gray = levels(gray === img.gray ? Uint8Array.from(gray) : gray, img.w);
  if (pencil && contrast) removePencil(gray, img.w, img.h);
  if (bw) gray = binarize(gray === img.gray ? Uint8Array.from(gray) : gray);
  return { w: img.w, h: img.h, gray, curved, even: !!even, dpi: img.dpi };
}

// A photographed page is lit from one side, with the shadow of a hand or the phone, and lies on a desk: the paper's brightness
// (the 80% brightest of each block, smoothed) is evened out, and a dark desk goes white with it. A scan's paper is even: null then.
export function evenLight(gray, w, h, { uneven = 1.2 } = {}) {
  const B = Math.max(16, Math.round(w / 40)), bw = Math.ceil(w / B), bh = Math.ceil(h / B), paper = new Float32Array(bw * bh);
  for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) {
    const hist = new Uint32Array(256); let n = 0;
    for (let y = j * B; y < Math.min(h, (j + 1) * B); y += 2) for (let x = i * B; x < Math.min(w, (i + 1) * B); x += 2) { hist[gray[y * w + x]]++; n++; }
    let v = 255; for (let acc = 0; v > 0 && acc < 0.2 * n; v--) acc += hist[v];
    paper[j * bw + i] = Math.max(1, v);
  }
  // (a block full of ink is darker than its neighbors: the median of 3 x 3, then an average)
  const near = (p, i, j) => { const l = []; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) l.push(p[Math.min(bh - 1, Math.max(0, j + b)) * bw + Math.min(bw - 1, Math.max(0, i + a))]); return l; };
  const med = paper.map((_, k) => near(paper, k % bw, (k / bw) | 0).sort((a, b) => a - b)[4]), P = med.map((_, k) => near(med, k % bw, (k / bw) | 0).reduce((a, b) => a + b) / 9);
  const inner = []; for (let j = Math.floor(bh * 0.15); j < bh * 0.85; j++) for (let i = Math.floor(bw * 0.15); i < bw * 0.85; i++) inner.push(P[j * bw + i]);
  inner.sort((a, b) => a - b); if (inner[Math.floor(0.95 * inner.length)] < uneven * inner[Math.floor(0.05 * inner.length)]) return null;
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) { const fy = Math.max(0, Math.min(bh - 1.001, (y + 0.5) / B - 0.5)), j = fy | 0, v = fy - j; for (let x = 0; x < w; x++) { const fx = Math.max(0, Math.min(bw - 1.001, (x + 0.5) / B - 0.5)), i = fx | 0, u = fx - i, k = j * bw + i; out[y * w + x] = Math.min(255, (gray[y * w + x] * 245) / ((1 - v) * ((1 - u) * P[k] + u * P[k + 1]) + v * ((1 - u) * P[k + bw] + u * P[k + bw + 1]))); } }
  return out;
}

// A phone's picture is a little soft, and its staff lines turn gray: what differs from the surroundings (a blur of about 2
// pixels, two box averages of 5) is made to differ more
export function sharper(gray, w, h, amount = 1.5) {
  const box = (src, step, n, m, next) => { const out = new Float32Array(w * h); for (let l = 0; l < m; l++) { const o = l * next; let s = 0; const at = (k) => src[o + Math.max(0, Math.min(n - 1, k)) * step]; for (let k = -2; k <= 2; k++) s += at(k); for (let k = 0; k < n; k++) { out[o + k * step] = s / 5; s += at(k + 3) - at(k - 2); } } return out; };
  let b = gray; for (let i = 0; i < 2; i++) b = box(box(b, 1, w, h, w), w, h, w, 1);
  return Uint8Array.from(gray, (v, i) => Math.max(0, Math.min(255, v + amount * (v - b[i]))));
}

// The staff spacing of a page in pixels: the most common sum of a black run and the white run below it, down the
// columns (Audiveris measures it the same way). Not meaningful on a page without staves.
export function staffSpacing(gray, w, h) {
  const combo = new Uint32Array(256);
  for (let x = 0; x < w; x += 3) {
    let y = 0;
    while (y < h && gray[y * w + x] >= 128) y++;
    while (y < h) {
      let b = 0, wh = 0;
      while (y < h && gray[y * w + x] < 128) { b++; y++; }
      while (y < h && gray[y * w + x] >= 128) { wh++; y++; }
      if (y < h && b + wh < 256) combo[b + wh]++;
    }
  }
  let best = 4;
  for (let v = 4; v < 256; v++) if (combo[v] > combo[best]) best = v;
  return best;
}

// How much to scale a page drawn at 300 dpi so that Audiveris can read it: staff lines too close together (a small
// page, or a scan shrunk to fit one: Audiveris gives up under 11 pixels between lines) are drawn bigger, to about 20
// pixels; a page too big for Audiveris (over 20 million pixels) is drawn smaller. 1 for most pages.
export function pageScale(spacing, w, h, { minSpacing = 13, target = 20, maxPixels = 19.5e6 } = {}) {
  let f = spacing < minSpacing ? target / Math.max(4, spacing) : 1;
  f = Math.min(f, Math.sqrt(maxPixels / (w * h)));
  return Math.abs(f - 1) < 0.05 ? 1 : f;
}

// A PDF of grayscale pages (one image each, Flate-compressed), sized so that Audiveris, which draws every PDF page at
// 300 dpi, gets each page's pixels one for one
function writePdf(pages) {
  const objs = [];
  const add = (body) => { objs.push(body); return objs.length; };
  const catalog = add(null), tree = add(null);
  const kids = [];
  for (const p of pages) {
    const data = zlib.deflateSync(Buffer.from(p.gray.buffer, p.gray.byteOffset, p.gray.length), { level: 6 });
    const img = add(Buffer.concat([Buffer.from(`<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length ${data.length} >>\nstream\n`), data, Buffer.from("\nendstream")]));
    const W = (p.w * 72) / 300, H = (p.h * 72) / 300;
    const content = Buffer.from(`q ${W.toFixed(2)} 0 0 ${H.toFixed(2)} 0 0 cm /Im0 Do Q`);
    const c = add(Buffer.concat([Buffer.from(`<< /Length ${content.length} >>\nstream\n`), content, Buffer.from("\nendstream")]));
    kids.push(add(Buffer.from(`<< /Type /Page /Parent ${tree} 0 R /MediaBox [0 0 ${W.toFixed(2)} ${H.toFixed(2)}] /Resources << /XObject << /Im0 ${img} 0 R >> >> /Contents ${c} 0 R >>`)));
  }
  objs[catalog - 1] = Buffer.from(`<< /Type /Catalog /Pages ${tree} 0 R >>`);
  objs[tree - 1] = Buffer.from(`<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(" ")}] /Count ${kids.length} >>`);
  const parts = [Buffer.from("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n", "latin1")];
  const offsets = [];
  let at = parts[0].length;
  objs.forEach((body, i) => {
    offsets.push(at);
    const b = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`), body, Buffer.from("\nendobj\n")]);
    parts.push(b);
    at += b.length;
  });
  const xref = [`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`, ...offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`)].join("");
  parts.push(Buffer.from(`${xref}trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${at}\n%%EOF\n`));
  return Buffer.concat(parts);
}

// IN.pdf -> OUT.pdf, cleaned; returns { pages, curved: [pixels of curve per page] }
export async function cleanPdf(inFile, outFile, opts = {}) {
  const dir = await fs.mkdtemp(path.join(opts.tmp || os.tmpdir(), "clean-"));
  try {
    const dpi = opts.dpi || 300;
    await run(opts.pdftoppm || "pdftoppm", ["-r", String(dpi), "-gray", inFile, path.join(dir, "p")]);
    const files = (await fs.readdir(dir)).filter((f) => f.endsWith(".pgm")).sort();
    const pages = [], curved = [];
    const scaled = [];
    for (const [i, f] of files.entries()) {
      let img = { ...readPgm(await fs.readFile(path.join(dir, f))), dpi };
      await fs.rm(path.join(dir, f));
      // a page Audiveris couldn't read at this size is drawn again at a size it can
      const k = opts.rescale === false ? 1 : pageScale(staffSpacing(img.gray, img.w, img.h), img.w, img.h);
      if (k !== 1) {
        const r = Math.round(dpi * k);
        await run(opts.pdftoppm || "pdftoppm", ["-r", String(r), "-gray", "-f", String(i + 1), "-l", String(i + 1), inFile, path.join(dir, "s")]);
        const sf = (await fs.readdir(dir)).find((x) => x.startsWith("s") && x.endsWith(".pgm"));
        img = { ...readPgm(await fs.readFile(path.join(dir, sf))), dpi: r };
        await fs.rm(path.join(dir, sf));
        scaled.push({ page: i + 1, dpi: r });
      }
      const c = cleanPage(img, opts);
      curved.push(Math.round(c.curved));
      pages.push(c);
    }
    await fs.writeFile(outFile, writePdf(pages));
    return { pages: pages.length, curved, scaled };
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [a, b, ...flags] = process.argv.slice(2);
  const dpiFlag = flags.find((f) => f.startsWith("--dpi="));
  cleanPdf(a, b, { straight: !flags.includes("--no-straight"), contrast: !flags.includes("--no-contrast"), bw: flags.includes("--bw"), pencil: !flags.includes("--no-pencil"), rescale: !flags.includes("--no-rescale"), dpi: dpiFlag ? +dpiFlag.slice(6) : 300 }).then((r) => console.log(JSON.stringify(r)));
}
