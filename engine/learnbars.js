// Bars the reader got badly wrong, learned from the pianist's playing (2026-12-22). Where a scan was read under half right the
// follower is lost on a far-off place in about a quarter of the moments, against 3% where it was read well. The follower
// is never sure of its place inside such a bar, so it is learned from outside: a bar heard as written is an anchor, and
// what was played between two anchors a few bars apart, in about the time those bars take, belongs to the bars between
// them. After a few times through, a bar whose written notes are rarely among those heard there takes the notes heard most
// of the time instead. Only the follower's own copy of the music changes (both hands); nothing is drawn differently, and
// Check my notes and Hear the music keep the reading.
export const BAR_SETTINGS = {
  gap: 6, // anchors at most this many bars apart (bars between them)
  anchor: 0.6, // a bar heard as written: at least this match between its notes and those heard (F1 on different pitches)
  slow: 1.8, fast: 0.55, // time between the anchors against the usual time of so much music (else a stop, a skip, a restart)
  minPasses: 3, // times through before anything is learned
  bad: 0.55, // ... and the written notes match what was heard less than this on average
  share: 0.6, // a note belongs to the bar when it was heard in this share of the times through
  minNotes: 4, // different notes the learned bar must have
  agree: 0.7, // ... which make up at least this share of all that was heard there (the times through agree with each other)
  keep: 24, // places kept for each note
};

const setOf = (m) => new Set(m.notes.map((n) => n.midi));
const quarters = (m) => m.quarters || 4;

// The notes heard from a to b: Map midi → [place in the stretch, 0..1]. notes: [{ t, midi }] sorted by t
function heardIn(notes, a, b) {
  let lo = 0, hi = notes.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (notes[m].t < a) lo = m + 1; else hi = m; }
  const at = new Map();
  for (let j = lo; j < notes.length && notes[j].t < b; j++) {
    const n = notes[j];
    if (!at.has(n.midi)) at.set(n.midi, []);
    at.get(n.midi).push((n.t - a) / (b - a));
  }
  return at;
}
function match(written, at) {
  if (written.size < 2 || at.size < 2) return 0;
  let both = 0;
  for (const p of at.keys()) if (written.has(p)) both++;
  return (2 * both) / (written.size + at.size);
}

// Adds a session. evidence: { measure: { n (times through), h: { midi: [times heard, notes heard, places…] } } }; spans: when the
// follower was in each bar ([{ measure, a, b }] in the order played, see clefs.js barSpans)
export function addBarEvidence(evidence, score, spans, notes, cfg = BAR_SETTINGS) {
  const ms = score.measures, W = ms.map(setOf), out = { ...evidence };
  const sp = spans.filter((s) => ms[s.measure] && s.b - s.a > 0.3), N = [...notes].sort((x, y) => x.t - y.t);
  const good = sp.map((s) => match(W[s.measure], heardIn(N, s.a, s.b)) >= cfg.anchor);
  for (let i = 0; i < sp.length; i++) {
    if (!good[i]) continue;
    let j = i + 1;
    while (j < sp.length && !good[j] && j - i <= cfg.gap + 1) j++;
    if (j >= sp.length || !good[j]) continue;
    const from = sp[i].measure, to = sp[j].measure, between = to - from - 1;
    if (between < 1 || between > cfg.gap) continue;
    const a = sp[i].b, b = sp[j].a;
    let q = 0;
    for (let r = from + 1; r < to; r++) q += quarters(ms[r]);
    const near = [];
    for (let d = 0; d < 4; d++) for (const k of [i - d, j + d]) if (sp[k] && good[k]) near.push((sp[k].b - sp[k].a) / quarters(ms[sp[k].measure]));
    near.sort((x, y) => x - y);
    const pace = (b - a) / q / near[near.length >> 1];
    if (!(b - a > 0.4 * between) || pace > cfg.slow || pace < cfg.fast) continue;
    let t = a;
    for (let r = from + 1; r < to; r++) {
      const e = t + ((b - a) * quarters(ms[r])) / q, old = out[r], rec = { n: (old ? old.n : 0) + 1, h: old ? { ...old.h } : {} };
      for (const [p, places] of heardIn(N, t, e)) {
        const x = rec.h[p] || [0, 0];
        rec.h[p] = [x[0] + 1, x[1] + places.length, ...[...x.slice(2), ...places.map((y) => Math.round(y * 1000) / 1000)].slice(-cfg.keep)];
      }
      out[r] = rec;
      t = e;
    }
  }
  return out;
}

// What the evidence says: [{ measure, n, notes: [{ midi, at (0..1 of the bar) }] }]. rests: measures printed as rests for the
// pianist (never learned)
export function barFixes(score, evidence, rests = null, cfg = BAR_SETTINGS) {
  const out = [];
  for (const k of Object.keys(evidence).map(Number).sort((a, b) => a - b)) {
    const e = evidence[k], m = score.measures[k];
    if (!m || e.n < cfg.minPasses || (rests && rests[k])) continue;
    const written = setOf(m);
    // the average match of a time through, from the counts
    let both = 0, all = 0;
    for (const p of Object.keys(e.h)) { all += e.h[p][0]; if (written.has(+p)) both += e.h[p][0]; }
    if (written.size >= 2 && (2 * both) / (written.size * e.n + all) >= cfg.bad) continue;
    const q = quarters(m), notes = [];
    for (const p of Object.keys(e.h)) {
      const [times, count, ...places] = e.h[p];
      if (times < cfg.share * e.n) continue;
      places.sort((a, b) => a - b);
      const each = Math.max(1, Math.round(count / times)), seen = new Set();
      for (let i = 0; i < each; i++) {
        const at = places[Math.min(places.length - 1, Math.floor(((i + 0.5) / each) * places.length))];
        const s = Math.max(0, Math.min(q - 0.125, Math.round(at * q * 4) / 4)) / q;
        if (!seen.has(s)) { seen.add(s); notes.push({ midi: +p, at: s }); }
      }
    }
    const learned = new Set(notes.map((n) => n.midi));
    if (learned.size < cfg.minNotes) continue;
    let same = 0;
    for (const p of learned) same += e.h[p][0];
    if (same < cfg.agree * all) continue;
    out.push({ measure: k, n: e.n, notes: notes.sort((a, b) => a.at - b.at || a.midi - b.midi) });
  }
  return out;
}

// Whether two lists of learned bars hold the same bars with the same notes (their places in the bar settle a little with
// every session: not worth making the sheet music again for)
export function sameBarNotes(a, b) {
  const key = (f) => `${f.measure}:${[...new Set(f.notes.map((n) => n.midi))].sort((x, y) => x - y).join(",")}`;
  return a.length === b.length && a.every((f, i) => key(f) === key(b[i]));
}

// The score with those bars as they are played (a copy; the score itself is left alone)
export function applyBars(score, fixes) {
  if (!fixes || !fixes.length) return score;
  const by = new Map(fixes.map((f) => [f.measure, f])), any = score.measures.find((m) => m.notes.length);
  const main = any ? any.notes[0].part : 0;
  return {
    ...score,
    measures: score.measures.map((m, i) => {
      const f = by.get(i);
      if (!f) return m;
      const q = quarters(m), part = m.notes.length ? m.notes[0].part : main;
      return { ...m, notes: f.notes.map((n) => ({ midi: n.midi, start: n.at * q, length: Math.min(0.5, q - n.at * q), measure: i, part, staff: n.midi >= 60 ? 1 : 2 })) };
    }),
  };
}
