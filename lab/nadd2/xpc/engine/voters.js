// Several followers of the same sheet music, made at tempos a little apart, listen together, and the place most of them
// name is shown. Which look-alike a follower falls for when a bar was read wrong, or in the first seconds after a
// restart, is mostly chance: at a tempo 1% off it goes wrong at other moments (the numbers: docs/history.md).
export const VOTE_SETTINGS = {
  tempos: [0.98, 1.02], // the other followers' tempos, times the first's
  near: 1, // bars apart that still count as the same place
};

// The bar a follower is sure of, or -1
export function sureBar(F) {
  return F.status === "following" && !F.unsure ? F.lesson.measure[F.position] : -1;
}

// The follower to go by now: the one in charge (lead) while no other place has more of them; else the first of the place
// most of them name
export function voteFor(list, lead, near = VOTE_SETTINGS.near) {
  const bars = list.map(sureBar);
  const votes = bars.map((b) => (b < 0 ? 0 : bars.filter((x) => x >= 0 && Math.abs(x - b) <= near).length));
  const most = Math.max(...votes);
  return most < 2 || votes[list.indexOf(lead)] === most ? lead : list[votes.indexOf(most)];
}

// The page to show once F leads: the page showing stays when it is the page of F's bar or of the next one (the one in
// charge before may have turned a beat early)
export function pageFor(F, showing) {
  const L = F.lesson, j = F.position;
  let k = j;
  while (k < L.endOf[j] - 1 && L.played[k] === L.played[j]) k++;
  return L.pageAt[j] === showing || L.pageAt[k] === showing ? showing : F.page;
}

// The same place in another follower's lesson (the same music, at another tempo)
export function placeIn(G, F) {
  return Math.min(G.lesson.length - 1, Math.round((F.position / F.lesson.length) * G.lesson.length));
}

// A section of sheet music at another tempo (x times as fast), from the one at hand: frames doubled or left out evenly
export function atTempo(sec, x) {
  const n = Math.max(1, Math.round(sec.length / x)), k = n / sec.length;
  const from = Int32Array.from({ length: n }, (_, j) => Math.min(sec.length - 1, Math.floor((j + 0.5) / k)));
  const to = (j) => Math.min(n - 1, Math.round(j * k));
  const out = { ...sec, length: n, turns: sec.turns.map((t) => ({ ...t, frame: to(t.frame) })) };
  for (const key of ["chroma", "onset"]) {
    out[key] = new Float32Array(n * 12);
    from.forEach((f, j) => out[key].set(sec[key].subarray(f * 12, f * 12 + 12), j * 12));
  }
  for (const key of ["sound", "measure", "played", "trust"]) if (sec[key]) out[key] = sec[key].constructor.from(from, (f) => sec[key][f]);
  if (sec.written) out.written = { ...sec.written, frame: sec.written.frame.map(to), t: sec.written.t.map((t) => t * k) };
  return out;
}
