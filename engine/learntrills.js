// Trills the reader left out, learned from the pianist's playing (2026-12-23). The reader finds next to none of the trill
// signs in a scan, and in a cadenza a long note's trill can be all that tells a passage from the place its theme came from
// (the owner's Schumann concerto). Where a long written note is again and again heard alternating quickly with the note a
// half or whole step beside it, the follower's own copy of the music gets the trill. Only that copy changes, as with the
// bars learned (learnbars.js).
import { copiesIn } from "./learnbars.js";

export const TRILL_SETTINGS = {
  min: 8, // notes in turn before it counts as a trill
  lo: 0.04, hi: 0.2, // seconds from one to the next
  long: 0.95, // quarters the written note lasts at least
  near: 2, // bars the follower may be off when the trill begins
  visit: 0.8, // seconds in a bar that count as having played it
  minPasses: 3, share: 0.3, // heard at least this often, and in this share of the times the bar was played
  step: 0.125, // quarters from one note of the written-out trill to the next
};

// The trills in the notes heard ([{ t, midi }]): [{ a, b, low, d }], from a to b, between low and low + d
export function heardTrills(notes, cfg = TRILL_SETTINGS) {
  const by = new Map(), out = [];
  for (const n of notes) { if (!by.has(n.midi)) by.set(n.midi, []); by.get(n.midi).push(n.t); }
  for (const [low, A] of by) {
    for (const d of [1, 2]) {
      if (!by.has(low + d)) continue;
      const all = [...A.map((t) => [t, 0]), ...by.get(low + d).map((t) => [t, 1])].sort((x, y) => x[0] - y[0]);
      for (let i = 1, from = 0; i <= all.length; i++) {
        const gap = i < all.length ? all[i][0] - all[i - 1][0] : 0;
        if (i < all.length && all[i][1] !== all[i - 1][1] && gap >= cfg.lo && gap <= cfg.hi) continue;
        if (i - from >= cfg.min) out.push({ a: all[from][0], b: all[i - 1][0], low, d });
        from = i;
      }
    }
  }
  return out.sort((x, y) => x.a - y.a);
}

// Adds a session. evidence: { n: { measure: times played }, h: { "measure:midi:start:low:d": times heard } }; spans: when the
// follower was in each bar ([{ measure, a, b }] in the order played, see clefs.js barSpans)
export function addTrillEvidence(evidence, score, spans, notes, cfg = TRILL_SETTINGS) {
  const out = { n: { ...(evidence && evidence.n) }, h: { ...(evidence && evidence.h) } }, ms = score.measures;
  const visits = [];
  for (const s of spans) {
    const l = visits[visits.length - 1];
    if (l && l.measure === s.measure && s.a - l.b <= 1) l.b = s.b; else visits.push({ ...s });
  }
  for (const s of visits) if (s.b - s.a >= cfg.visit) out.n[s.measure] = (out.n[s.measure] || 0) + 1;
  const last = {}; // when each was last heard: a trill caught in pieces counts once
  let i = 0;
  for (const x of heardTrills(notes, cfg)) {
    while (i < visits.length - 1 && visits[i + 1].a <= x.a) i++;
    if (!visits.length || x.a < visits[i].a || x.a > visits[i].b + 1) continue;
    let hit = null;
    for (let d = 0; d <= cfg.near; d++) {
      for (const q of d ? [visits[i].measure - d, visits[i].measure + d] : [visits[i].measure]) {
        const m = ms[q];
        if (!m || (m.notes.some((n) => n.midi === x.low) && m.notes.some((n) => n.midi === x.low + x.d))) continue; // (both notes are written: nothing is missing)
        for (const n of m.notes) if ((n.midi === x.low || n.midi === x.low + x.d) && n.length >= cfg.long && (!hit || n.length > hit.n.length + 0.5)) hit = { q, n };
      }
    }
    if (!hit) continue;
    const key = [hit.q, hit.n.midi, hit.n.start, x.low, x.d].join(":");
    if (!(x.a - last[key] < 2)) out.h[key] = (out.h[key] || 0) + 1;
    last[key] = x.b;
  }
  return out;
}

// What the evidence says: [{ measure, midi, start, low, d }], the written note that is trilled. In a passage printed twice
// and read alike, a place hardly played yet takes what the other one has, so they stay copies of each other
export function trillFixes(score, evidence, cfg = TRILL_SETTINGS) {
  const out = new Map(), ms = score.measures, near = (k) => Math.max(evidence.n[k - 1] || 0, evidence.n[k] || 0, evidence.n[k + 1] || 0);
  const noteAt = (k, midi, start) => ms[k] && ms[k].notes.find((n) => n.midi === midi && Math.abs(n.start - start) < 0.01);
  for (const [key, times] of Object.entries(evidence.h)) {
    const [measure, midi, start, low, d] = key.split(":").map(Number);
    if (times < cfg.minPasses || times < cfg.share * near(measure) || !noteAt(measure, midi, start)) continue;
    out.set(key, { measure, midi, start, low, d });
  }
  if (out.size) {
    const copies = copiesIn(score);
    for (const f of [...out.values()]) ms.forEach((_, k) => {
      const key = [k, f.midi, f.start, f.low, f.d].join(":");
      if (k !== f.measure && !out.has(key) && (evidence.n[k] || 0) < cfg.minPasses && copies(k, f.measure) && noteAt(k, f.midi, f.start)) out.set(key, { ...f, measure: k });
    });
  }
  return [...out.values()].sort((a, b) => a.measure - b.measure || a.start - b.start || a.low - b.low);
}

// The score with those trills written out (a copy; the score itself is left alone), over the bars a tied note goes on
export function applyTrills(score, fixes, cfg = TRILL_SETTINGS) {
  if (!fixes || !fixes.length) return score;
  const measures = score.measures.map((m) => ({ ...m, notes: [...m.notes] }));
  for (const f of fixes) {
    const first = score.measures[f.measure], note = first && first.notes.find((n) => n.midi === f.midi && Math.abs(n.start - f.start) < 0.01);
    if (!note) continue;
    let left = note.length, at = note.start;
    for (let k = f.measure; left > 0.2 && k < measures.length; k++, at = 0) {
      const m = measures[k], to = Math.min(m.quarters || 4, at + left);
      m.notes = m.notes.filter((n) => !((n.midi === f.low || n.midi === f.low + f.d) && n.start >= at - 0.01 && n.start < to));
      for (let i = 0, t = at; t < to - 0.001; i++, t += cfg.step) m.notes.push({ midi: f.low + (i % 2 ? f.d : 0), start: t, length: cfg.step, measure: k, part: note.part, staff: note.staff });
      m.notes.sort((a, b) => a.start - b.start || a.midi - b.midi);
      left -= to - at;
    }
  }
  return { ...score, measures };
}
