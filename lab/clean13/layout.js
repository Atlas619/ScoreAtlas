
const DARK = 200; // a pixel counts as ink below this brightness (thin lines are often gray once scanned)

function staffLines(gray, w, h) {
  const rows = new Float64Array(h);
  for (let y = 0; y < h; y++) {
    let ink = 0;
    const o = y * w;
    for (let x = 0; x < w; x++) ink += 255 - gray[o + x];
    rows[y] = ink / 255;
  }
  const lines = [];
  const limit = 0.12 * w; // short last systems have short staff lines
  for (let y = 1; y < h - 1; y++) {
    if (rows[y] < rows[y - 1] || rows[y] < rows[y + 1]) continue;
    const a = rows[y - 1], b = rows[y], c = rows[y + 1];
    if (b + Math.max(a, c) < limit) continue; // a thin line may be shared between two rows of pixels
    const center = y + (c - a) / (2 * Math.max(1e-6, 2 * b - a - c)) * 0.5;
    const line = { y: center, ink: b + Math.max(a, c) };
    if (lines.length && center - lines[lines.length - 1].y < 2) {
      if (line.ink > lines[lines.length - 1].ink) lines[lines.length - 1] = line; // keep the stronger of two close peaks
      continue;
    }
    lines.push(line);
  }
  return lines;
}

function staves(lines) {
  const ys = lines.map((l) => l.y);
  const spacings = new Set();
  for (let i = 0; i + 1 < ys.length; i++) for (let j = i + 1; j < Math.min(ys.length, i + 3); j++) {
    const d = Math.round(ys[j] - ys[i]);
    if (d >= 4 && d <= 40) spacings.add(d);
  }
  const near = (y, tol) => {
    let best = -1, bd = tol;
    for (let n = 0; n < ys.length; n++) { const d = Math.abs(ys[n] - y); if (d <= bd) { bd = d; best = n; } }
    return best;
  };
  const candidates = [];
  for (const sp of spacings) {
    for (let i = 0; i < ys.length; i++) {
      for (let at = 0; at < 2; at++) {
        const top = ys[i] - at * sp;
        let missing = 0, ink = 0;
        const found = [];
        for (let k = 0; k <= 4; k++) {
          const j = k === at ? i : near(top + k * sp, 0.22 * sp);
          if (j < 0) { missing++; continue; }
          ink += lines[j].ink;
          found[k] = ys[j];
        }
        if (missing > 1) continue;
        const t = found[0] !== undefined ? found[0] : top, b = found[4] !== undefined ? found[4] : top + 4 * sp;
        candidates.push({ top: t, bottom: b, space: (b - t) / 4, score: ink * (missing ? 0.7 : 1) });
      }
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  const kept = [];
  for (const c of candidates) {
    if (kept.some((k) => c.top <= k.bottom + k.space && c.bottom >= k.top - k.space)) continue;
    kept.push(c);
  }
  if (!kept.length) return [];
  const strong = kept[0].score;
  return kept
    .filter((k) => k.score >= 0.15 * strong) // short systems have short (weak) lines; text can't make five even lines
    .filter((k) => k.space >= 0.75 * kept[0].space && k.space <= 1.33 * kept[0].space) // staves on a page are of a size
    .map((k) => ({ top: k.top, bottom: k.bottom, space: k.space, score: k.score, strong: k.score >= 0.35 * strong,
      lines: [0, 1, 2, 3, 4].map((q) => k.top + q * k.space) }));
}

function extent(gray, w, staff) {
  const h = gray.length / w, sp = staff.space;
  const band = Math.max(2, Math.round(sp * 0.3));
  const ink = (y, x) => {
    const r0 = Math.max(0, Math.round(y) - band), r1 = Math.min(h - 1, Math.round(y) + band);
    for (let r = r0; r <= r1; r++) if (gray[r * w + x] < DARK) return true;
    return false;
  };
  const solid = (y, x) => gray[Math.round(y) * w + x] < DARK;
  const on = new Uint8Array(w);
  for (let x = 0; x < w; x++) {
    let lines = 0, spaces = 0;
    for (const yl of staff.lines) if (ink(yl, x)) lines++;
    for (let q = 0; q < 4; q++) if (solid(staff.lines[q] + sp / 2, x)) spaces++;
    on[x] = lines < 3 ? 0 : spaces < 4 ? 1 : 2;
  }
  const gap = Math.max(4, Math.round(2 * sp));
  let best = null, start = -1, last = -1, off = 0;
  const close = () => { if (start >= 0 && (!best || last - start > best.right - best.left)) best = { left: start, right: last }; };
  for (let x = 0; x < w; x++) {
    if (on[x] === 0) { off++; continue; }
    if (on[x] === 2) continue;
    if (start < 0 || off > gap) { close(); start = x; }
    last = x;
    off = 0;
  }
  close();
  return best || { left: 0, right: w - 1 };
}

function barlines(gray, w, sys) {
  const cols = [];
  const st = sys.staves;
  const lineAt = (y, x) => {
    let best = -1, by = Math.round(y);
    for (let dy = -3; dy <= 3; dy++) {
      const r = Math.round(y) + dy;
      if (r < 0 || r >= gray.length / w) continue;
      let ink = 0;
      for (let xx = Math.max(0, x - 12); xx <= Math.min(w - 1, x + 12); xx++) ink += 255 - gray[r * w + xx];
      if (ink > best) { best = ink; by = r; }
    }
    return by;
  };
  const cover = (x, s) => {
    if (x < 0 || x + 1 >= w) return 0;
    const dark = (y) => gray[y * w + x] < DARK || gray[y * w + x + 1] < DARK;
    let d = 0, n = 0;
    const m0 = Math.round(s.top + s.space), m1 = Math.round(s.bottom - s.space);
    for (let y = m0; y <= m1; y++) { n++; if (dark(y)) d++; }
    if (d / n < 0.92) return d / n; // the middle of the staff isn't solid: no need to look closer
    d = 0; n = 0;
    for (let y = lineAt(s.top, x); y <= lineAt(s.bottom, x); y++) { n++; if (dark(y)) d++; }
    return n ? d / n : 0;
  };
  const drift = 2;
  for (let x = Math.max(0, sys.left - 2); x <= Math.min(w - 1, sys.right + 2); x++) {
    let minCover = cover(x, st[0]);
    if (minCover < 0.92) continue;
    const xs = [x];
    for (let k = 1; k < st.length && minCover >= 0.92; k++) {
      const from = xs[k - 1];
      let best = -1, bx = from;
      for (let d = -drift; d <= drift; d++) {
        const c = cover(from + d, st[k]);
        if (c > best || (c === best && Math.abs(d) < Math.abs(bx - from))) { best = c; bx = from + d; }
      }
      xs.push(bx);
      minCover = Math.min(minCover, best);
    }
    if (minCover < 0.92) continue;
    let gap = 1;
    if (st.length > 1) {
      let dark = 0, n = 0;
      for (let k = 0; k + 1 < st.length; k++) {
        const y0 = Math.round(st[k].bottom) + 1, y1 = Math.round(st[k + 1].top);
        for (let y = y0; y < y1; y++) {
          n++;
          const gx = Math.round(xs[k] + ((xs[k + 1] - xs[k]) * (y - y0)) / Math.max(1, y1 - y0));
          if (gray[y * w + gx] < DARK || gray[y * w + Math.min(w - 1, gx + 1)] < DARK) dark++;
        }
      }
      gap = n ? dark / n : 1;
    }
    cols.push({ x, score: minCover + gap });
  }
  const space = st[0].space;
  const out = [];
  for (const c of cols) {
    const last = out[out.length - 1];
    if (last && c.x - last.x1 <= 1.6 * space) {
      if (c.x - last.x1 > 1) last.double = true;
      last.x1 = c.x;
      last.score = Math.max(last.score, c.score);
    } else out.push({ x0: c.x, x1: c.x, score: c.score, double: false });
  }
  return out;
}

function chooseBarlines(cands, want, left, right) {
  if (want <= 0) return [];
  if (cands.length < want) return null;
  const W = right - left;
  const weights = Array.from({ length: want + 1 }, (_, i) => (i === 0 ? 1.3 : 1));
  const total = weights.reduce((a, b) => a + b, 0);
  const expect = [];
  let acc = 0;
  for (let i = 0; i < want; i++) { acc += weights[i]; expect.push(left + (W * acc) / total); }
  const xs = cands.map((c) => (c.x0 + c.x1) / 2);
  const pen = (k, i) => (4 * Math.abs(xs[i] - expect[k])) / W - cands[i].score; // spacing error versus strength
  const best = [], from = [];
  for (let k = 0; k < want; k++) {
    best.push(new Float64Array(cands.length).fill(Infinity));
    from.push(new Int32Array(cands.length).fill(-1));
    for (let i = k; i < cands.length; i++) {
      if (k === 0) { best[k][i] = pen(k, i); continue; }
      for (let j = k - 1; j < i; j++) {
        const v = best[k - 1][j] + pen(k, i);
        if (v < best[k][i]) { best[k][i] = v; from[k][i] = j; }
      }
    }
  }
  let i = -1, b = Infinity;
  for (let q = want - 1; q < cands.length; q++) if (best[want - 1][q] < b) { b = best[want - 1][q]; i = q; }
  const picked = [];
  for (let k = want - 1; k >= 0; k--) { picked.unshift(cands[i]); i = from[k][i]; }
  picked.cost = b;
  return picked;
}

function bySystemLine(gray, w, list, wanted) {
  if (list.length < wanted) return null;
  const groups = cleanGroups(joinedStaves(gray, w, list));
  if (groups.length > wanted) {
    const kept = groups.filter((g) => g.length > 1 || g[0].strong === false);
    const multi = groups.filter((g) => g.length > 1);
    if (multi.length === wanted && kept.length === wanted) return multi; // only weak, doubtful single staves dropped
  }
  return groups.length === wanted && groups.some((g) => g.length > 1) ? groups : null;
}
function cleanGroups(groups) {
  const sizes = {};
  for (const g of groups) if (g.length > 1) sizes[g.length] = (sizes[g.length] || 0) + 1;
  const common = +Object.keys(sizes).sort((a, b) => sizes[b] - sizes[a] || a - b)[0] || 0;
  if (common < 2) return groups;
  return groups.map((g) => {
    if (g.length <= common) return g;
    const weakest = g.slice().sort((a, b) => a.score - b.score).slice(0, g.length - common).filter((x) => !x.strong);
    return weakest.length === g.length - common ? g.filter((x) => !weakest.includes(x)) : g;
  });
}

function joinedStaves(gray, w, list) {
  if (!list.length) return [];
  const ext = list.map((st) => extent(gray, w, st));
  const joined = (i) => {
    const a = list[i], b = list[i + 1];
    const from = Math.round(a.bottom), to = Math.round(b.top);
    if (to <= from) return true;
    const x0 = Math.round(Math.min(ext[i].left, ext[i + 1].left) - 2 * a.space), x1 = Math.round(Math.max(ext[i].left, ext[i + 1].left) + 2.5 * a.space);
    for (let x = Math.max(0, x0); x <= Math.min(w - 2, x1); x++) {
      let ink = 0;
      for (let y = from; y <= to; y++) if (gray[y * w + x] < DARK || gray[y * w + x + 1] < DARK) ink++;
      if (ink >= 0.88 * (to - from + 1)) return true;
    }
    return false;
  };
  const groups = [[list[0]]];
  for (let i = 0; i + 1 < list.length; i++) {
    if (joined(i)) groups[groups.length - 1].push(list[i + 1]);
    else groups.push([list[i + 1]]);
  }
  return groups;
}

function measuresFlat(gray, w, h, counts) {
  const all = staves(staffLines(gray, w, h)); // strongest first
  const systemsWanted = counts.length;
  if (!systemsWanted) return null;
  let systems = bySystemLine(gray, w, all.slice().sort((a, b) => a.top - b.top), systemsWanted);
  if (!systems) {
    const multi = cleanGroups(joinedStaves(gray, w, all.slice().sort((a, b) => a.top - b.top))).filter((g) => g.length > 1);
    if (multi.length >= 2 && multi.length < systemsWanted && multi.every((g) => g.length === multi[0].length)) return null;
    let found = null;
    for (let per = 4; per >= 1 && !found; per--) {
      if (all.length < per * systemsWanted) continue;
      const pick = all.slice(0, per * systemsWanted).sort((a, b) => a.top - b.top);
      let within = 0, between = Infinity;
      for (let i = 0; i + 1 < pick.length; i++) {
        const gap = pick[i + 1].top - pick[i].bottom;
        if ((i + 1) % per === 0) between = Math.min(between, gap);
        else within = Math.max(within, gap);
      }
      if (per === 1 || within < between) found = pick;
    }
    if (!found) return null;
    const per = found.length / systemsWanted;
    systems = Array.from({ length: systemsWanted }, (_, s) => found.slice(s * per, s * per + per));
  }
  measuresFlat.lastStaves = systems.reduce((n, g) => n + g.length, 0);
  const boxes = [];
  for (let s = 0; s < systemsWanted; s++) {
    const st = systems[s];
    const ext = st.map((x) => extent(gray, w, x));
    const mid = (a) => a.slice().sort((p, q) => p - q)[Math.floor((a.length - 1) / 2)];
    const sys = { staves: st, left: mid(ext.map((e) => e.left)), right: mid(ext.map((e) => e.right)) };
    const bars = barlines(gray, w, sys);
    const inner = bars.filter((b) => b.x0 > sys.left + 2 * st[0].space && b.x1 < sys.right - 2 * st[0].space);
    const n = counts[s];
    const chosen = chooseBarlines(inner, n - 1, sys.left, sys.right);
    let edges;
    if (chosen) {
      edges = [sys.left, ...chosen.map((b) => (b.x0 + b.x1) / 2), sys.right];
    } else {
      const weights = Array.from({ length: n }, (_, i) => (i === 0 ? 1.3 : 1));
      const total = weights.reduce((a, b) => a + b, 0);
      edges = [sys.left];
      let acc = 0;
      for (const wgt of weights) {
        acc += wgt;
        let x = sys.left + ((sys.right - sys.left) * acc) / total;
        const near = inner.find((b) => Math.abs((b.x0 + b.x1) / 2 - x) < 0.05 * (sys.right - sys.left));
        if (near && acc < total) x = (near.x0 + near.x1) / 2;
        edges.push(x);
      }
    }
    const pad = 1.5 * st[0].space;
    const y0 = Math.max(0, st[0].top - pad), y1 = Math.min(h, st[st.length - 1].bottom + pad);
    for (let i = 0; i < n; i++) boxes.push({ x0: edges[i] / w, y0: y0 / h, x1: edges[i + 1] / w, y1: y1 / h, exact: !!chosen });
  }
  return boxes;
}

export function systemCounts(score) {
  const pages = {};
  for (const m of score.measures) {
    const p = (pages[m.page] ||= []);
    p[m.system - 1] = (p[m.system - 1] || 0) + 1;
  }
  return pages;
}

function byCountFlat(gray, w, h, total) {
  const found = staves(staffLines(gray, w, h));
  const all = [];
  for (const st of found) {
    if (all.some((k) => st.top < k.bottom + 3 * k.space && st.bottom > k.top - 3 * k.space)) continue;
    const e = extent(gray, w, st);
    if (!(e.right - e.left >= 0.12 * w)) continue; // five short even lines (a big title, say) aren't a staff
    all.push(st);
  }
  all.sort((a, b) => a.top - b.top);
  if (!all.length || total <= 0) return null;
  let joined = cleanGroups(joinedStaves(gray, w, all));
  {
    const multi = joined.filter((g) => g.length > 1);
    if (multi.length) joined = joined.filter((g) => g.length > 1 || g[0].strong);
    const size = joined.length ? joined[0].length : 0;
    if (!(size > 1 && joined.every((g) => g.length === size))) joined = null;
  }
  const gaps = all.slice(1).map((st, i) => st.top - all[i].bottom);
  let per = 1;
  for (const p of [2, 3, 4]) {
    if (all.length % p || all.length / p < 2) continue;
    const within = gaps.filter((_, i) => (i + 1) % p !== 0), between = gaps.filter((_, i) => (i + 1) % p === 0);
    if (Math.max(...within) < 0.8 * Math.min(...between)) { per = p; break; }
  }
  if (all.length === 2 && gaps[0] < 8 * all[0].space) per = 2; // a single piano system on the page
  const groups = joined || [];
  if (!joined) for (let i = 0; i < all.length; i += per) groups.push(all.slice(i, i + per));
  const mid = (a) => a.slice().sort((p, q) => p - q)[Math.floor((a.length - 1) / 2)];
  const systems = groups.map((st) => {
    const ext = st.map((x) => extent(gray, w, x));
    return { staves: st, left: mid(ext.map((e) => e.left)), right: mid(ext.map((e) => e.right)) };
  });
  if (total < systems.length) return null;
  const widths = systems.map((x) => x.right - x.left);
  const sum = widths.reduce((x, y) => x + y, 0);
  const inner = systems.map((sys) => {
    const sp = sys.staves[0].space;
    return barlines(gray, w, sys).filter((b) => b.x0 > sys.left + 4 * sp && b.x1 < sys.right - 4 * sp);
  });
  const costOf = systems.map((sys, k) => {
    const raw = (widths[k] / sum) * total;
    return (c) => {
      const chosen = chooseBarlines(inner[k], c - 1, sys.left, sys.right);
      const fit = chosen ? (chosen.cost || 0) : 2 * (c - 1); // missing barlines cost more than weak ones
      return fit + 0.6 * Math.abs(c - raw);
    };
  });
  let best = new Map([[0, { cost: 0, counts: [] }]]);
  systems.forEach((sys, k) => {
    const next = new Map();
    const left = systems.length - k - 1;
    for (const [n, v] of best) {
      for (let c = 1; n + c + left <= total; c++) {
        const cost = v.cost + costOf[k](c);
        const m = n + c;
        if (!next.has(m) || next.get(m).cost > cost) next.set(m, { cost, counts: [...v.counts, c] });
      }
    }
    best = next;
  });
  if (!best.has(total)) return null;
  const counts = best.get(total).counts;
  const boxes = [];
  systems.forEach((sys, k) => {
    const chosen = chooseBarlines(inner[k], counts[k] - 1, sys.left, sys.right);
    let xs;
    if (chosen) xs = chosen.map((c) => (c.x0 + c.x1) / 2);
    else xs = Array.from({ length: counts[k] - 1 }, (_, i) => sys.left + ((sys.right - sys.left) * (i + 1)) / counts[k]);
    const edges = [sys.left, ...xs, sys.right];
    const st = sys.staves, pad = 1.5 * st[0].space;
    const y0 = Math.max(0, st[0].top - pad), y1 = Math.min(h, st[st.length - 1].bottom + pad);
    for (let i = 0; i + 1 < edges.length; i++) boxes.push({ x0: edges[i] / w, y0: y0 / h, x1: edges[i + 1] / w, y1: y1 / h, exact: !!chosen });
  });
  return boxes;
}

export function straighten(gray, w, h) {
  const SW = Math.max(24, Math.round(w / 24)); // strip width
  const strips = Math.floor(w / SW);
  if (strips < 4) return null;
  const prof = [];
  for (let k = 0; k < strips; k++) {
    const p = new Float32Array(h);
    for (let y = 0; y < h; y++) {
      let ink = 0;
      const o = y * w + k * SW;
      for (let x = 0; x < SW; x++) ink += 255 - gray[o + x];
      p[y] = ink / (255 * SW);
    }
    prof.push(p);
  }
  const TH = Math.round(h / 14), STEP = Math.max(8, Math.round(TH / 3)), MAXS = 4;
  const tiles = [];
  for (let yc = TH; yc + TH < h; yc += STEP) tiles.push(yc);
  if (!tiles.length) return null;
  const shiftBetween = (a, b, yc) => {
    let energy = 0, mean = 0;
    for (let y = yc - TH; y <= yc + TH; y++) mean += a[y];
    mean /= 2 * TH + 1;
    for (let y = yc - TH; y <= yc + TH; y++) energy += (a[y] - mean) ** 2;
    if (energy / (2 * TH + 1) < 0.004) return null; // no staff lines around here
    const score = [];
    for (let s = -MAXS; s <= MAXS; s++) {
      let c = 0;
      for (let y = yc - TH; y <= yc + TH; y++) { const yb = y + s; if (yb >= 0 && yb < h) c += a[y] * b[yb]; }
      score.push(c);
    }
    let bi = 0;
    for (let i = 1; i < score.length; i++) if (score[i] > score[bi]) bi = i;
    if (bi === 0 || bi === score.length - 1) return null; // at the edge of the search: not trustworthy
    const l = score[bi - 1], c = score[bi], r = score[bi + 1];
    const sorted = score.slice().sort((x, y) => y - x);
    if (c <= 0 || sorted[1] > 0.995 * c) return null; // no clear best
    const curve = l - 2 * c + r;
    const frac = curve < 0 ? Math.max(-0.5, Math.min(0.5, (l - r) / (2 * curve))) : 0;
    return bi - MAXS + frac;
  };
  const pair = [];
  for (let k = 0; k + 1 < strips; k++) {
    const row = tiles.map((yc) => shiftBetween(prof[k], prof[k + 1], yc));
    for (let t = 0; t < row.length; t++) if (row[t] === null) {
      let u = t - 1, d = t + 1;
      while (u >= 0 && row[u] === null) u--;
      while (d < row.length && row[d] === null) d++;
      const up = u >= 0 ? row[u] : null, dn = d < row.length ? row[d] : null;
      row[t] = up === null && dn === null ? 0 : up === null ? dn : dn === null ? up : up + ((dn - up) * (t - u)) / (d - u);
    }
    pair.push(row.map((v, t) => [row[Math.max(0, t - 1)], v, row[Math.min(row.length - 1, t + 1)]].sort((a, b) => a - b)[1]));
  }
  const mid = Math.floor(strips / 2);
  const D = Array.from({ length: strips }, () => new Float32Array(tiles.length));
  for (let k = mid + 1; k < strips; k++) for (let t = 0; t < tiles.length; t++) D[k][t] = D[k - 1][t] + pair[k - 1][t];
  for (let k = mid - 1; k >= 0; k--) for (let t = 0; t < tiles.length; t++) D[k][t] = D[k + 1][t] - pair[k][t];
  let most = 0;
  for (const r of D) for (const v of r) most = Math.max(most, Math.abs(v));
  if (most < 1.5) return null;
  const at = (x, y) => {
    const fx = Math.max(0, Math.min(strips - 1.001, (x - SW / 2) / SW)), k = Math.floor(fx), ax = fx - k;
    const ft = Math.max(0, Math.min(tiles.length - 1.001, (y - tiles[0]) / STEP)), t = Math.floor(ft), at_ = ft - t;
    const k2 = Math.min(strips - 1, k + 1), t2 = Math.min(tiles.length - 1, t + 1);
    return (1 - ax) * ((1 - at_) * D[k][t] + at_ * D[k][t2]) + ax * ((1 - at_) * D[k2][t] + at_ * D[k2][t2]);
  };
  const out = new Uint8Array(w * h).fill(255);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      const ys = y + at(x, y), y0 = Math.floor(ys), f = ys - y0;
      if (y0 < 0 || y0 + 1 >= h) continue;
      out[y * w + x] = (1 - f) * gray[y0 * w + x] + f * gray[(y0 + 1) * w + x];
    }
  }
  return { gray: out, shift: at, most };
}

function unstraighten(boxes, s, w, h) {
  if (!boxes || !s) return boxes;
  return boxes.map((b) => {
    let y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i <= 4; i++) {
      const x = (b.x0 + ((b.x1 - b.x0) * i) / 4) * w;
      y0 = Math.min(y0, b.y0 * h + s.shift(x, b.y0 * h));
      y1 = Math.max(y1, b.y1 * h + s.shift(x, b.y1 * h));
    }
    return { ...b, y0: Math.max(0, y0 / h), y1: Math.min(1, y1 / h) };
  });
}

export function findMeasures(gray, w, h, counts) {
  const s = straighten(gray, w, h);
  return unstraighten(measuresFlat(s ? s.gray : gray, w, h, counts), s, w, h);
}

export function findMeasuresByCount(gray, w, h, total) {
  const s = straighten(gray, w, h);
  return unstraighten(byCountFlat(s ? s.gray : gray, w, h, total), s, w, h);
}

export function systemsOnPage(gray, w, h) {
  const s = straighten(gray, w, h);
  const g = s ? s.gray : gray;
  const found = staves(staffLines(g, w, h));
  const all = [];
  for (const st of found) {
    if (all.some((k) => st.top < k.bottom + 3 * k.space && st.bottom > k.top - 3 * k.space)) continue;
    const e = extent(g, w, st);
    if (!(e.right - e.left >= 0.12 * w)) continue;
    all.push(st);
  }
  all.sort((a, b) => a.top - b.top);
  if (!all.length) return [];
  let groups = cleanGroups(joinedStaves(g, w, all));
  if (groups.some((x) => x.length > 1)) groups = groups.filter((x) => x.length > 1 || x[0].strong);
  return groups.map((st) => {
    const ext = st.map((x) => extent(g, w, x));
    const left = Math.min(...ext.map((e) => e.left)), right = Math.max(...ext.map((e) => e.right));
    const top = st[0].top, bottom = st[st.length - 1].bottom;
    const back = (x, y) => y + (s ? s.shift(x, y) : 0);
    const sp = st[0].space;
    const mid = (a) => a.slice().sort((p, q) => p - q)[Math.floor((a.length - 1) / 2)];
    const sys = { staves: st, left: mid(ext.map((e) => e.left)), right: mid(ext.map((e) => e.right)) };
    const all = barlines(g, w, sys).filter((b) => b.score >= (st.length > 1 ? 1.4 : 0.92));
    const inner = all.filter((b) => b.x0 > sys.left + 4 * sp && b.x1 < sys.right - 2 * sp);
    const doubles = [];
    inner.forEach((b, j) => { if (b.double) doubles.push(j); });
    const end = all.find((b) => b.x1 >= sys.right - 2 * sp);
    if (end && end.double) doubles.push(inner.length);
    return { top: back(left, top), bottom: back(left, bottom), left, right, space: sp, staves: st.length, bars: inner.length + 1, doubles };
  });
}

export function staffInkInBoxes(gray, w, h, boxes) {
  const s = straighten(gray, w, h);
  const g = s ? s.gray : gray;
  const found = staves(staffLines(g, w, h)).filter((st) => st.strong).sort((a, b) => a.top - b.top);
  return boxes.map((b) => {
    const x0 = b.x0 * w, x1 = b.x1 * w;
    const xm = (x0 + x1) / 2;
    const back = (y) => y - (s ? s.shift(xm, y) : 0);
    const y0 = back(b.y0 * h), y1 = back(b.y1 * h);
    const mine = found.filter((st) => st.top >= y0 - st.space && st.bottom <= y1 + st.space);
    return mine.map((st) => {
      const sp = st.space;
      const lineRows = new Set();
      for (const yl of st.lines) for (let d = -1; d <= 1; d++) lineRows.add(Math.round(yl) + d);
      const ya = Math.max(0, Math.round(st.top - 0.6 * sp)), yb = Math.min(h - 1, Math.round(st.bottom + 0.6 * sp));
      const xa = Math.max(0, Math.round(x0 + (b.start ? 7 : 1.2) * sp)), xb = Math.min(w - 1, Math.round(x1 - 2.5 * sp)); // (a clef change sits just before the barline)
      let dark = 0, n = 0;
      if (xb - xa < 2 * sp) return 1; // nothing left to look at: not a rest
      for (let y = ya; y <= yb; y++) {
        if (lineRows.has(y)) continue;
        for (let x = xa; x <= xb; x++) { n++; if (g[y * w + x] < DARK) dark++; }
      }
      return n ? dark / n : 0;
    });
  });
}

export const __test = { staffLines, staves, extent, bySystemLine, joinedStaves, straighten, barlines };
