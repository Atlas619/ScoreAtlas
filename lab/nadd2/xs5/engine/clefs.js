// Clefs put right from the pianist's playing (roadmap item 2, 2026-12-21). A reader often misses a small clef printed in the
// middle of a line (or takes a line's first clef for the other one): every note of that hand is then read 12 staff steps
// (about 20 semitones) too high or too low until the next clef, and following loses the place there. The notes heard while
// that bar is played say it plainly: they fit the staff read in the other clef and not as it is written.
//
// The reading is split into half-bars of each staff. For each time through a bar, the share of the half-bar's written
// pitches that were heard is kept as read, and as if read in treble (+12 steps) or bass (-12 steps). The clef of each
// half-bar is then the likeliest path along the line (a clef holds until the next one), and a stretch is only put right
// with enough evidence. No answer key, nothing leaves the device.

const DIA = [0, 2, 4, 5, 7, 9, 11];
const SHARPS = [3, 0, 4, 1, 5, 2, 6]; // F C G D A E B

const keyAlters = (fifths) => {
  const a = [0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < Math.abs(fifths); i++) a[fifths > 0 ? SHARPS[i] : SHARPS[6 - i]] = fifths > 0 ? 1 : -1;
  return a;
};

// The key signature (sharps > 0, flats < 0) with the fewest of these pitch classes outside its scale: Map(pc -> count)
export function guessKey(pcs) {
  let best = 0, low = Infinity;
  for (let f = -6; f <= 6; f++) {
    const K = keyAlters(f), scale = new Set(DIA.map((d, i) => (d + K[i] + 12) % 12));
    let out = Math.abs(f) * 0.01;
    for (const [p, n] of pcs) if (!scale.has(p)) out += n;
    if (out < low) { low = out; best = f; }
  }
  return best;
}

// (midi, steps) -> the midi `steps` staff steps away, in a key
export function stepShifter(fifths = 0) {
  const K = keyAlters(fifths), memo = new Map();
  const spell = (m) => {
    let best = null;
    for (let st = 0; st < 7; st++) for (const al of [-1, 0, 1]) {
      const v = DIA[st] + al;
      if (((v + 12) % 12) !== m % 12) continue;
      const c = al === K[st] ? 0 : al === 0 ? 1 : Math.sign(al) === (Math.sign(fifths) || 1) ? 2 : 3;
      if (!best || c < best.c) best = { st, al, c, oct: Math.floor(m / 12) + (v < 0 ? 1 : v > 11 ? -1 : 0) };
    }
    return best;
  };
  return (m, d) => {
    if (!d) return m;
    const k = m * 100 + d;
    if (memo.has(k)) return memo.get(k);
    const s = spell(m), i = s.oct * 7 + s.st + d, st = ((i % 7) + 7) % 7;
    const v = Math.floor(i / 7) * 12 + DIA[st] + (s.al === K[s.st] ? K[st] : s.al);
    memo.set(k, v);
    return v;
  };
}

export const CLEF_SETTINGS = {
  minPass: 0.5, // a time through counts for a half-bar when at least this share of it was heard, in one clef or another
  explain: 0.35, // ... and the bar, read one way or another, holds at least this share of what was heard (else something else was played)
  passes: 6, // more times through than this count no more
  bias: 0.12, // the other clef must fit this much better to count for it
  change: 1.6, // what a clef change inside a line costs, and at a line's start
  lineChange: 0.8,
  weight: 1.2,
  carry: true, // bars of the same line not heard enough to say keep the clef found before them
  minEvidence: 4, // a stretch is put right with at least this much evidence (summed over its half-bars) ...
  minPitches: 3, // ... with at least this many different written notes (one repeated bass note fits either clef)
  minPasses: 3, // ... and some half-bar of it heard at least this often
  minGain: 0.35, // ... and on average this much more of it heard in the other clef than as read
  maxRead: 0.6, // ... and at most this much of it heard as read
};
const D = [0, 12, -12];

const staffOf = (n) => `${n.part || 0}.${n.staff || 1}`; // a hand's staff: a piano part's first or second, or a part of its own
// (a note placed by where it is printed, score.js fitMeters: the half it was read in, as applyClefs finds it)
const halfOf = (n, quarters) => ((n.even ? n.even[0] : n.start) >= quarters / 2 - 0.01 ? 1 : 0);

const stavesOf = (units) => (units.staves ||= [...new Set([...units.values()].map((u) => u.staff))]);

// A key for each measure from the notes around it (8 measures either way)
function shifters(ms) {
  const pcs = ms.map((m) => m.notes.map((n) => n.midi % 12)), cache = new Map();
  return (i) => {
    const c = new Map();
    for (let k = Math.max(0, i - 8); k <= Math.min(ms.length - 1, i + 8); k++) for (const p of pcs[k]) c.set(p, (c.get(p) || 0) + 1);
    const f = guessKey(c);
    if (!cache.has(f)) cache.set(f, stepShifter(f));
    return cache.get(f);
  };
}

// The half-bars of each hand, with their pitches as read and in the other clefs
export function clefUnits(score) {
  const ms = score.measures, sh = shifters(ms), units = new Map();
  ms.forEach((m, i) => {
    const q = m.quarters || 4;
    for (const n of m.notes) {
      const key = `${i}|${staffOf(n)}|${halfOf(n, q)}`;
      let u = units.get(key);
      if (!u) units.set(key, (u = { key, measure: i, staff: staffOf(n), half: halfOf(n, q), line: `${m.page}.${m.system}`, n: 0, midi: new Set() }));
      u.n++;
      u.midi.add(n.midi);
    }
  });
  for (const u of units.values()) { const f = sh(u.measure); u.pitches = D.map((d) => [...new Set([...u.midi].map((x) => f(x, d)))]); }
  return units;
}

// Adds a session: spans [{ measure, a, b }] (when the follower was in each bar), notes [{ t, midi }] heard, in time order.
// evidence: { [unit key]: [passes, as read, treble, bass] }, a new object is returned.
export function addClefEvidence(evidence, units, spans, notes, cfg = CLEF_SETTINGS) {
  const out = { ...evidence };
  let k = 0;
  for (const s of spans) {
    const len = s.b - s.a;
    if (!(len >= 0.5 && len <= 12)) continue;
    while (k < notes.length && notes[k].t < s.a - 0.5) k++;
    const H = [new Set(), new Set()];
    for (let j = k; j < notes.length && notes[j].t < s.b + 0.3; j++) {
      const f = (notes[j].t - s.a) / len;
      if (f < 0.65) H[0].add(notes[j].midi);
      if (f > 0.35) H[1].add(notes[j].midi);
    }
    if (H[0].size + H[1].size < 5) continue;
    const all = new Set([...H[0], ...H[1]]), W = new Set();
    const staves = stavesOf(units);
    for (const st of staves) for (const half of [0, 1]) {
      const u = units.get(`${s.measure}|${st}|${half}`);
      if (!u) continue;
      const n = u.pitches.map((p) => p.filter((x) => H[half].has(x)).length);
      for (const x of u.pitches[n.indexOf(Math.max(...n))]) W.add(x);
    }
    let held = 0;
    for (const x of all) if (W.has(x)) held++;
    if (held < cfg.explain * all.size) continue;
    for (const st of staves) for (const half of [0, 1]) {
      const key = `${s.measure}|${st}|${half}`, u = units.get(key);
      if (!u) continue;
      const hit = u.pitches.map((p) => p.filter((x) => H[half].has(x)).length / p.length);
      if (Math.max(...hit) < cfg.minPass) continue;
      const e = out[key] || [0, 0, 0, 0];
      out[key] = [e[0] + 1, e[1] + hit[0], e[2] + hit[1], e[3] + hit[2]].map((x) => Math.round(x * 1000) / 1000);
    }
  }
  return out;
}

// The clefs the evidence proves wrong: [{ measure, staff, half, steps }] (steps 12: treble is printed, bass was read; -12: the
// other way round), and the stretches they came from
export function clefFixes(units, evidence, cfg = CLEF_SETTINGS) {
  const fixes = [], stretches = [];
  for (const staff of stavesOf(units)) {
    const U = [...units.values()].filter((u) => u.staff === staff).sort((a, b) => a.measure - b.measure || a.half - b.half);
    if (!U.length) continue;
    const gain = (u, d) => { const e = evidence[u.key]; return e && e[0] ? ((e[d + 1] - e[1]) / e[0]) * Math.min(cfg.passes, e[0]) * Math.min(1, u.n / 3) : 0; };
    const V = [];
    U.forEach((u, x) => {
      const has = evidence[u.key] && evidence[u.key][0] > 0, P = has ? Math.min(cfg.passes, evidence[u.key][0]) : 0;
      const e = D.map((_, d) => (has ? cfg.weight * (gain(u, d) - (d ? cfg.bias * P * Math.min(1, u.n / 3) : 0)) : 0));
      if (!x) { V.push(e.map((v, d) => ({ s: v - (d ? 1 : 0), p: 0 }))); return; }
      const c = U[x - 1].line === u.line ? cfg.change : cfg.lineChange;
      V.push(e.map((v, d) => { let b = -Infinity, p = 0; V[x - 1].forEach((q, k) => { const s = q.s - (k === d ? 0 : c); if (s > b) { b = s; p = k; } }); return { s: b + v, p }; }));
    });
    let k = 0;
    V[V.length - 1].forEach((v, d) => { if (v.s > V[V.length - 1][k].s) k = d; });
    const state = [];
    for (let x = V.length - 1; x >= 0; x--) { state[x] = k; k = V[x][k].p; }
    let cur = null;
    U.forEach((u, x) => {
      const d = state[x], e = evidence[u.key];
      if (!d) { cur = null; return; }
      if (!e || !e[0]) { // not heard enough to say: a clef holds until the next one, so to the end of its line at most
        if (cfg.carry && cur && cur.d === d && cur.line === u.line) cur.carried.push(u);
        return;
      }
      if (cur && cur.d === d && (u.measure - cur.last <= 1 || (cfg.carry && cur.line === u.line))) { cur.units.push(u); cur.last = u.measure; cur.line = u.line; }
      else stretches.push((cur = { d, staff, units: [u], carried: [], last: u.measure, line: u.line }));
    });
  }
  const kept = [];
  for (const s of stretches) {
    const g = s.units.reduce((a, u) => a + gainOf(u, s.d, evidence, cfg), 0), p = Math.max(...s.units.map((u) => evidence[u.key][0]));
    // (averages over the stretch, each half-bar by its notes)
    let w = 0, as = 0, other = 0;
    for (const u of s.units) { const e = evidence[u.key]; w += u.n; as += (u.n * e[1]) / e[0]; other += (u.n * e[s.d + 1]) / e[0]; }
    if (new Set(s.units.flatMap((u) => [...u.midi])).size < cfg.minPitches) continue;
    if (g < cfg.minEvidence || p < cfg.minPasses || (other - as) / w < cfg.minGain || as / w > cfg.maxRead) continue;
    kept.push({ staff: s.staff, steps: D[s.d], from: s.units[0].measure, to: s.last, evidence: Math.round(g * 10) / 10, passes: p });
    for (const u of [...s.units, ...s.carried].sort((a, b) => a.measure - b.measure || a.half - b.half)) fixes.push({ measure: u.measure, staff: u.staff, half: u.half, steps: D[s.d] });
  }
  return { fixes, stretches: kept };
}
function gainOf(u, d, evidence, cfg) { const e = evidence[u.key]; return ((e[d + 1] - e[1]) / e[0]) * Math.min(cfg.passes, e[0]) * Math.min(1, u.n / 3); }

// The score with those clefs put right (a copy; the score itself is left alone)
export function applyClefs(score, fixes) {
  if (!fixes || !fixes.length) return score;
  const sh = shifters(score.measures), by = new Map(fixes.map((f) => [`${f.measure}|${f.staff}|${f.half}`, f.steps]));
  return {
    ...score,
    measures: score.measures.map((m, i) => {
      const q = m.quarters || 4;
      if (!m.notes.some((n) => by.has(`${i}|${staffOf(n)}|${halfOf(n, q)}`))) return m;
      const f = sh(i);
      return { ...m, notes: m.notes.map((n) => { const d = by.get(`${i}|${staffOf(n)}|${halfOf(n, q)}`); return d ? { ...n, midi: f(n.midi, d) } : n; }) };
    }),
  };
}

// The notes heard over a session, from listens that overlap (each covers the last seconds again, better at its end than
// the listen before it was there): the newest listen's word counts for its last `redo` seconds
export class HeardNotes {
  constructor(redo = 3.5, max = 200000) { this.notes = []; this.redo = redo; this.max = max; this.upTo = -Infinity; }
  add(notes, upTo) {
    // (listens further apart than that: everything since the last one)
    const from = Math.min(upTo - this.redo, this.upTo), a = this.notes;
    this.upTo = Math.max(this.upTo, upTo);
    while (a.length && a[a.length - 1].t >= from) a.pop();
    for (const n of [...notes].filter((x) => x.t >= from && x.t <= upTo).sort((x, y) => x.t - y.t)) if (a.length < this.max) a.push({ t: n.t, midi: n.midi });
  }
}

// When the follower was in each bar: [{ measure, a, b }] from a session's log (time, lesson frame or -1, played bar per
// lesson frame, measure per played bar). Bars cut off by a stretch it wasn't sure of are left out.
export function barSpans(time, pos, n, played, order) {
  const out = [];
  let cur = null;
  for (let i = 0; i < n; i++) {
    const p = pos[i] >= 0 ? played[pos[i]] : -1;
    if (cur && p === cur.p) { cur.b = time[i]; continue; }
    if (cur) { cur.b = time[i]; out.push(cur); cur = null; }
    if (p >= 0) cur = { p, measure: order[p], a: time[i], b: time[i] };
  }
  // (a moment's doubt or flicker inside a bar doesn't cut it in two)
  const merged = [];
  for (const x of out) {
    if (x.measure < 0 || x.b - x.a < 0.1) continue;
    const l = merged[merged.length - 1];
    if (l && l.p === x.p && x.a - l.b <= 1) l.b = x.b;
    else merged.push({ ...x });
  }
  return merged.map(({ measure, a, b }) => ({ measure, a, b }));
}

// What the evidence was gathered on: another reading (or other parts) starts afresh
export function readingTag(score) {
  let n = 0, h = 0;
  for (const m of score.measures) for (const x of m.notes) { n++; h = (h * 31 + x.midi) >>> 0; }
  return `${score.measures.length}|${n}|${h}`;
}
