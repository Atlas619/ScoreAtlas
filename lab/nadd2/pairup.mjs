// the notes read and the true notes of a bar paired up, pitch by pitch: in order, each true note once, the least time apart. Map: read note -> true note
export function pairUp(read, truth, scale = 1) {
  const out = new Map(), by = (l) => { const m = new Map(); for (const n of l) { if (!m.has(n.midi)) m.set(n.midi, []); m.get(n.midi).push(n); } for (const x of m.values()) x.sort((a, b) => a.start - b.start); return m; };
  const A = by(read), B = by(truth), miss = 10;
  for (const [p, a] of A) {
    const b = B.get(p); if (!b) continue;
    const n = a.length, k = b.length, d = (i, j) => Math.abs(a[i - 1].start - b[j - 1].start * scale), c = Array.from({ length: n + 1 }, () => new Float64Array(k + 1));
    for (let i = 0; i <= n; i++) for (let j = 0; j <= k; j++) c[i][j] = !i || !j ? (i + j) * miss : Math.min(c[i - 1][j - 1] + d(i, j), c[i - 1][j] + miss, c[i][j - 1] + miss);
    let i = n, j = k;
    while (i && j) { if (c[i][j] === c[i - 1][j - 1] + d(i, j)) { out.set(a[i - 1], b[j - 1]); i--; j--; } else if (c[i][j] === c[i - 1][j] + miss) i--; else j--; }
  }
  return out;
}
