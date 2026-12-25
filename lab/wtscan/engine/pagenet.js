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

// one layer: channels one after another, each w x h; ReLU at the end but for the last layer
function conv({ c, w, h, v }, l, relu = true) {
  const W = Math.ceil(w / l.st), H = Math.ceil(h / l.st), o = new Float32Array(l.out * W * H), n = W * H;
  for (let a = 0; a < l.out; a++) {
    const to = o.subarray(a * n, (a + 1) * n); to.fill(l.bias[a]);
    if (l.k === 1) for (let b = 0; b < c; b++) { const f = l.w[a * c + b], from = v.subarray(b * n, (b + 1) * n); if (f) for (let i = 0; i < n; i++) to[i] += f * from[i]; }
    else for (let b = 0, inn = c / l.groups; b < inn; b++) {
      const from = l.groups > 1 ? a : b;
      for (let ky = 0; ky < 3; ky++) for (let kx = 0; kx < 3; kx++) {
        const f = l.w[(a * inn + b) * 9 + ky * 3 + kx], dy = (ky - 1) * l.dil, dx = (kx - 1) * l.dil, x0 = Math.max(0, Math.ceil(-dx / l.st)), x1 = Math.min(W, Math.floor((w - 1 - dx) / l.st) + 1);
        for (let y = 0; y < H; y++) { const sy = y * l.st + dy; if (sy < 0 || sy >= h) continue; const s = from * w * h + sy * w + dx, t = y * W; if (l.st === 1) for (let x = x0; x < x1; x++) to[t + x] += f * v[s + x]; else for (let x = x0; x < x1; x++) to[t + x] += f * v[s + 2 * x]; }
      }
    }
    if (relu) for (let i = 0; i < n; i++) if (to[i] < 0) to[i] = 0;
  }
  return { c: l.out, w: W, h: H, v: o };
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
