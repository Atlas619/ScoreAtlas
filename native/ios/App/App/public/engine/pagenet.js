// The page finder's small network (docs/scanner.md; 104,000 numbers, trained by the lab on made-up scenes: printed music on tables,
// pianos, stands, in rooms), in plain JavaScript. In: a picture 192 x 144 (or turned; any multiple of 16), out, at half that size:
// how surely each spot belongs to the sheet, to its outline, and to the fold of an open book.
export function openNet(buf) {
  const n = new DataView(buf).getUint32(0, true), layers = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))); let at = 4 + n;
  return layers.map(([out, inn, k, st, dil, groups]) => {
    const scale = new Float32Array(buf, at, out), bias = new Float32Array(buf, at + 4 * out, out), size = out * inn * k * k, q = new Int8Array(buf, at + 8 * out, size), w = new Float32Array(size);
    for (let i = 0, each = size / out; i < size; i++) w[i] = q[i] * scale[(i / each) | 0];
    at += 8 * out + size + ((4 - (size % 4)) % 4); return { out, k, st, dil, groups, w, bias };
  });
}

// one layer: channels one after another, each w x h; ReLU at the end but for the last layer. Several numbers in one pass, and no
// subarray: that made Safari's engine 12 times slower (a look 292 ms instead of 24; Chrome's 52 and 32)
function conv({ c, w, h, v }, l, relu = true) {
  const W = Math.ceil(w / l.st), H = Math.ceil(h / l.st), n = W * H, o = new Float32Array(l.out * n), each = c / l.groups;
  for (let a = 0; a < l.out; a++) {
    const to = a * n; for (let i = to; i < to + n; i++) o[i] = l.bias[a];
    if (l.k === 1) mix(o, to, n, v, l.w, a * c, c); else for (let b = 0; b < each; b++) around(o, to, W, H, v, (l.groups > 1 ? a : b) * w * h, w, h, l.w, (a * each + b) * 9, l.st, l.dil);
    if (relu) for (let i = to; i < to + n; i++) if (o[i] < 0) o[i] = 0;
  }
  return { c: l.out, w: W, h: H, v: o };
}
// 1 x 1: all channels, four at a time (their number is a multiple of four)
function mix(o, to, n, v, f, k, c) {
  for (let b = 0; b < c; b += 4) { const f0 = f[k + b], f1 = f[k + b + 1], f2 = f[k + b + 2], f3 = f[k + b + 3], s0 = b * n, s1 = s0 + n, s2 = s1 + n, s3 = s2 + n; for (let i = 0; i < n; i++) o[to + i] += f0 * v[s0 + i] + f1 * v[s1 + i] + f2 * v[s2 + i] + f3 * v[s3 + i]; }
}
// 3 x 3 of one channel: a row's three at a time; beside the picture there is nothing
function around(o, to, W, H, v, from, w, h, f, k, st, dil) {
  const first = Math.ceil(dil / st), last = Math.max(first, Math.min(W, Math.floor((w - 1 - dil) / st) + 1));
  for (let r = 0; r < 3; r++) for (let y = 0; y < H; y++) {
    const sy = y * st + (r - 1) * dil; if (sy < 0 || sy >= h) continue; const f0 = f[k + 3 * r], f1 = f[k + 3 * r + 1], f2 = f[k + 3 * r + 2], s = from + sy * w, t = to + y * W;
    for (let x = first, q = s + first * st; x < last; x++, q += st) o[t + x] += f0 * v[q - dil] + f1 * v[q] + f2 * v[q + dil];
    for (let x = 0; x < W; x = x === first - 1 ? last : x + 1) { const q = x * st; o[t + x] += (q >= dil ? f0 * v[s + q - dil] : 0) + f1 * v[s + q] + (q + dil < w ? f2 * v[s + q + dil] : 0); }
  }
}
const add = (a, b) => { for (let i = 0; i < a.v.length; i++) a.v[i] += b.v[i]; return a; };
function double(a, to) { const v = new Float32Array(a.c * to.w * to.h); for (let c = 0, i = 0; c < a.c; c++) for (let y = 0; y < to.h; y++) { const s = (c * a.h + (y >> 1)) * a.w; for (let x = 0; x < to.w; x++) v[i++] = a.v[s + (x >> 1)]; } return { c: a.c, w: to.w, h: to.h, v }; }

// rgb: Float32Array, red, then green, then blue, each w x h, 0-1. Returns { w, h, sheet, outline, fold }, each 0-1
export function runNet(net, rgb, w, h) {
  let i = 0; const next = (x, relu) => conv(x, net[i++], relu), block = (x) => { const y = next(next(x)); return y.c === x.c && y.w === x.w ? add(y, x) : y; }, blocks = (x, n) => { for (let k = 0; k < n; k++) x = block(x); return x; };
  const a = next({ c: 3, w, h, v: rgb.map((v) => v - 0.5) }), b = blocks(a, 2), d = blocks(b, 3), e = blocks(d, 4); let y = blocks(e, 4);
  for (const skip of [e, d, b, a]) y = block(add(double(next(y), skip), skip));
  y = next(y, false); const n = y.w * y.h, part = (k) => y.v.subarray(k * n, (k + 1) * n).map((v) => 1 / (1 + Math.exp(-v))); return { w: y.w, h: y.h, sheet: part(0), outline: part(1), fold: part(2) };
}
