// Several followers of the same sheet music, made at tempos a little apart, listen together, and the place most of them
// name is shown. Which look-alike a follower falls for when a bar was read wrong, or in the first seconds after a
// restart, is mostly chance: at a tempo a few percent off it goes wrong at other moments (the numbers: docs/history.md).
export const VOTE_SETTINGS = {
  // the other followers' tempos, times the first's, and the seconds of notes heard that each lines up (the first: MATCH_SETTINGS)
  others: [{ tempo: 0.96, window: 2 }, { tempo: 0.98, window: 3 }, { tempo: 1.02, window: 3 }, { tempo: 1.04, window: 2 }],
  near: 1, // bars apart that still count as the same place
  hold: [0, 0.5, 1, 3, 5], // seconds a place two or more pages away must hold before its page shows, by how many followers aren't there
  // Sure first (owner, 2026-12-24: "I'd rather the app wait a little longer and be sure than jump to the wrong spot"): seconds they
  // must have agreed on a place that was jumped to before it counts, by how many aren't there. Until then the page stays and no bar shows
  sure: [0.5, 0.5, 9, 9, 9],
};

// going on, bar after bar, or a few back: not a jump
const goesOn = (from, to) => to - from >= -4 && to - from <= 6;

// Where a follower is: the bar (written, or in played order: by = "played"). A section taught by playing has no bars:
// every 2 seconds of it count as one, far from all bars
export function place(F, by = "measure") {
  const L = F.lesson, j = F.position, bar = L[by][j];
  return bar >= 0 ? bar : 1e6 * (1 + L.starts.indexOf(L.startOf[j])) + Math.floor((j - L.startOf[j]) / 100);
}

// ... when it is sure of it, else -1
export function sureBar(F) {
  return F.status === "following" && !F.unsure ? place(F) : -1;
}

export class Vote {
  wait = null; // a place two or more pages away that has to hold first: { bar, time (since) }
  held = false; // the one in charge has jumped, and it isn't sure yet that it is right: go by nothing it says
  at = null; // the last place that counted: { bar, lead, moves (how often it had jumped by then) }
  found = null; // the place most of them have jumped to: { bar, sure (how many are), time, held: [seconds that one, two, ... of them have been sure of it] }

  turned = null; // the page the pianist turned to by hand, until they have been found on it

  // The pianist turned the page (after it shows), or told their place: what is found there counts at once
  told() { this.at = this.found = null; this.held = false; this.turned = -1; }

  step(list, lead, showing, time) {
    if (this.turned !== null) this.turned = this.turned < 0 || this.turned === showing ? showing : null;
    // (a follower that has just jumped is often unsure again for a moment: the time stands still then, and goes on when it is sure again)
    const old = this.at?.bar, there = old === undefined ? [] : list.filter((F) => F.status === "following").map((F) => place(F)).filter((b) => !goesOn(old, b));
    const count = (b, L = there) => L.filter((c) => c >= 0 && Math.abs(c - b) <= 2).length, bar = there.reduce((a, b) => (count(b) > count(a) ? b : a), there[0]);
    if (bar === undefined) this.found = null;
    else {
      const old = this.found && goesOn(this.found.bar, bar) ? this.found : { held: [], time }, n = count(bar), sure = count(bar, list.map(sureBar));
      this.found = { bar, sure, time, held: list.map((_, i) => (i < n ? (old.held[i] || 0) + (i < sure && old.held[i] !== undefined ? time - old.time : 0) : undefined)) };
    }
    const r = this.choose(list, lead, showing, time), F = r.lead, now = sureBar(F);
    this.held = now >= 0 && !this.counts(F, time);
    if (this.held || (now < 0 && this.jumped(F))) return { lead: F, page: showing };
    if (now >= 0) this.at = { bar: now, lead: F, moves: F.moves || 0 };
    if (now >= 0 && this.turned === F.lesson.pageAt[F.position]) this.turned = null;
    return r;
  }

  // (a rest of many bars that is walked over is no jump)
  jumped(F) { return !!this.at && (F !== this.at.lead || (F.moves || 0) !== this.at.moves); }

  // Have enough of them been at this place for long enough?
  agreed(bar, time) {
    const f = this.found;
    return !!f && Math.abs(f.bar - bar) <= 2 && f.held.some((s, i) => i < f.sure && s >= VOTE_SETTINGS.sure[f.held.length - 1 - i] - 1e-6);
  }

  // Does the place this one is at count by now?
  counts(F, time) {
    const bar = place(F);
    return !this.jumped(F) || goesOn(this.at.bar, bar) || F.lesson.pageAt[F.position] === this.turned || this.agreed(bar, time);
  }

  // list: the followers; lead: the one in charge; showing: the page on the screen; time: seconds of playing.
  // -> { lead: the one to go by now, page: the page to show now }
  choose(list, lead, showing, time) {
    const { near, hold } = VOTE_SETTINGS, bars = list.map(sureBar);
    const votes = new Map(list.map((F, i) => [F, bars[i] < 0 ? 0 : bars.filter((b) => b >= 0 && Math.abs(b - bars[i]) <= near).length]));
    const most = (L) => L.reduce((a, F) => (votes.get(F) > votes.get(a) ? F : a)); // (the first of L stays when equal)
    const far = (F) => Math.abs(F.page - showing) > 1;
    const top = most([lead, ...list]), n = votes.get(top);
    // (nobody agrees: the one in charge stays, but one that is sure of a place far away gets its wait when the one in charge isn't)
    const want = n > 1 || (n === 1 && !votes.get(lead) && far(top)) ? top : lead;
    let go = !far(want);
    if (go) this.wait = null;
    else {
      const bar = place(want);
      if (!this.wait || Math.abs(bar - this.wait.bar) > 4 + 3 * (time - this.wait.time)) this.wait = { bar, time };
      go = this.agreed(bar, time) || (time - this.wait.time >= hold[list.length - Math.max(1, votes.get(want))] && this.counts(want, time));
      if (go) this.wait = null;
    }
    // meanwhile: one that is still on the page showing or next to it
    const here = list.filter((F) => !far(F)), F = go ? want : !far(lead) || !here.length ? lead : most(here);
    if (!go && far(F)) return { lead: F, page: showing };
    if (F !== lead) F.page = pageFor(F, showing);
    return { lead: F, page: F.page };
  }
}

// The page to show once F leads: the page showing stays when it is the page of F's bar or of the next one (the one in
// charge before may have turned a beat early, and so may F)
export function pageFor(F, showing) {
  const L = F.lesson, j = F.position, turned = L.turns[F.turnIndex - 1];
  if (turned && turned.frame > j && turned.page === F.page) return F.page;
  let k = j;
  while (k < L.endOf[j] - 1 && L.played[k] === L.played[j]) k++;
  return L.pageAt[j] === showing || L.pageAt[k] === showing ? showing : F.page;
}

// The places for the practice log while followers take turns leading: a new one in charge a little behind the last one
// doesn't mean that the pianist went back
export class Steady {
  at = -1; moves = 0; lead = null; waits = false;
  // F: the one in charge; p: its place in the first one's lesson, -1 when unsure; moves: how often the place has jumped
  step(F, p, moves) {
    if (moves !== this.moves) this.waits = false;
    else if (F !== this.lead) this.waits = true;
    this.moves = moves;
    this.lead = F;
    if (p < 0) return -1;
    if (p >= this.at) this.waits = false;
    return this.waits ? this.at : (this.at = p);
  }
}

// The same place in another follower's lesson (the same music, at another tempo): the same bar in played order, as far into it
export function placeIn(G, F) {
  const a = F.lesson, b = G.lesson, j = F.position, k = a.starts.indexOf(a.startOf[j]), p = a.played[j];
  if (p < 0) return b.starts[k] + j - a.starts[k]; // (a section taught by playing is the same in both)
  const [s, e] = barSpan(a, k, p), [u, v] = barSpan(b, k, p);
  return Math.min(b.ends[k] - 1, u + Math.floor(((j - s) / (e - s)) * (v - u)));
}

// the first frame of a played bar in section k and the first after it
function barSpan(L, k, p) {
  const from = (q) => {
    let lo = L.starts[k], hi = L.ends[k];
    while (lo < hi) { const m = (lo + hi) >> 1; if (L.played[m] < q) lo = m + 1; else hi = m; }
    return lo;
  };
  return [from(p), from(p + 1)];
}
