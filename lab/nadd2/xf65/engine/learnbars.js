// Bars the reader got badly wrong, learned from the pianist's playing (2026-12-22). Where a scan was read under half right the
// follower is lost on a far-off place in about a quarter of the moments, against 3% where it was read well. The follower
// is never sure of its place inside such a bar, so it is learned from outside: a bar heard as written is an anchor, and
// what was played between two anchors a few bars apart, in about the time those bars take, belongs to the bars between
// them. After a few times through, a bar whose written notes are rarely among those heard there takes the notes heard most
// of the time instead. Only the follower's own copy of the music changes (both hands); nothing is drawn differently, and
// Check my notes and Hear the music keep the reading.
import { playOrder, sameBars } from "./score.js";

export const BAR_SETTINGS = {
  gap: 6, // anchors at most this many bars apart (bars between them)
  anchor: 0.6, // a bar heard as written: at least this match between its notes and those heard (F1 on different pitches)
  early: 1.75, after: 0.5, // how far from the follower's own clock an anchor may really begin (bars before, bars after)
  off: 0.25, // a written note counts as heard at its place up to this far off (in bars; nearer counts more)
  placed: 0.35, // ... and this much of the bar must be heard at its place
  slow: 1.4, fast: 0.7, // time between the anchors against the usual time of so much music (else a stop, a skip, a restart)
  nearby: 0.8, inside: 0.75, // written notes heard within a bar of here but less of them here: the wrong place
  minPasses: 3, // times through before anything is learned
  bad: 0.55, // ... and the written notes match what was heard less than this on average
  against: 0.5, // never when it was also heard as written about this often (against the times through learned from)
  share: 0.7, // a note belongs to the bar when it was heard in this share of the times through
  hand: 0.75, // one hand's notes match what was heard this well: practiced alone, as written
  kept: 0.25, // a written note heard in at least this share of them stays (hands are often practiced apart)
  minNotes: 4, // different notes the learned bar must have
  agree: 0.7, // ... which make up at least this share of all that was heard there (the times through agree with each other)
  keep: 24, // places kept for each note
};

const LEAD = 0.05; // a bar is listened to from this much of it early (first notes a little ahead)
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
  if (!written.size || !at.size) return 0;
  let both = 0;
  for (const p of at.keys()) if (written.has(p)) both++;
  return (2 * both) / (written.size + at.size);
}

// Where a well-read bar really began: the follower's own clock is often late by part of a bar (or a whole short one). Its written
// notes, laid out over the usual time, moved to where most of them were heard: { t, fit (0..1) }
function placeOf(m, notes, guess, len, cfg) {
  const q = quarters(m), W = new Map();
  for (const n of m.notes) W.set(`${n.midi}|${n.start}`, n);
  const at = new Map();
  let lo = 0, hi = notes.length;
  const from = guess - (cfg.early + 0.3) * len, to = guess + (cfg.after + 1.3) * len;
  while (lo < hi) { const x = (lo + hi) >> 1; if (notes[x].t < from) lo = x + 1; else hi = x; }
  for (let j = lo; j < notes.length && notes[j].t < to; j++) { const n = notes[j]; if (!at.has(n.midi)) at.set(n.midi, []); at.get(n.midi).push(n.t); }
  let best = { t: guess, fit: 0 };
  for (let k = -Math.round(cfg.early * 16); k <= Math.round(cfg.after * 16); k++) {
    const t = guess + (k * len) / 16;
    let sum = 0;
    for (const n of W.values()) {
      let d = Infinity;
      for (const x of at.get(n.midi) || []) d = Math.min(d, Math.abs(x - t - (n.start / q) * len));
      sum += Math.max(0, 1 - d / (cfg.off * len)) ;
    }
    const fit = sum / W.size - 0.01 * Math.abs(k) / 16;
    if (fit > best.fit) best = { t, fit };
  }
  return best;
}

// The bars played between two others, as the play order has them (a first ending is left out the second time): the ways
// from one to the other with at most gap bars between
function waysBetween(order, from, to, gap) {
  const ways = new Map();
  for (let p = 0; p < order.length; p++) {
    if (order[p] !== from) continue;
    for (let q = p + 1; q <= p + gap + 1 && q < order.length; q++) if (order[q] === to) { const w = [...order.slice(p + 1, q)]; ways.set(w.join(), w); break; }
  }
  return [...ways.values()];
}

// Adds a session. evidence: { measure: { n (times through), c (times heard as written), h: { midi: [times heard, notes heard, places…] } } }; spans: when the
// follower was in each bar ([{ measure, a, b }] in the order played, see clefs.js barSpans)
export function addBarEvidence(evidence, score, spans, notes, cfg = BAR_SETTINGS) {
  const ms = score.measures, W = ms.map(setOf), out = { ...evidence }, order = playOrder(score);
  const N = [...notes].sort((x, y) => x.t - y.t), sp = [];
  for (const s of spans) {
    const l = sp[sp.length - 1];
    if (!ms[s.measure]) continue;
    if (l && l.measure === s.measure && s.a - l.b <= 1) l.b = s.b; // (a flicker inside a bar)
    else sp.push({ ...s });
  }
  // the usual time of a quarter around span i: from one bar to the next
  const step = sp.map((s, i) => { const n = sp[i + 1]; return n && n.measure === s.measure + 1 && n.a - s.a > 0.2 ? (n.a - s.a) / quarters(ms[s.measure]) : 0; });
  const usualAt = (i) => {
    const near = [];
    for (let k = Math.max(0, i - 6); k <= Math.min(sp.length - 1, i + 6); k++) if (step[k]) near.push(step[k]);
    near.sort((x, y) => x - y);
    return near.length >= 3 ? near[near.length >> 1] : 0;
  };
  // the bars heard as written, with where they really began
  const good = [];
  sp.forEach((s, i) => {
    const m = ms[s.measure], u = usualAt(i), len = u * quarters(m);
    // (one or two written notes match by chance in a moment: there the follower must have been in most of the bar)
    s.asWritten = match(W[s.measure], heardIn(N, s.a, s.b)) >= cfg.anchor && (W[s.measure].size > 2 || (u > 0 && s.b - s.a >= 0.5 * len));
    if (!u || W[s.measure].size < 3) return;
    const p = placeOf(m, N, s.a, len, cfg);
    if (p.fit >= cfg.placed && match(W[s.measure], heardIn(N, p.t - LEAD * len, p.t + (1 - LEAD) * len)) >= cfg.anchor) if (!good.some((g) => g.measure === s.measure && Math.abs(g.t - p.t) < 0.5 * len)) good.push({ measure: s.measure, t: p.t, u, len });
  });
  // (a bar heard as written, in the follower's own place, speaks against having been misread: c)
  for (const s of sp) if (s.asWritten) out[s.measure] = { ...(out[s.measure] || { n: 0, h: {} }), c: ((out[s.measure] && out[s.measure].c) || 0) + 1 };
  good.sort((x, y) => x.t - y.t || x.measure - y.measure);
  const stretches = [];
  for (let i = 0; i < good.length; i++) {
    const g = good[i];
    // the anchor the playing goes on to. Lost in badly read bars, the follower often jumps to a look-alike place for a few
    // seconds: anchors that don't go on from here in the usual time are looked past
    let found = null;
    for (let j = i + 1; j < good.length && !found; j++) {
      const h = good[j], ways = waysBetween(order, g.measure, h.measure, cfg.gap);
      if (h.t - g.t > cfg.slow * g.u * 8 * (cfg.gap + 2)) break;
      if (ways.some((w) => !w.length) && h.t - g.t < 2 * g.len) break; // on to the next bar: nothing between
      let off = Infinity;
      for (const bars of ways) {
        const q = [g.measure, ...bars].reduce((x, r) => x + quarters(ms[r]), 0), pace = (h.t - g.t) / q / Math.sqrt(g.u * h.u);
        if (!bars.length || pace > cfg.slow || pace < cfg.fast || Math.abs(Math.log(pace)) >= off) continue;
        off = Math.abs(Math.log(pace));
        found = { from: g.t, a: g.t + ((h.t - g.t) * quarters(ms[g.measure])) / q, b: h.t, q: q - quarters(ms[g.measure]), bars };
      }
    }
    if (found) stretches.push(found);
  }
  // Stretches at the same time can't all be true. Backed up before going on: the same bars, and the time through is the one
  // that went on, not also the one given up. Other bars: a jump to a look-alike place, and the longer stretch is the true one
  const meet = (x, y) => x.from < y.b && y.from < x.b, went = [], kept = [];
  for (const x of [...stretches].reverse()) if (!went.some((y) => meet(x, y) && x.bars.some((r) => y.bars.includes(r)))) went.push(x);
  for (const x of went.sort((x, y) => y.q - x.q)) if (!kept.some((y) => meet(x, y))) kept.push(x);
  for (const { a, b, q, bars } of kept.sort((x, y) => x.a - y.a)) {
    let t = a;
    for (const r of bars) {
      const e = t + ((b - a) * quarters(ms[r])) / q, lead = LEAD * (e - t), old = out[r], rec = { ...old, n: (old ? old.n : 0) + 1, h: old ? { ...old.h } : {} };
      const here = heardIn(N, t - lead, e - lead), wide = (W[r].size > 2 ? 1 : 0.5) * (e - t), about = heardIn(N, t - wide, e + wide); // (one or two notes: only just outside, further off they turn up by chance)
      let inside = 0, near = 0;
      for (const p of W[r]) { if (here.has(p)) inside++; if (about.has(p)) near++; }
      // what is written was played, only not here: the bars are cut in the wrong place, nothing to learn from;
      // and a bar the follower heard as written in its place is no misread one
      if (sp.some((s) => s.asWritten && s.measure === r && s.a < e && s.b > t) || (near > 0 && near >= cfg.nearby * W[r].size && inside < cfg.inside * near)) { t = e; continue; }
      for (const [p, places] of here) {
        const x = rec.h[p] || [0, 0];
        rec.h[p] = [x[0] + 1, x[1] + places.length, ...[...x.slice(2), ...places.map((y) => Math.round(Math.max(0, y - LEAD) * 1000) / 1000)].slice(-cfg.keep)];
      }
      out[r] = rec;
      t = e;
    }
  }
  return out;
}

// Whether two bars are the same music printed twice: read alike, and the bar before or after too (two different bars can be
// misread as the same nonsense)
export function copiesIn(score) {
  const same = sameBars(score), ms = score.measures;
  const next = (i, k, d) => i + d >= 0 && k + d >= 0 && ms[i + d] && ms[i + d].notes.length > 0 && same[i + d] === same[k + d];
  return (i, k) => i === k || (same[i] === same[k] && (next(i, k, -1) || next(i, k, 1)));
}

// What the evidence says: [{ measure, n, notes: [{ midi, at (0..1 of the bar) }] }]. rests: measures printed as rests for the
// pianist (never learned)
export function barFixes(score, evidence, rests = null, cfg = BAR_SETTINGS) {
  const out = [], copies = copiesIn(score), heard = Object.keys(evidence).map(Number).filter((k) => evidence[k].c && score.measures[k]);
  // (written-out repeats are read alike: heard as written at one place speaks for the reading at the other)
  const asWritten = (k) => heard.reduce((n, i) => n + (copies(i, k) ? evidence[i].c : 0), 0);
  for (const k of Object.keys(evidence).map(Number).sort((a, b) => a - b)) {
    const e = evidence[k], m = score.measures[k];
    if (!m || e.n < cfg.minPasses || (rests && rests[k]) || asWritten(k) >= cfg.against * e.n) continue;
    const written = setOf(m);
    // the average match of a time through, from the counts
    const all = Object.values(e.h).reduce((s, x) => s + x[0], 0);
    const fits = (w) => (w.size ? [...w].reduce((s, p) => s + (e.h[p] ? 2 * e.h[p][0] : 0), 0) / (w.size * e.n + all) : 0);
    const hands = [...new Set(m.notes.map((n) => `${n.part}|${n.staff}`))].map((h) => new Set(m.notes.filter((n) => `${n.part}|${n.staff}` === h).map((n) => n.midi)));
    if (fits(written) >= cfg.bad || hands.some((w) => fits(w) >= cfg.hand)) continue;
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
    for (const n of m.notes) if (!learned.has(n.midi) && e.h[n.midi] && e.h[n.midi][0] >= Math.max(2, cfg.kept * e.n)) notes.push({ midi: n.midi, at: Math.min(n.even ? n.even[0] : n.start, q - 0.125) / q }); // (as read: applyBars finds it there)
    let agree = 0;
    for (const p of learned) agree += e.h[p][0];
    if (agree < cfg.agree * all) continue;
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

// The score with those bars as they are played (a copy; the score itself is left alone). In a passage
// printed twice and read alike, both places take the notes learned best, so they stay copies of each other
export function applyBars(score, fixes) {
  if (!fixes || !fixes.length) return score;
  const by = new Map(fixes.map((f) => [f.measure, f])), any = score.measures.find((m) => m.notes.length);
  const main = any ? any.notes[0].part : 0, copies = copiesIn(score);
  const copyOf = (i) => fixes.filter((f) => copies(i, f.measure)).sort((x, y) => y.n - x.n || x.measure - y.measure)[0];
  return {
    ...score,
    measures: score.measures.map((m, i) => {
      const own = by.get(i), top = copyOf(i), f = own && match(setOf(own), setOf(top)) < 0.8 ? own : top;
      if (!f) return m;
      const q = quarters(m), part = m.notes.length ? m.notes[0].part : main;
      const notes = f.notes.map((n) => m.notes.find((w) => w.midi === n.midi && Math.abs((w.even ? w.even[0] : w.start) - n.at * q) < 0.01) || { midi: n.midi, start: n.at * q, length: 0, measure: i, part, staff: n.midi >= 60 ? 1 : 2 });
      // (how long a note was held isn't known: until the next one of that hand)
      const until = (n) => Math.min(q, ...notes.filter((x) => x.staff === n.staff && x.start > n.start + 0.01).map((x) => x.start));
      return { ...m, quarters: q, notes: notes.map((n) => (n.length ? n : { ...n, length: Math.max(0.125, until(n) - n.start) })) };
    }),
  };
}
