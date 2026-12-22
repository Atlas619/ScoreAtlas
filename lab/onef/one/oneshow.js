// What the one follower shows (docs/superpowers/specs/2026-12-19-one-follower-design.md): the page and the bar, from
// the estimate (engine/onebelief.js), with a deliberate rule so a wrong page costs more than a late one:
//   - the next page: turned a little before its first bar, as soon as most of the belief is in the last `lead` seconds
//     of this page (at the pianist's tempo) or on the next page (never later than the turn would come anyway);
//   - any other page: only when it holds `leave` of the belief for a while that grows with the distance (a page back:
//     `dwellNear` s; `farPages` or more away: `dwellFar` s), so the page never changes while the belief wavers;
//   - the pianist's own turn: shown at once (`flipped`).
// The bar is the likeliest place on the page showing.

import { FRAME_RATE } from "./features.js";

export const SHOW_SETTINGS = { leave: 0.7, lead: 1.0, dwellNear: 0.6, dwellFar: 1.2, farPages: 2, sure: 0.5, copyStay: false, sharpOver: 0 };

export class OneShow {
  // belief: a OneBelief; page: the page showing when following starts
  constructor(belief, page = 1, settings = {}) {
    this.cfg = { ...SHOW_SETTINGS, ...settings };
    this.B = belief;
    this.page = page;
    this.cand = null;
    this.since = 0;
    // coarse steps from each place to the next page change ahead (within its section), and the page it changes to
    const { M, se } = belief, pg = belief.page;
    this.toNext = new Int32Array(M).fill(1 << 30);
    this.nextPage = new Int32Array(M).fill(-1);
    for (let c = M - 2; c >= 0; c--) {
      if (se.first[c + 1] !== se.first[c]) continue;
      if (pg[c + 1] !== pg[c]) { this.toNext[c] = 1; this.nextPage[c] = pg[c + 1]; }
      else if (this.toNext[c + 1] < 1 << 30) { this.toNext[c] = this.toNext[c + 1] + 1; this.nextPage[c] = this.nextPage[c + 1]; }
    }
  }

  // the pianist turned the page themselves
  flipped(page) { this.page = page; this.cand = null; }

  // after an update of the belief (est: its estimate): { page, coarse, sure, changed: "turn" | "jump" | null }
  // sharp: optionally a sharper belief's estimate over the same places (two beliefs: the soft one shown here decides the
  // page); when it is at least `sharpOver` sure (0: off) of a place on another page, that page is shown at once
  step(time, est, sharp = null) {
    const { cfg, B } = this;
    if (!est) return { page: this.page, coarse: -1, sure: false, changed: null };
    const pm = B.pm, mass = B.pageMass();
    let changed = null;
    // the next page, a little before it starts
    const next = this.page + 1;
    const lead = Math.round((cfg.lead * FRAME_RATE * (est.tempo || 1)) / B.se.factor);
    let ending = mass.get(next) || 0;
    for (let c = 0; c < B.M; c++) if (B.page[c] === this.page && this.nextPage[c] === next && this.toNext[c] <= lead) ending += pm[c];
    if (ending >= cfg.leave) { this.page = next; this.cand = null; changed = "turn"; }
    else {
      let best = this.page, bm = mass.get(this.page) || 0;
      if (cfg.estPage) { best = B.page[est.coarse]; bm = best === this.page ? bm : est.conf; }
      else for (const [p, m] of mass) if (m > bm) { bm = m; best = p; }
      let here = mass.get(this.page) || 0;
      if (cfg.copyStay && best !== this.page && B.copyOff) {
        // places on that page whose copy is on the page showing count for staying (the pianist is on the copy in front of them)
        const off = B.copyOff, list = B.copyList; let moved = 0;
        for (let c = 0; c < B.M; c++) {
          if (B.page[c] !== best || !(pm[c] > 0)) continue;
          for (let i = off[c]; i < off[c + 1]; i++) if (B.page[list[i]] === this.page) { moved += pm[c]; break; }
        }
        bm -= moved; here += moved;
      }
      if (best !== this.page && bm >= cfg.leave && bm >= (cfg.ratio || 0) * here) {
        if (this.cand !== best) { this.cand = best; this.since = time; }
        const d = Math.abs(best - this.page), wait = d >= cfg.farPages ? cfg.dwellFar : cfg.dwellNear;
        if (time - this.since >= wait - 1e-9) { this.page = best; this.cand = null; changed = "jump"; }
      } else this.cand = null;
    }
    if (cfg.sharpOver > 0 && sharp && sharp.conf >= cfg.sharpOver && B.page[sharp.coarse] !== this.page) {
      this.page = B.page[sharp.coarse]; this.cand = null; changed = changed || "jump";
    }
    // the likeliest place on the page showing
    let top = -1;
    for (let c = 0; c < B.M; c++) if (B.page[c] === this.page && (top < 0 || pm[c] > pm[top])) top = c;
    const onPage = B.page[est.coarse] === this.page;
    if (cfg.estBar && onPage) top = est.coarse;
    const sure = est.conf >= cfg.sure && top >= 0 && onPage;
    return { page: this.page, coarse: top, sure, changed };
  }
}
