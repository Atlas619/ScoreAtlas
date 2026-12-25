// Several followers of the same sheet music, made at tempos a little apart, listen together, and the place most of them
// name is shown. Which look-alike a follower falls for when a bar was read wrong, or in the first seconds after a
// restart, is mostly chance: at a tempo a few percent off it goes wrong at other moments (the numbers: docs/history.md).
export const VOTE_SETTINGS = {
  // the other followers' tempos, times the first's, and the seconds of notes heard that each lines up (the first: MATCH_SETTINGS)
  others: [{ tempo: 0.96, window: 2 }, { tempo: 0.98, window: 3 }, { tempo: 1.02, window: 3 }, { tempo: 1.04, window: 2 }],
  near: 1, // bars apart that still count as the same place
  hold: [0, 0.5, 1, 3, 5], // seconds a place two or more pages away must hold before its page shows, by how many followers aren't there
  // Sure first (owner, 2026-12-24: "I'd rather the app wait a little longer and be sure than jump to the wrong spot"): seconds they
  // must have agreed on a place that was jumped to before it counts, by how many aren't there (half of them or fewer: the last).
  // Until then the page stays and no bar shows
  sure: [0.5, 0.5, 9, 9, 9],
  // ... or sooner, when what they hear speaks clearly for that place: once it is right with this chance, for `hold` seconds;
  // below `weak` the wait goes on (up to the longest). The chance: a logistic model of 2,033 jumps in 23 public pieces
  clear: { chance: 0.85, hold: 0.3, weak: 0.4, weights: { base: -0.953, four: 0.616, five: 1.055, mass: 1.68, margin: 3.248, sound: -2.034 } },
};

// where a follower is: in the bars as written, and in the order they are played (over a repeat sign the one jumps, the other goes on), and its page
const where = (F) => ({ bar: place(F), played: place(F, "played"), page: F.lesson.pageAt[F.position] });
// going on, bar after bar, or a few back: not a jump
const goesOn = (a, b) => ["bar", "played"].some((k) => b[k] - a[k] >= -4 && b[k] - a[k] <= 6), together = (a, b) => Math.abs(a.bar - b.bar) <= 2;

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

// How likely it is that a place most of them have jumped to (Vote.found) is right, by how many are sure of it, what the
// notes last said about it (found.notes: how much of their belief is there, and how much better they fit there than
// elsewhere) and how well the sound fits; null when no notes were heard, not all of them are listening yet, no more than
// half are there, or none of those is sure
function chance(list, found) {
  const there = list.filter((F) => F.status === "following" && together(where(F), found)), E = there.map((F) => F.evidence?.()).filter(Boolean), best = (k) => Math.min(1, Math.max(-1, ...E.map((e) => e[k])));
  if (E.length) found.notes = { mass: best("mass"), margin: best("margin") };
  const n = found.notes, w = VOTE_SETTINGS.clear.weights;
  if (!n || !found.sure || 2 * there.length <= list.length || list.length <= VOTE_SETTINGS.others.length) return null;
  const x = w.base + (found.sure > 3 ? w.four : 0) + (found.sure > 4 ? w.five : 0) + w.mass * n.mass + w.margin * n.margin + w.sound * Math.min(1.5, ...there.map((F) => F.recentCost));
  return 1 / (1 + Math.exp(-x));
}

export class Vote {
  wait = null; // a place two or more pages away that has to hold first: { bar, time (since) }
  held = false; // the one in charge has jumped, and that place doesn't count yet: go by nothing it says
  at = null; // the last place that counted: { bar, played, lead, moves (how often it had jumped by then) }
  found = null; // the place most of them have jumped to: { bar, played, page, sure (how many are), time, held: [seconds that one, two, ... of them have been sure of it], heard (notes since the last pause), notes (what they last said, also once they are old), chance (that it is right: chance()), clear (for how long that has been high) }

  // pages: the ones showing. The pianist chose them (the start, a turn by hand), so a place found there counts at once
  // lead: the one followed alone until now, if there was one: its place counts already
  constructor(pages, lead) { this.turned = pages; if (lead?.status === "following") this.settle(lead); }

  settle(F) { this.at = { ...where(F), lead: F, moves: F.moves || 0 }; }

  // The pianist turned the page (these are showing now), or told their place: what is found there counts at once
  told(pages) { this.found = null; this.held = false; this.turned = pages; }

  step(list, lead, showing, time) {
    if (this.turned && !this.turned.includes(showing)) this.turned = null;
    // (a follower that has just jumped is often unsure again for a moment: the time stands still then, and goes on when it is sure again)
    const all = list.filter((F) => F.status === "following"), there = all.filter((F) => !this.known(F));
    const count = (p, L) => L.filter((F) => together(where(F), p)).length, best = there.map(where).reduce((a, p) => (a && count(a, there) >= count(p, there) ? a : p), null);
    if (!best) this.found = null;
    else {
      const heard = list.some((F) => F.heard); // (no more: the pianist paused, and may go on elsewhere: count afresh)
      const old = this.found && goesOn(this.found, best) && (heard || !this.found.heard) ? this.found : { held: [], time }, n = count(best, there), sure = count(best, there.filter((F) => !F.unsure));
      this.found = { ...best, sure, time, heard, notes: old.notes, held: list.map((_, i) => (i < n ? (old.held[i] || 0) + (i < sure && old.held[i] !== undefined ? time - old.time : 0) : undefined)) };
      const c = (this.found.chance = chance(list, this.found));
      this.found.clear = c === null ? old.clear : c < VOTE_SETTINGS.clear.chance ? undefined : old.clear === undefined ? 0 : old.clear + time - old.time;
    }
    const r = this.choose(list, lead, showing, time), F = r.lead;
    const no = !this.counts(F);
    this.held = F.status === "following" && no;
    if (no) return { lead: F, page: showing }; // (also when it has given that place up again: it never counted)
    if (sureBar(F) >= 0) {
      this.settle(F);
      if (this.turned?.includes(F.lesson.pageAt[F.position])) this.turned = null;
    }
    return r;
  }

  // Has this one jumped since the last place that counted? (a rest of many bars that is walked over is no jump)
  jumped(F) { return !this.at || F !== this.at.lead || (F.moves || 0) !== this.at.moves; }

  // Is this one where they were, a little on from there, or on a page the pianist chose?
  known(F) { return (!!this.at && goesOn(this.at, where(F))) || !!this.turned?.includes(F.lesson.pageAt[F.position]); }

  // Have enough of them been at this place for long enough, or is it clear that it is right?
  agreed(p) {
    const f = this.found, n = f?.held.length, { sure, clear } = VOTE_SETTINGS, longest = sure.at(-1);
    if (!f || !together(f, p)) return false;
    if (f.chance >= clear.chance && f.clear >= clear.hold - 1e-6) return true;
    return f.held.some((s, i) => i < f.sure && s >= (2 * (i + 1) > n ? sure[n - 1 - i] : longest) - 1e-6) && (f.chance === null || f.chance >= clear.weak || f.held.some((s) => s >= longest));
  }

  // Does the place this one is at count by now?
  counts(F) {
    return !this.jumped(F) || this.known(F) || this.agreed(where(F));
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
      go = this.agreed(where(want)) || (time - this.wait.time >= hold[list.length - Math.max(1, votes.get(want))] && this.counts(want));
      if (go) this.wait = null;
    }
    // meanwhile: one that is still on the page showing or next to it
    const here = list.filter((F) => !far(F)), F = go ? want : !far(lead) || !here.length ? lead : most(here);
    if (!go && far(F)) return { lead: F, page: showing };
    if (F !== lead) F.page = pageFor(F, showing);
    return { lead: F, page: F.page };
  }
}

// What was played while a jump was held (Vote): kept for the practice log until the place counts, or dropped
export class HeldPlaces {
  kept = [];
  // i: the log's frame; p: its place, -1 when unsure; held: that place doesn't count yet; played: each place's bar.
  // -> the frames before it whose places count now, too: [i, p]
  step(i, p, held, played) {
    if (p < 0) return [];
    if (this.kept.length && Math.abs(played[p] - played[this.kept.at(-1)[1]]) > 4) this.kept = [];
    if (held) { this.kept.push([i, p]); return []; }
    return this.kept.splice(0);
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
    if (moves !== this.moves) { this.waits = false; this.at = -1; }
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
