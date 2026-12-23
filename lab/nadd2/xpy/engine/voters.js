// Several followers of the same sheet music, made at tempos a little apart, listen together, and the place most of them
// name is shown. Which look-alike a follower falls for when a bar was read wrong, or in the first seconds after a
// restart, is mostly chance: at a tempo a few percent off it goes wrong at other moments (the numbers: docs/history.md).
export const VOTE_SETTINGS = {
  // the other followers' tempos, times the first's, and the seconds of notes heard that each lines up (the first: MATCH_SETTINGS)
  others: [{ tempo: 0.96, window: 2 }, { tempo: 0.98, window: 3 }, { tempo: 1.02, window: 3 }, { tempo: 1.04, window: 2 }],
  near: 1, // bars apart that still count as the same place
  hold: [0, 0.5, 1, 3, 5], // seconds a place two or more pages away must hold before its page shows, by how many followers aren't there
};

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

  // list: the followers; lead: the one in charge; showing: the page on the screen; time: seconds of playing.
  // -> { lead: the one to go by now, page: the page to show now }
  step(list, lead, showing, time) {
    const { near, hold } = VOTE_SETTINGS, bars = list.map(sureBar);
    const votes = new Map(list.map((F, i) => [F, bars[i] < 0 ? 0 : bars.filter((b) => b >= 0 && Math.abs(b - bars[i]) <= near).length]));
    const most = (L) => L.reduce((a, F) => (votes.get(F) > votes.get(a) ? F : a)); // (the first of L stays when equal)
    const far = (F) => Math.abs(F.page - showing) > 1;
    const top = most([lead, ...list]), want = votes.get(top) < 2 ? lead : top;
    let go = !far(want);
    if (go) this.wait = null;
    else {
      const bar = place(want);
      if (!this.wait || Math.abs(bar - this.wait.bar) > 4 + 3 * (time - this.wait.time)) this.wait = { bar, time };
      go = time - this.wait.time >= hold[list.length - Math.max(1, votes.get(want))];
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
// charge before may have turned a beat early)
export function pageFor(F, showing) {
  const L = F.lesson, j = F.position;
  let k = j;
  while (k < L.endOf[j] - 1 && L.played[k] === L.played[j]) k++;
  return L.pageAt[j] === showing || L.pageAt[k] === showing ? showing : F.page;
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
