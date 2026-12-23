// Trills the reader left out, learned from the pianist's playing (2026-12-23). The reader finds next to none of the trill
// signs in a scan, and in a cadenza a long note's trill can be all that tells a passage from the place its theme came from
// (the owner's Schumann concerto). Where a long written note is again and again heard alternating quickly with the note a
// half or whole step above it, the follower's own copy of the music gets the trill. Only that copy changes, as with the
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

// A note's time and length in its bar; in a bar read too long, the evenly spread ones (fitMeters), alike in two printings
const at = (n) => (n.even ? n.even[0] : n.start), lasts = (n) => (n.even ? n.even[1] : n.length);
const noteAt = (m, midi, start) => m && m.notes.find((n) => n.midi === midi && Math.abs(at(n) - start) < 0.01);

// Whether a bar has the two notes in turn, quickly, at least twice over
function writtenOut(m, low, d) {
  const two = m.notes.filter((n) => n.midi === low || n.midi === low + d).sort((x, y) => at(x) - at(y));
  for (let i = 1, run = 1; i < two.length; i++) {
    run = two[i].midi !== two[i - 1].midi && at(two[i]) - at(two[i - 1]) <= 0.51 ? run + 1 : 1;
    if (run >= 4) return true;
  }
  return false;
}

// Adds a session. evidence: { n: { measure: times played }, h: { "measure:low:start:d": times heard } }; spans: when the
// follower was in each bar ([{ measure, a, b }] in the order played, see clefs.js barSpans)
export function addTrillEvidence(evidence, score, spans, notes, cfg = TRILL_SETTINGS) {
  const out = { n: { ...(evidence && evidence.n) }, h: { ...(evidence && evidence.h) } }, ms = score.measures;
  const visits = [];
  for (const s of spans) {
    const l = visits[visits.length - 1];
    if (l && l.measure === s.measure && s.a - l.b <= 1) l.b = s.b; else visits.push({ ...s });
  }
  for (const s of visits) if (s.b - s.a >= cfg.visit) out.n[s.measure] = (out.n[s.measure] || 0) + 1;
  const last = {}; // where and when each was last heard: a trill caught in pieces counts once
  let i = 0;
  for (const x of heardTrills(notes, cfg)) {
    while (i < visits.length - 1 && visits[i + 1].a <= x.a) i++;
    if (!visits.length || x.a < visits[i].a || x.a > visits[i].b + 1) continue;
    let hit = null;
    for (let d = 0; d <= cfg.near && !hit; d++) { // the nearest bar that explains it, rather the one before
      const bars = [...new Set([visits[i].measure - d, visits[i].measure + d])].filter((q) => ms[q]);
      if (bars.some((q) => writtenOut(ms[q], x.low, x.d))) break; // nothing is missing
      for (const q of bars) for (const n of ms[q].notes) if (n.midi === x.low && lasts(n) >= cfg.long && (!hit || lasts(n) > lasts(hit.n) + 0.5)) hit = { q, n };
    }
    if (!hit) continue;
    const key = [hit.q, x.low, at(hit.n), x.d].join(":"), l = last[key];
    if (!l || (l.i !== i && x.a - l.b >= 2)) out.h[key] = (out.h[key] || 0) + 1;
    last[key] = { i, b: x.b };
  }
  return out;
}

// What the evidence says: [{ measure, low, start, d }]: the written note, and how far above it the other one is. A passage printed twice and
// read alike is judged as one, so both places stay copies of each other
export function trillFixes(score, evidence, cfg = TRILL_SETTINGS) {
  const best = new Map(), ms = score.measures, copies = copiesIn(score);
  const plays = (k) => { let n = 0; for (let q = k - cfg.near; q <= k + cfg.near; q++) n = Math.max(n, evidence.n[q] || 0); return n; };
  for (const key of Object.keys(evidence.h)) {
    const [measure, low, start, d] = key.split(":").map(Number);
    const places = ms.map((_, k) => k).filter((k) => copies(k, measure) && noteAt(ms[k], low, start));
    const times = places.reduce((n, k) => n + (evidence.h[[k, low, start, d].join(":")] || 0), 0), played = places.reduce((n, k) => n + plays(k), 0);
    if (times < cfg.minPasses || played < cfg.minPasses || times < cfg.share * played) continue;
    for (const k of places) {
      const note = [k, low, start].join(":"), old = best.get(note);
      if (!old || times > old.times) best.set(note, { times, fix: { measure: k, low, start, d } }); // (trilled with a half step, later with a whole one: what is played most)
    }
  }
  return [...best.values()].map((x) => x.fix).sort((a, b) => a.measure - b.measure || a.start - b.start || a.low - b.low);
}

// The score with those trills written out (a copy; the score itself is left alone), over the bars a tied note goes on
export function applyTrills(score, fixes, cfg = TRILL_SETTINGS) {
  if (!fixes || !fixes.length) return score;
  const measures = score.measures.map((m) => ({ ...m, notes: [...m.notes] }));
  for (const f of fixes) {
    const note = noteAt(score.measures[f.measure], f.low, f.start);
    if (!note) continue;
    let left = lasts(note);
    for (let k = f.measure; left > 0.2 && k < measures.length; k++) {
      const m = measures[k], q = m.quarters || 4, first = k === f.measure;
      // in a bar read too long, lengths were squeezed too (fitMeters): there it goes on to the hand's next note
      const till = (when) => (first && note.even ? Math.min(q, ...score.measures[k].notes.filter((x) => x.staff === note.staff && at(x) > at(note) + 0.05).map(when)) : 0);
      const e = first ? at(note) : 0, eLong = Math.min(q - e, Math.max(left, till(at) - e)), from = first ? note.start : 0, long = first ? Math.min(q - from, Math.max(note.length, till((x) => x.start) - from)) : eLong;
      const n = Math.max(1, Math.round(eLong / cfg.step));
      m.notes = m.notes.filter((x) => !((x.midi === f.low || x.midi === f.low + f.d) && x.start >= from - 0.01 && x.start < from + long));
      for (let i = 0; i < n; i++) m.notes.push({ midi: f.low + (i % 2 ? f.d : 0), start: from + (i * long) / n, length: long / n, ...(note.even && { even: [e + (i * eLong) / n, eLong / n] }), measure: k, part: note.part, staff: note.staff });
      m.notes.sort((a, b) => a.start - b.start || a.midi - b.midi);
      left -= eLong;
      if (eLong <= 0) break;
    }
  }
  return { ...score, measures };
}
