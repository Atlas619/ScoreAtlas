// Several followers of the same sheet music, made at tempos a little apart, listen together, and the place most of them
// agree on is shown. Which look-alike a follower falls for when a bar was read wrong, or in the first seconds after a
// restart, is mostly chance: the same follower at a tempo 1% off goes wrong at other moments (the numbers: docs/history.md).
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
