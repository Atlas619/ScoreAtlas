// Compare a reading (Audiveris .mxl) with the true score (MusicXML): measures aligned by content, notes matched.
// node omrcmp.mjs TRUTH.musicxml READING.mxl [--json out.json] [--list]
// Prints: measures (truth / read / aligned 1:1), notes (precision, recall, F1), error kinds among missed notes
// (semitone off, octave off, timing off, missing) and extra notes; chroma F1 per measure (what following uses).
import fs from "node:fs";
import { readScore, fitMeters } from "/home/user/scoreatlas/engine/score.js";

export function loadScore(file) {
  if (file.endsWith(".json")) return JSON.parse(fs.readFileSync(file, "utf8"));
  let S = readScore(fs.readFileSync(file));
  // FIT=1: readings get the app's bar-length repair (fitMeters), so the comparison shows what following uses
  if (process.env.FIT && file.endsWith(".mxl")) S = fitMeters(S).score;
  // the same pitch struck at the same moment twice (two voices in unison) sounds once: keep the longest
  for (const m of S.measures) {
    const by = new Map();
    for (const n of m.notes) {
      const k = n.midi + "@" + Math.round(n.start * 64);
      const o = by.get(k);
      if (!o || (n.length || 0) > (o.length || 0)) by.set(k, n);
    }
    m.notes = m.notes.filter((n) => by.get(n.midi + "@" + Math.round(n.start * 64)) === n);
  }
  return S;
}

const pcVec = (m) => {
  const v = new Float64Array(12);
  for (const n of m.notes) v[((n.midi % 12) + 12) % 12]++;
  return v;
};
const midis = (ms) => { const c = new Map(); let k = 0; for (const m of ms) for (const n of m.notes) { c.set(n.midi, (c.get(n.midi) || 0) + 1); k++; } return [c, k]; };
const same = ([a, x], [b, y]) => { if (!x && !y) return 1; let k = 0; for (const [p, n] of a) k += Math.min(n, b.get(p) || 0); return (2 * k) / (x + y); }; // share of the notes (exact pitches) two bars have in common
const cos = (a, b) => {
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < 12; i++) { ab += a[i] * b[i]; aa += a[i] * a[i]; bb += b[i] * b[i]; }
  return aa && bb ? ab / Math.sqrt(aa * bb) : aa || bb ? 0 : 1;
};

// How alike two bars are goes by their notes (pitch classes and exact pitches, half each), hardly by their lengths: lengths are what
// a reader gets wrong in a cadenza, and until 2026-12-23 that paired whole passages one bar off (Glinka 56-72).
// Align measure sequences (score order). Steps: 1:1, skip a truth measure (missed), skip a read one (extra),
// 1:2 / 2:1 (split / merged). Returns pairs [ti, [ri...]] and the read measures each truth measure got.
export function alignMeasures(T, R) {
  const tv = T.measures.map(pcVec), rv = R.measures.map(pcVec);
  const tl = T.measures.map((m) => m.quarters || 0), rl = R.measures.map((m) => m.quarters || 0);
  const n = tv.length, m = rv.length;
  const tm = T.measures.map((m) => midis([m])), rm = R.measures.map((m) => midis([m])), LEN = 0.1, MERGE = 0.75; // (ab/pairtest.mjs: at 0.15 a merge beside a split was cheaper than the truth, 67 times in three sets; at 0.75 once, and no bar on a wrong page)
  const cost = (i, j) => 1 - (cos(tv[i], rv[j]) + same(tm[i], rm[j])) / 2 + LEN * Math.min(1, Math.abs(tl[i] - rl[j]) / Math.max(1, tl[i]));
  const merge = (a, b) => a.map((x, k) => x + b[k]);
  const SKIP = 0.9;
  const D = Array.from({ length: n + 1 }, () => new Float64Array(m + 1).fill(Infinity));
  const B = Array.from({ length: n + 1 }, () => new Int8Array(m + 1));
  D[0][0] = 0;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    if (i === 0 && j === 0) continue;
    let best = Infinity, bk = 0;
    if (i > 0 && j > 0 && D[i - 1][j - 1] + cost(i - 1, j - 1) < best) { best = D[i - 1][j - 1] + cost(i - 1, j - 1); bk = 1; }
    if (i > 0 && D[i - 1][j] + SKIP < best) { best = D[i - 1][j] + SKIP; bk = 2; }
    if (j > 0 && D[i][j - 1] + SKIP < best) { best = D[i][j - 1] + SKIP; bk = 3; }
    if (i > 0 && j > 1) { // truth i-1 read as two measures
      const c = 1 - (cos(tv[i - 1], merge(rv[j - 2], rv[j - 1])) + same(tm[i - 1], midis([R.measures[j - 2], R.measures[j - 1]]))) / 2 + LEN * Math.min(1, Math.abs(tl[i - 1] - rl[j - 2] - rl[j - 1]) / Math.max(1, tl[i - 1])) + MERGE;
      if (D[i - 1][j - 2] + c < best) { best = D[i - 1][j - 2] + c; bk = 4; }
    }
    if (i > 1 && j > 0) { // two truth measures read as one
      const c = 1 - (cos(merge(tv[i - 2], tv[i - 1]), rv[j - 1]) + same(midis([T.measures[i - 2], T.measures[i - 1]]), rm[j - 1])) / 2 + LEN * Math.min(1, Math.abs(tl[i - 2] + tl[i - 1] - rl[j - 1]) / Math.max(1, tl[i - 1] + tl[i - 2])) + MERGE;
      if (D[i - 2][j - 1] + c < best) { best = D[i - 2][j - 1] + c; bk = 5; }
    }
    D[i][j] = best; B[i][j] = bk;
  }
  const pairs = []; // { t: [truth idx], r: [read idx] }
  let i = n, j = m;
  while (i > 0 || j > 0) {
    const bk = B[i][j];
    if (bk === 1) { pairs.push({ t: [i - 1], r: [j - 1] }); i--; j--; }
    else if (bk === 2) { pairs.push({ t: [i - 1], r: [] }); i--; }
    else if (bk === 3) { pairs.push({ t: [], r: [j - 1] }); j--; }
    else if (bk === 4) { pairs.push({ t: [i - 1], r: [j - 2, j - 1] }); i--; j -= 2; }
    else if (bk === 5) { pairs.push({ t: [i - 2, i - 1], r: [j - 1] }); i -= 2; j--; }
    else break;
  }
  pairs.reverse();
  // read measure -> truth measure (first of its group), and truth -> read
  const r2t = new Int32Array(m).fill(-1), t2r = new Int32Array(n).fill(-1);
  for (const p of pairs) {
    for (const r of p.r) r2t[r] = p.t.length ? p.t[0] : -1;
    for (const t of p.t) t2r[t] = p.r.length ? p.r[0] : -1;
  }
  // unmatched read measures take the truth measure of the nearest matched neighbour
  for (let k = 0; k < m; k++) if (r2t[k] < 0) {
    for (let d = 1; d < m; d++) {
      if (k - d >= 0 && r2t[k - d] >= 0) { r2t[k] = r2t[k - d] + 1; break; }
      if (k + d < m && r2t[k + d] >= 0) { r2t[k] = Math.max(0, r2t[k + d] - 1); break; }
    }
  }
  return { pairs, r2t, t2r };
}

// notes of a group of measures on one time axis (quarters from the group's start)
const groupNotes = (S, idx) => {
  const out = []; let off = 0;
  for (const k of idx) { for (const n of S.measures[k].notes) out.push({ midi: n.midi, start: n.start + off, length: n.length }); off += S.measures[k].quarters || 0; }
  return { notes: out, len: off };
};

export function compare(T, R) {
  const { pairs, r2t, t2r } = alignMeasures(T, R);
  const st = { truthMeasures: T.measures.length, readMeasures: R.measures.length, one2one: 0, missedMeasures: 0, extraMeasures: 0, splits: 0, merges: 0,
    tp: 0, fp: 0, fn: 0, semitone: 0, octave: 0, timing: 0, missing: 0, extraNotes: 0, chromaTp: 0, chromaFp: 0, chromaFn: 0,
    lenRight: 0, lenLong: 0, lenShort: 0 };
  const perMeasure = [];
  for (const p of pairs) {
    if (!p.r.length) { st.missedMeasures += p.t.length; for (const t of p.t) { const k = T.measures[t].notes.length; st.fn += k; st.missing += k; } continue; }
    if (!p.t.length) { st.extraMeasures += p.r.length; for (const r of p.r) { const k = R.measures[r].notes.length; st.fp += k; st.extraNotes += k; } continue; }
    if (p.t.length === 1 && p.r.length === 1) st.one2one++; else if (p.r.length > 1) st.splits++; else st.merges++;
    const tg = groupNotes(T, p.t), rg = groupNotes(R, p.r);
    if (p.t.length === 1 && p.r.length === 1) {
      const d = rg.len - tg.len;
      if (Math.abs(d) < 0.01) st.lenRight++; else if (d > 0) st.lenLong++; else st.lenShort++;
    }
    const tol = 0.26;
    // exact matches (same pitch, onset within tol), with the read bar as it is or stretched to the true length: the better
    const exact = (scale) => {
      const rn = rg.notes.map((n) => ({ ...n, start: n.start * scale, used: false }));
      const tn = tg.notes.map((n) => ({ ...n, used: false }));
      let k = 0;
      for (const a of tn) {
        let best = null, bd = tol;
        for (const b of rn) if (!b.used && b.midi === a.midi && Math.abs(b.start - a.start) <= bd) { best = b; bd = Math.abs(b.start - a.start); }
        if (best) { best.used = true; a.used = "ok"; k++; }
      }
      return { rn, tn, k };
    };
    const A1 = exact(1), A2 = rg.len > 0 && tg.len > 0 && Math.abs(rg.len - tg.len) > 0.01 ? exact(tg.len / rg.len) : A1;
    const { rn, tn } = A2.k > A1.k ? A2 : A1;
    // kinds of misses, in order: semitone off (same onset), octave off, timing off (same pitch, onset within a beat)
    const kinds = [["semitone", (a, b) => Math.abs(a.midi - b.midi) <= 2 && Math.abs(b.start - a.start) <= tol],
      ["octave", (a, b) => Math.abs(a.midi - b.midi) % 12 === 0 && Math.abs(b.start - a.start) <= tol],
      ["timing", (a, b) => a.midi === b.midi && Math.abs(b.start - a.start) <= 1.01]];
    for (const [kind, ok] of kinds) for (const a of tn) {
      if (a.used) continue;
      const b = rn.find((b) => !b.used && ok(a, b));
      if (b) { b.used = true; a.used = kind; a.as = b; }
    }
    let tp = 0, fn = 0;
    for (const a of tn) { if (a.used === "ok") tp++; else { fn++; st[a.used || "missing"]++; } }
    st.tp += tp; st.fn += fn; st.fp += rn.length - tp; st.extraNotes += rn.filter((b) => !b.used).length;
    // chroma: pitch classes sounding per beat
    const beats = Math.max(1, Math.ceil(tg.len));
    const pcs = (notes) => { const s = Array.from({ length: beats }, () => new Set()); for (const n of notes) { const b0 = Math.max(0, Math.floor(n.start)), b1 = Math.min(beats - 1, Math.max(b0, Math.ceil(n.start + (n.length || 0.25)) - 1)); for (let b = b0; b <= b1; b++) s[b].add(((n.midi % 12) + 12) % 12); } return s; };
    const A = pcs(tn), Bq = pcs(rn);
    for (let b = 0; b < beats; b++) { for (const c of A[b]) (Bq[b].has(c) ? st.chromaTp++ : st.chromaFn++); for (const c of Bq[b]) if (!A[b].has(c)) st.chromaFp++; }
    const kindsHere = {}; for (const a of tn) if (a.used !== "ok") kindsHere[a.used || "missing"] = (kindsHere[a.used || "missing"] || 0) + 1;
    const misses = tn.filter((a) => a.used !== "ok").map((a) => ({ kind: a.used || "missing", midi: a.midi, start: +a.start.toFixed(3), len: a.length, as: a.as ? { midi: a.as.midi, start: +a.as.start.toFixed(3) } : null }));
    const extras = rn.filter((b) => !b.used).map((b) => ({ midi: b.midi, start: +b.start.toFixed(3) }));
    perMeasure.push({ t: p.t, r: p.r, tp, fn, fp: rn.filter((b) => !b.used).length, kinds: kindsHere, misses, extras });
  }
  const f1 = (tp, fp, fn) => (2 * tp) / Math.max(1, 2 * tp + fp + fn);
  st.precision = st.tp / Math.max(1, st.tp + st.fp);
  st.recall = st.tp / Math.max(1, st.tp + st.fn);
  st.f1 = f1(st.tp, st.fp, st.fn);
  st.chromaF1 = f1(st.chromaTp, st.chromaFp, st.chromaFn);
  return { st, pairs, r2t: Array.from(r2t), t2r: Array.from(t2r), perMeasure };
}

if ((process.argv[1] || "").endsWith("omrcmp.mjs")) {
  const [tf, rf] = process.argv.slice(2);
  const T = loadScore(tf), R = loadScore(rf);
  const res = compare(T, R);
  const s = res.st, pct = (x) => (100 * x).toFixed(1);
  console.log(`measures ${s.truthMeasures} / read ${s.readMeasures}: 1:1 ${s.one2one}, missed ${s.missedMeasures}, extra ${s.extraMeasures}, split ${s.splits}, merged ${s.merges}; length right ${s.lenRight} long ${s.lenLong} short ${s.lenShort}`);
  console.log(`notes P ${pct(s.precision)} R ${pct(s.recall)} F1 ${pct(s.f1)} | missed ${s.fn}: semitone ${s.semitone} octave ${s.octave} timing ${s.timing} missing ${s.missing} | extra ${s.extraNotes} | chroma F1 ${pct(s.chromaF1)}`);
  if (process.argv.includes("--list")) for (const q of res.perMeasure) if (q.fn || q.fp) console.log(`  truth ${q.t.map((i) => i + 1).join("+")} read ${q.r.map((i) => i + 1).join("+")}: ok ${q.tp}, missed ${q.fn} ${JSON.stringify(q.kinds)}, extra ${q.fp}`);
  const ji = process.argv.indexOf("--json");
  if (ji > 0) fs.writeFileSync(process.argv[ji + 1], JSON.stringify(res));
}
