// The one follower in shadow (tester builds only, 2026-12-20): runs beside a Follower on the same evidence and says
// which page and bar it would show, without turning anything. A port of the lab's best version ("C", lab notes
// onef/STAGE2.md): two OneBeliefs, a sharp one (far copies share evidence, copyHold 6) and a soft one (evidence
// tempered: tauSound 0.3, tauNotes 0.15, passage-level far copies) whose estimate OneShow turns into a page; when the
// sharp belief has under `agree` of its mass on that page, the page that both beliefs hold most (product of their
// page masses) is shown instead, unless the sharp's top bar has a copy on the page showing (`agMin` bars or more apart)
// or the pianist turned the page since the last pause. The bar shown is the sharp belief's likeliest place on the page,
// carried on at its tempo between updates. While the follower is sure, both beliefs are nudged toward its bar (`hint`:
// the follower's own lookups find the place again faster after a restart); while it is not sure, toward the page it
// shows (`pageHint`: a copy of the passage on a far page waits). Nothing here changes what the follower does.
import { OneBelief } from "./onebelief.js";
import { OneShow } from "./oneshow.js";

export const ONE_SHADOW = {
  sharp: { copyHold: 6 },
  soft: { tauSound: 0.3, tauNotes: 0.15 },
  show: { lead: 0.5 },
  copyMin: 120, // far copies (bars this far apart) share evidence
  agree: 0.1, // the agreement rule acts when the sharp belief holds under this on the page showing
  agMin: 4, // copies this many bars apart or more keep the page showing (the bar guard)
  hint: 3, // while the follower is sure, places within a bar of its bar get this many times the belief (0: off)
  pageHint: 5, // while it is not, places on the follower's page get this many times the belief (0: off)
};

export class OneShadow {
  // fol: a Follower with its belief (settings.belief); page: the page showing when following starts
  constructor(fol, page = 1, settings = {}) {
    const S = (this.S = { ...ONE_SHADOW, ...settings });
    this.fol = fol;
    const L = fol.lesson, se = fol.searcher;
    this.one = new OneBelief(se, L, S.sharp);
    this.two = new OneBelief(se, L, S.soft);
    this.one.flip(page);
    this.two.flip(page);
    const g = this.copyGroups();
    if (g.t) this.one.setCopies(g.t);
    if (g.f) this.two.setCopies(g.f);
    this.bars = this.barLinks();
    this.show = new OneShow(this.two, page, S.show);
    this.shown = null;
    this.pending = null;
    this.tU = 0;
    this.tempo = 1;
    this.pauseT = undefined;
    this.flipT = undefined;
    this.agP = -1;
    this.agT = 0;
    this.broken = null;
    this.hook();
  }

  // first frame of each bar
  framesOfBars() {
    const ms = this.fol.lesson.measure, frameOf = new Map();
    for (let f = 0; f < ms.length; f++) if (ms[f] >= 0 && !frameOf.has(ms[f])) frameOf.set(ms[f], f);
    return frameOf;
  }

  // far copies (copyMin bars or more apart): exact (t) for the sharp belief, passage-level (f) for the soft one
  copyGroups() {
    const fol = this.fol, frameOf = this.framesOfBars(), meas = [...frameOf.keys()].sort((a, b) => a - b), out = {};
    for (const [key, level] of [["t", true], ["f", false]]) {
      const g = {};
      let n = 0;
      for (const a of meas) for (const b of meas) if (b - a >= this.S.copyMin && fol.copyOf(frameOf.get(a), frameOf.get(b), level)) { (g[a] ||= []).push(b); (g[b] ||= []).push(a); n++; }
      out[key] = n ? g : null;
    }
    return out;
  }

  // bar -> the pages holding a (passage-level) copy of it agMin bars or more away; worked out per bar when first asked (all
  // 545 bars of a concerto at once took a second at Follow's start), the same answers
  barLinks() {
    const fol = this.fol, L = fol.lesson, frameOf = this.framesOfBars(), meas = [...frameOf.keys()].sort((a, b) => a - b), cache = new Map(), S = this.S;
    return {
      get(a) {
        if (cache.has(a)) return cache.get(a);
        let out;
        const fa = frameOf.get(a);
        if (fa !== undefined) for (const b of meas) if (Math.abs(b - a) >= S.agMin) {
          const fb = frameOf.get(b), pa = L.pageAt[fa], pb = L.pageAt[fb];
          if (pa !== pb && fol.copyOf(fa, fb, false)) (out ||= new Set()).add(pb);
        }
        cache.set(a, out);
        return out;
      },
    };
  }

  // listen in on the follower's belief (its updates and restarts) and note belief (its looks)
  hook() {
    const fol = this.fol, B = fol.belief, me = this;
    if (!B) return;
    const update = B.update.bind(B), restart = B.restart.bind(B);
    B.update = function (row, background) {
      const frames = B.played0, r = update(row, background);
      me.safe(() => me.step(frames, row, background));
      return r;
    };
    B.restart = function (flip) {
      if (!flip) me.safe(() => { me.one.pause(); me.two.pause(); me.pauseT = fol.lastTime ?? 0; });
      return restart(flip);
    };
    const wrapNotes = (nb) => {
      if (!nb || nb.__shadow) return nb;
      const hear = nb.hear.bind(nb);
      nb.hear = function (...a) {
        const ok = hear(...a);
        if (ok && nb.cost) me.safe(() => { me.pending = { row: Float64Array.from(nb.cost), lowest: nb.low, upTo: a[1] }; });
        return ok;
      };
      nb.__shadow = true;
      return nb;
    };
    let nb = wrapNotes(fol.noteBelief);
    Object.defineProperty(fol, "noteBelief", { configurable: true, enumerable: true, get: () => nb, set: (v) => { nb = wrapNotes(v); } });
    const turned = fol.pianistTurned.bind(fol);
    fol.pianistTurned = function (page) { me.safe(() => me.flip(page)); return turned(page); };
  }

  // the shadow must never disturb the follower: an error switches it off for the rest of the session
  safe(fn) {
    if (this.broken) return;
    try { fn(); } catch (e) { this.broken = e; this.shown = null; }
  }

  // the pianist turned to `page`
  flip(page) {
    this.one.flip(page);
    this.two.flip(page);
    this.show.flipped(page);
    if (this.shown) this.shown = { ...this.shown, page };
    this.flipT = (this.fol.lastTime ?? 0) + 1e-3; // after the last frame heard (a pause noted at that frame came before)
  }

  step(frames, row, background) {
    const fol = this.fol, now = fol.lastTime ?? 0, pn = this.pending;
    if (pn && fol.lastTime !== undefined) pn.lag = Math.max(0, (fol.lastTime - pn.upTo) * 50);
    let est = this.one.update({ frames, row, background, notes: pn });
    const near = this.hintBar(), pg = near >= 0 ? -1 : this.hintPage();
    if (near >= 0 && this.nudge(this.one, near)) est = this.one.estimate();
    else if (pg >= 1 && this.nudgePage(this.one, pg)) est = this.one.estimate();
    this.pending = null;
    this.tU = now;
    this.tempo = est ? est.tempo : 1;
    let est2 = this.two.update({ frames, row, background, notes: pn });
    if (near >= 0 && this.nudge(this.two, near)) est2 = this.two.estimate();
    else if (pg >= 1 && this.nudgePage(this.two, pg)) est2 = this.two.estimate();
    const sh = this.show.step(now, est2);
    if (!(this.flipT > (this.pauseT ?? -1e9))) this.agreement(sh, est, now);
    const B = this.one, pm = B.pm;
    let top = -1;
    for (let c = 0; c < B.M; c++) if (B.page[c] === sh.page && (top < 0 || pm[c] > pm[top])) top = c;
    this.shown = { ...sh, coarse: top, sure: top >= 0 };
    this.one.setPage(sh.page);
    this.two.setPage(sh.page);
  }

  // the follower's bar while it is sure (and the hint is on), else -1
  hintBar() {
    const fol = this.fol;
    if (!(this.S.hint > 0) || fol.status !== "following" || fol.unsure) return -1;
    const m = fol.lesson.measure[fol.position];
    return m >= 0 ? m : -1;
  }

  // the follower's page while it is not sure (and the page hint is on), else -1
  hintPage() {
    const fol = this.fol;
    if (!(this.S.pageHint > 0) || (fol.status === "following" && !fol.unsure)) return -1;
    return fol.page >= 1 ? fol.page : -1;
  }

  // places on page `pg` get S.pageHint times the belief (renormalized)
  nudgePage(B, pg) {
    const w = this.S.pageHint, { M, T } = B;
    let z = 0;
    for (let t = 0; t < T; t++) for (let c = 0; c < M; c++) { const k = t * M + c; if (B.page[c] === pg) B.b[k] *= w; z += B.b[k]; }
    if (!(z > 0)) return false;
    for (let k = 0; k < B.b.length; k++) B.b[k] /= z;
    return true;
  }

  // places within a bar of `bar` get S.hint times the belief (renormalized)
  nudge(B, bar) {
    const L = this.fol.lesson, se = this.fol.searcher;
    if (!this.coarseBar) { this.coarseBar = new Int32Array(B.M); for (let c = 0; c < B.M; c++) this.coarseBar[c] = L.measure[se.endFrame[c]]; }
    const w = this.S.hint, { M, T } = B, cb = this.coarseBar;
    let z = 0;
    for (let t = 0; t < T; t++) for (let c = 0; c < M; c++) { const k = t * M + c, m = cb[c]; if (m >= 0 && Math.abs(m - bar) <= 1) B.b[k] *= w; z += B.b[k]; }
    if (!(z > 0)) return false;
    for (let k = 0; k < B.b.length; k++) B.b[k] /= z;
    return true;
  }

  // when the sharp belief all but rules out the page showing, show the page both beliefs hold most
  agreement(sh, est, now) {
    const sm = this.one.pageMass(), fm = this.two.pageMass();
    if ((sm.get(sh.page) || 0) >= this.S.agree) { this.agP = -1; return; }
    let bp = sh.page, bv = (fm.get(sh.page) || 0) * (sm.get(sh.page) || 0);
    for (const [pp, w] of sm) { const v = w * (fm.get(pp) || 0); if (v > bv) { bv = v; bp = pp; } }
    if (bp !== sh.page && est) {
      const mm = this.fol.lesson.measure[this.fol.searcher.endFrame[est.coarse]], bl = this.bars.get(mm);
      if (bl && bl.has(sh.page)) bp = sh.page;
    }
    if (bp === sh.page) { this.agP = -1; return; }
    if (this.agP !== bp) { this.agP = bp; this.agT = now; }
    this.show.flipped(bp);
    sh.page = this.show.page;
    this.agP = -1;
  }

  // what it would show now: { page, measure } (measure -1 when it has no place on that page)
  current(now = this.fol.lastTime ?? 0) {
    if (this.broken) throw this.broken;
    const sh = this.shown;
    if (!sh) return null;
    let measure = -1;
    if (sh.sure && sh.coarse >= 0) {
      const L = this.fol.lesson;
      let f0 = this.fol.searcher.endFrame[sh.coarse];
      f0 = Math.min(L.endOf[f0] - 1, f0 + Math.max(0, Math.round((now - this.tU) * 50 * (this.tempo || 1))));
      measure = L.measure[f0];
    }
    return { page: sh.page, measure };
  }
}
