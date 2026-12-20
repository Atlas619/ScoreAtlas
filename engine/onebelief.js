// One estimate of where the pianist is (the "one follower" plan, docs/superpowers/specs/2026-12-19-one-follower-design.md).
//
// A probability for every (coarse place, tempo) pair, updated every half second of playing. Between updates the pianist
// moves the way pianists do: on at their tempo (a little faster or slower), holds a note, or restarts: the same bar or a
// few bars back, the start of the line, the line before, the page, the piece, a place they already restarted from this
// session, and very rarely anywhere. After a pause the restarts are much likelier. The evidence is the same the follower
// already has: how well the last seconds of sound fit each place (the search's row against its background) and, when
// notes come in, how well the notes fit. The pianist's own page flips and "I'm here" count as strong evidence.
//
// Written copies of a passage get the same evidence, so they share the probability; between them the pianist model
// decides (the copy right after where they just were), which is what the follower's copy rules do by hand today.
// Nothing here decides what is shown: engine/oneshow.js does that.

import { FRAME_RATE } from "./features.js";

export const ONE_SETTINGS = {
  tempos: [0.5, 0.71, 1, 1.41, 2], // tempo states, times the reference's tempo
  spread: 0.15, // within a tempo state the pianist moves this much faster or slower
  tempoStep: 0.05, // share of each tempo state moving to a neighboring one each update
  stay: 0.1, // share holding still (a long note, a fermata)
  // restarts per update while playing (each a share of the belief where the pianist is):
  back: [0.004, 0.004, 0.004, 0.003, 0.003, 0.002, 0.002, 0.001, 0.001], // to the start of this bar, 1..8 bars back
  lineStart: 0.004, // the start of this line
  prevLineStart: 0.002, // the start of the line before
  pageStart: 0.002, // the start of this page
  pieceStart: 0.001, // the start of the piece
  restartMemory: 0.002, // a place this session already restarted from
  floor: 0.002, // anywhere (the page showing `pageB` times likelier)
  pageB: 10,
  pauseBoost: 8, // after a pause, restarts this many times likelier
  flipWeight: 20, // the pianist turned to a page: its places this many times likelier at once ...
  flipMix: 0.6, // ... with this share of the belief spread over that page (they may start anywhere on it) ...
  flipEach: 2, // ... and, while they play the next `flipHold` seconds, this much likelier at every update (copies
  flipHold: 10, //     of a passage elsewhere stay behind; a place elsewhere that clearly fits better still wins)
  tauSound: 0.1, // evidence: exp(-(row / background) / tauSound)
  tauNotes: 0.05, // evidence: exp(-(cost - lowest) / tauNotes)
  backSeconds: [0, 2, 4, 6, 8, 10, 12, 14, 16], // restarts for a taught lesson (no bars): this many seconds back
  window: 2, // seconds: the belief within this of the likeliest place counts as its confidence
  copyShare: 1, // copies of a passage (setCopies) share their evidence: each place fits as well as its best copy
  //               (1: fully; 0: off). A passage read a little differently in one place says nothing about which copy
  //               the pianist plays: the pianist model (where they just were) decides.
  copyHold: 0, // copies share only once this many seconds have been played since the last pause (0: always): a
  //              pianist who restarts may go to either copy; one who plays on stays on theirs
  copyMinBars: 8, // ... only copies at least this many bars apart (a passage's own bars a few apart stay told apart)
  shownEach: 1, // the page showing (setPage): its places this much likelier at every update (1: off) ...
  shownNext: false, // ... and the next page's too
  goodSound: 0, // places fitting the sound under this share of the background all count alike (0: off): which of
  //               them the pianist plays is left to the pianist model, as today's follower holds a place tracked well
  goodNotes: 0, // the same for notes: within this of the lowest cost all count alike
};

const RESTARTS = ["lineStart", "prevLineStart", "pageStart", "pieceStart", "restartMemory"];

export class OneBelief {
  // searcher: the follower's Searcher (or anything with coarse.length, coarse.sound, endFrame, first, factor);
  // lesson: the flattened lesson (follower.js flatten: pageAt, played, startOf, order, layout)
  constructor(searcher, lesson, settings = {}) {
    const cfg = (this.cfg = { ...ONE_SETTINGS, ...settings });
    const M = searcher.coarse.length, T = cfg.tempos.length;
    this.se = searcher;
    this.M = M;
    this.T = T;
    this.b = new Float64Array(M * T);
    this.nb = new Float64Array(M * T);
    this.cs = new Float64Array(M + 1);
    this.pm = new Float64Array(M); // the belief over places (tempos added up)
    this.lik = new Float64Array(M);
    // the page and played bar of each place
    this.page = new Int32Array(M);
    this.bar = new Int32Array(M).fill(-1);
    const played = lesson.played;
    for (let c = 0; c < M; c++) {
      const f = searcher.endFrame[c];
      this.page[c] = lesson.pageAt ? lesson.pageAt[f] : 1;
      if (played && played[f] >= 0) this.bar[c] = played[f];
    }
    this.order = lesson.order || null;
    this.buildBars(lesson);
    this.copyOff = null;
    this.shown = null;
    this.prior = new Float64Array(M);
    this.setPage(null);
    const tm = cfg.tempos.map((t) => (t === 1 ? 4 : 1)); // start: likeliest at the reference's tempo
    const ts = tm.reduce((a, b) => a + b, 0);
    for (let t = 0; t < T; t++) for (let c = 0; c < M; c++) this.b[t * M + c] = (this.prior[c] * tm[t]) / ts;
    this.pauseDue = true;
    this.flipPage = null;
    this.flipLeft = 0;
    this.memory = []; // bars this session restarted from
    this.recordNext = true;
    this.updates = 0;
  }

  // bars in played order: where each starts (coarse), its line's and page's first bar, its section
  buildBars(lesson) {
    const { M, se, bar } = this;
    const K = bar.reduce((m, k) => Math.max(m, k + 1), 0);
    this.K = K;
    const start = new Int32Array(K).fill(-1), section = new Int32Array(K).fill(-1);
    for (let c = 0; c < M; c++) {
      const k = bar[c];
      if (k >= 0 && start[k] < 0) { start[k] = c; section[k] = se.first[c]; }
    }
    // a bar that never shows up as a place (too short for a coarse step): take the next bar's start
    for (let k = K - 1; k >= 0; k--) if (start[k] < 0) { start[k] = k + 1 < K ? start[k + 1] : M - 1; section[k] = se.first[start[k]]; }
    const pageOf = (k) => this.page[start[k]];
    const box = (k) => (lesson.layout && lesson.order ? lesson.layout[lesson.order[k]] : null);
    const lineStart = new Int32Array(K), pageStart = new Int32Array(K);
    for (let k = 0; k < K; k++) {
      const newSection = k === 0 || section[k] !== section[k - 1];
      let newLine = newSection, newPage = newSection || pageOf(k) !== pageOf(k - 1);
      if (!newLine) {
        const a = box(k - 1), b = box(k);
        if (a && b) newLine = a.page !== b.page || Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) < 0.5 * Math.min(a.y1 - a.y0, b.y1 - b.y0);
        else newLine = newPage || (k - lineStart[k - 1]) % 4 === 0;
      }
      if (newPage) newLine = true;
      lineStart[k] = newLine ? k : lineStart[k - 1];
      pageStart[k] = newPage ? k : pageStart[k - 1];
    }
    Object.assign(this, { barStart: start, barSection: section, lineStart, pageStart, barMass: new Float64Array(K), dest: new Float64Array(K) });
  }

  // copies of a passage: groups[measure] = [measures with the same (or nearly the same) notes]. Every place gets, as its
  // copies, the places at the same share of each played pass of those measures (and of other passes of its own measure).
  setCopies(groups) {
    const { M, K, barStart, barSection } = this, order = this.order;
    if (!groups || !K || !order) { this.copyOff = null; return; }
    const passes = new Map(); // measure -> played bars
    for (let k = 0; k < K; k++) { const m = order[k]; if (!passes.has(m)) passes.set(m, []); passes.get(m).push(k); }
    const end = (k) => (k + 1 < K && barSection[k + 1] === barSection[k] ? barStart[k + 1] : this.sectionEnd(barStart[k]));
    const off = new Int32Array(M + 1), list = [];
    for (let c = 0; c < M; c++) {
      off[c] = list.length;
      const k = this.bar[c];
      if (k < 0) continue;
      const m = order[k], far = (groups[m] || []).filter((x) => Math.abs(x - m) >= this.cfg.copyMinBars);
      const others = new Set([...far.flatMap((x) => passes.get(x) || []), ...(passes.get(m) || [])]);
      others.delete(k);
      if (!others.size) continue;
      const a = barStart[k], len = Math.max(1, end(k) - a), share = (c - a) / len;
      for (const k2 of others) { const a2 = barStart[k2], len2 = Math.max(1, end(k2) - a2); list.push(Math.min(M - 1, a2 + Math.round(share * len2))); }
    }
    off[M] = list.length;
    this.copyOff = off;
    this.copyList = Int32Array.from(list);
    this.shared = new Float64Array(M);
  }

  sectionEnd(c) { const f = this.se.first[c]; let e = c; while (e + 1 < this.M && this.se.first[e + 1] === f) e++; return e + 1; }

  // a row with each place's cost lowered toward its best copy's (copyShare)
  share(row) {
    const { copyOff: off, copyList: list, M } = this, w = this.cfg.copyShare;
    if (!off || !(w > 0)) return row;
    if (this.cfg.copyHold > 0 && this.sincePause < this.cfg.copyHold * FRAME_RATE) return row; // a restart may go to either copy
    const out = this.shared;
    for (let c = 0; c < M; c++) {
      let v = row[c];
      for (let i = off[c]; i < off[c + 1]; i++) if (row[list[i]] < v) v = row[list[i]];
      out[c] = row[c] - w * (row[c] - v);
    }
    return out;
  }

  // the page showing: restarts "anywhere" favor it
  setPage(page) {
    if (page === this.shown && this.priorSum) return;
    this.shown = page;
    const { M, se, cfg } = this;
    const snd = se.coarse.sound;
    let s = 0;
    for (let c = 0; c < M; c++) {
      let v = !snd || snd[c] ? 1 : 0.05;
      if (page != null && this.page[c] === page) v *= 1 + cfg.pageB;
      this.prior[c] = v;
      s += v;
    }
    for (let c = 0; c < M; c++) this.prior[c] /= s || 1;
    this.priorSum = 1;
  }

  pause() { this.pauseDue = true; this.recordNext = true; this.sincePause = 0; }

  // the pianist turned to a page: their places are likelier, and they are about to start somewhere
  flip(page) {
    const { M, T, b, cfg } = this;
    this.setPage(page);
    const tm = this.tempoMarginal();
    let onPage = 0;
    for (let c = 0; c < M; c++) if (this.page[c] === page) onPage += this.prior[c];
    let s = 0;
    for (let t = 0; t < T; t++) for (let c = 0; c < M; c++) {
      const i = t * M + c, here = this.page[c] === page;
      b[i] = (1 - cfg.flipMix) * b[i] * (here ? cfg.flipWeight : 1) + (here && onPage > 0 ? (cfg.flipMix * this.prior[c] * tm[t]) / onPage : 0);
      s += b[i];
    }
    if (s > 0) for (let i = 0; i < b.length; i++) b[i] /= s;
    this.flipPage = page;
    this.flipLeft = cfg.flipHold * FRAME_RATE; // frames of playing
    this.pause();
  }

  // "I'm here": all of the belief at coarse place c (a little left everywhere)
  tellPlace(c) {
    const { M, T, b } = this;
    const tm = this.tempoMarginal();
    for (let t = 0; t < T; t++) for (let j = 0; j < M; j++) b[t * M + j] = 0.01 * this.prior[j] * tm[t] + (j === c ? 0.99 * tm[t] : 0);
    this.recordNext = false;
    this.remember(this.bar[c]);
  }

  tempoMarginal() {
    const { M, T, b } = this, tm = new Float64Array(T);
    let s = 0;
    for (let t = 0; t < T; t++) { let v = 0; for (let c = 0; c < M; c++) v += b[t * M + c]; tm[t] = v; s += v; }
    for (let t = 0; t < T; t++) tm[t] = s > 0 ? tm[t] / s : 1 / T;
    return tm;
  }

  remember(k) {
    if (k < 0 || this.memory.some((m) => Math.abs(m - k) <= 1)) return;
    this.memory.push(k);
    if (this.memory.length > 12) this.memory.shift();
  }

  // frames: frames of playing since the last update (0: nothing played: nothing changes); row/background: the sound
  // search's cost per coarse place; notes: { row, lowest, lag } from the note matcher when a look came in (lag: frames of
  // playing between the end of the notes heard and now)
  update({ frames = 0, row = null, background = 1, notes = null } = {}) {
    const { M, T, cfg, se } = this;
    if (!(frames > 0)) return this.estimate();
    this.sincePause = (this.sincePause ?? Infinity) + frames;
    this.updates++;
    let b = this.b, nb = this.nb;
    const first = se.first, cs = this.cs;
    const boost = this.pauseDue ? cfg.pauseBoost : 1;
    // the restart shares (back[], line, page, piece, memory, floor) and what stays to move on
    const backW = cfg.back.map((w) => w * boost);
    const rW = Object.fromEntries(RESTARTS.map((k) => [k, cfg[k] * boost]));
    if (!this.memory.length) rW.restartMemory = 0;
    const floorW = cfg.floor * boost;
    const jumpTotal = backW.reduce((a, w) => a + w, 0) + RESTARTS.reduce((a, k) => a + rW[k], 0) + floorW;
    const move = Math.max(0, 1 - jumpTotal - cfg.stay);
    // 1. motion: each tempo state moves on by frames / factor × tempo coarse places (±spread)
    const n = frames / se.factor;
    for (let t = 0; t < T; t++) {
      const o = t * M, d = n * cfg.tempos[t];
      const lo = Math.max(0, Math.floor(d * (1 - cfg.spread))), hi = Math.max(lo, Math.ceil(d * (1 + cfg.spread)));
      cs[0] = 0;
      for (let c = 0; c < M; c++) cs[c + 1] = cs[c] + b[o + c];
      for (let c = 0; c < M; c++) {
        const a0 = Math.max(first[c], c - hi), a1 = c - lo;
        const moved = a1 >= a0 ? (cs[a1 + 1] - cs[a0]) / (hi - lo + 1) : 0;
        nb[o + c] = move * moved + cfg.stay * b[o + c];
      }
    }
    // 2. tempo drifts to a neighboring state
    if (cfg.tempoStep > 0 && T > 1) {
      const step = cfg.tempoStep / 2, v = new Float64Array(T);
      for (let c = 0; c < M; c++) {
        for (let t = 0; t < T; t++) v[t] = nb[t * M + c];
        for (let t = 0; t < T; t++) {
          let x = v[t];
          if (t > 0) x += step * (v[t - 1] - v[t]);
          if (t + 1 < T) x += step * (v[t + 1] - v[t]);
          nb[t * M + c] = x;
        }
      }
    }
    // 3. restarts, from the belief per bar (tempos added up), each to the first place of its bar; a taught lesson (no
    //    bars) goes back by seconds instead
    const pm = this.pm;
    for (let c = 0; c < M; c++) { let v = 0; for (let t = 0; t < T; t++) v += b[t * M + c]; pm[c] = v; }
    const tm = this.tempoMarginal();
    const add = new Float64Array(M);
    const { K } = this;
    if (K > 0) {
      const mass = this.barMass.fill(0), dest = this.dest.fill(0);
      let loose = 0; // belief on places with no bar (a taught section beside the sheet music)
      for (let c = 0; c < M; c++) { const k = this.bar[c]; if (k >= 0) mass[k] += pm[c]; else loose += pm[c]; }
      const sec = this.barSection, same = (a, k) => a >= 0 && sec[a] === sec[k];
      for (let k = 0; k < K; k++) {
        const m = mass[k];
        if (!(m > 0)) continue;
        for (let d = 0; d < backW.length; d++) if (same(k - d, k)) dest[k - d] += m * backW[d];
        dest[this.lineStart[k]] += m * rW.lineStart;
        const pl = this.lineStart[k] - 1;
        if (same(pl, k)) dest[this.lineStart[pl]] += m * rW.prevLineStart;
        dest[this.pageStart[k]] += m * rW.pageStart;
        dest[0] += m * rW.pieceStart;
        if (this.memory.length) for (const r of this.memory) dest[r] += (m * rW.restartMemory) / this.memory.length;
      }
      for (let k = 0; k < K; k++) if (dest[k] > 0) add[this.barStart[k]] += dest[k];
      if (loose > 0) for (let c = 0; c < M; c++) if (this.bar[c] < 0) add[c] += pm[c] * (jumpTotal - floorW); // taught parts: stay put
    } else {
      const sec = (j) => first[j];
      for (let c = 0; c < M; c++) {
        const m = pm[c];
        if (!(m > 0)) continue;
        for (let d = 0; d < cfg.backSeconds.length; d++) {
          const j = c - Math.round((cfg.backSeconds[d] * FRAME_RATE) / se.factor);
          add[j >= sec(c) ? j : sec(c)] += m * (backW[d] || 0);
        }
        add[sec(c)] += m * (rW.lineStart + rW.prevLineStart + rW.pageStart + rW.pieceStart + rW.restartMemory);
      }
    }
    for (let c = 0; c < M; c++) add[c] += floorW * this.prior[c];
    for (let t = 0; t < T; t++) for (let c = 0; c < M; c++) if (add[c] > 0) nb[t * M + c] += add[c] * tm[t];
    // 4. evidence
    const lik = this.lik.fill(1);
    if (row) {
      const bg = background > 0 ? background : 1, r = this.share(row);
      for (let c = 0; c < M; c++) lik[c] = Math.exp(-Math.max(0, r[c] / bg - cfg.goodSound) / cfg.tauSound);
    }
    if (this.flipLeft > 0) {
      for (let c = 0; c < M; c++) if (this.page[c] === this.flipPage) lik[c] *= cfg.flipEach;
      this.flipLeft -= frames;
    }
    // the page showing (setPage): the pianist reads it, so its places (and the next page's) are a little likelier
    if (cfg.shownEach > 1 && this.shown != null) {
      for (let c = 0; c < M; c++) if (this.page[c] === this.shown || (cfg.shownNext && this.page[c] === this.shown + 1)) lik[c] *= cfg.shownEach;
    }
    // notes: they describe the playing up to `lag` frames ago (a transcriber needs sound after a note), so a place's
    // note fit is the fit of where that place's pianist was then: lag frames back at its tempo
    let nl = null;
    if (notes && notes.row) {
      const lo = Number.isFinite(notes.lowest) ? notes.lowest : Math.min(...notes.row), r = this.share(notes.row);
      const ev = (v) => Math.exp(-Math.max(0, v - lo - cfg.goodNotes) / cfg.tauNotes);
      if (notes.lag > 0) {
        nl = this.noteLik || (this.noteLik = new Float64Array(M * T));
        for (let t = 0; t < T; t++) {
          const d = Math.round((notes.lag / se.factor) * cfg.tempos[t]);
          for (let c = 0; c < M; c++) nl[t * M + c] = ev(r[Math.max(first[c], c - d)]);
        }
      } else for (let c = 0; c < M; c++) lik[c] *= ev(r[c]);
    }
    let s = 0;
    for (let t = 0; t < T; t++) for (let c = 0; c < M; c++) { const i = t * M + c; const v = nb[i] * lik[c] * (nl ? nl[i] : 1); nb[i] = v; s += v; }
    if (!(s > 0) || !Number.isFinite(s)) {
      for (let t = 0; t < T; t++) for (let c = 0; c < M; c++) nb[t * M + c] = this.prior[c] * tm[t];
      s = 1;
    }
    for (let i = 0; i < nb.length; i++) nb[i] /= s;
    this.b = nb;
    this.nb = b;
    this.pauseDue = false;
    const est = this.estimate();
    if (this.recordNext && est && est.conf >= 0.6) { this.remember(this.bar[est.coarse]); this.recordNext = false; }
    return est;
  }

  // the belief within `seconds` of coarse place c
  massNear(c, seconds = this.cfg.window) {
    const { M, T, se, b } = this;
    const r = Math.max(1, Math.round((seconds * FRAME_RATE) / se.factor));
    let m = 0;
    for (let j = Math.max(se.first[c], c - r); j <= Math.min(M - 1, c + r); j++) for (let t = 0; t < T; t++) m += b[t * M + j];
    return m;
  }

  // share of the belief on each page
  pageMass() {
    const { M, T, b } = this, out = new Map();
    for (let c = 0; c < M; c++) {
      let v = 0;
      for (let t = 0; t < T; t++) v += b[t * M + c];
      out.set(this.page[c], (out.get(this.page[c]) || 0) + v);
    }
    return out;
  }

  // the likeliest place: { coarse, frame, conf (share within `window` s), tempo (its likeliest tempo) }
  estimate() {
    const { M, T, se, b, cfg } = this, pm = this.pm, cs = this.cs;
    for (let c = 0; c < M; c++) { let v = 0; for (let t = 0; t < T; t++) v += b[t * M + c]; pm[c] = v; }
    cs[0] = 0;
    for (let c = 0; c < M; c++) cs[c + 1] = cs[c] + pm[c];
    const r = Math.max(1, Math.round((cfg.window * FRAME_RATE) / se.factor));
    let best = -1, bestMass = -1;
    for (let c = 0; c < M; c++) {
      if (pm[c] < 1e-12) continue;
      const lo = Math.max(se.first[c], c - r), hi = Math.min(M - 1, c + r);
      const m = cs[hi + 1] - cs[lo];
      if (m > bestMass) { bestMass = m; best = c; }
    }
    if (best < 0) return null;
    const lo = Math.max(se.first[best], best - r), hi = Math.min(M - 1, best + r);
    let top = best;
    for (let c = lo; c <= hi; c++) if (pm[c] > pm[top]) top = c;
    let bt = 0, bv = -1;
    for (let t = 0; t < T; t++) { let v = 0; for (let c = lo; c <= hi; c++) v += b[t * M + c]; if (v > bv) { bv = v; bt = t; } }
    return { coarse: top, frame: se.endFrame[top], conf: bestMass, tempo: cfg.tempos[bt] };
  }
}
