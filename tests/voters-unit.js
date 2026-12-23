// Followers at other tempos vote (engine/voters.js): who leads, when a far page shows, the same place in another lesson.
import { Vote, pageFor, place, placeIn, sureBar } from "../engine/voters.js";

let bad = 0;
const check = (name, ok) => { console.log(`${ok ? "ok  " : "FAIL"} ${name}`); if (!ok) bad++; };
// a follower at a bar (4 frames a bar, 3 bars a page), sure or not
const at = (bar, { unsure = false, status = "following", bars = 30 } = {}) => {
  const n = bars * 4, idx = Array.from({ length: n }, (_, j) => j), measure = idx.map((j) => j >> 2), pageAt = idx.map((j) => 1 + Math.floor((j >> 2) / 3));
  return { status, unsure, position: bar * 4 + 1, page: pageAt[bar * 4 + 1], lesson: { length: n, measure, played: measure, pageAt, starts: [0], startOf: idx.map(() => 0), endOf: idx.map(() => n) } };
};
const once = (list, lead, showing) => new Vote().step(list, lead, showing, 0);
{ // on the page showing, or next to it: at once
  const A = at(2), B = at(4), C = at(4);
  check("the two that agree lead", once([A, B, C], A, 1).lead === B && B.page === 2);
  check("the one in charge stays while another agrees with it", once([A, at(1), B, C], A, 1).lead === A);
  check("nobody agrees: the one in charge stays", once([at(0), B, A], B, 1).lead === B);
  check("an unsure follower has no vote", once([A, B, at(4, { unsure: true })], A, 1).lead === A && sureBar(at(4, { unsure: true })) === -1);
  const L = at(2, { unsure: true });
  check("the one in charge is unsure, two others agree: they lead", once([L, at(4), at(4)], L, 1).lead !== L);
}
{ // two or more pages away
  const A = at(1), all = [A, ...[20, 20, 20, 20].map((b) => at(b))], V = new Vote();
  check("four of five far away: not at once", V.step(all, A, 1, 10).lead === A);
  check("... half a second later their page", V.step(all, A, 1, 10.4).page === 1 && V.step(all, A, 1, 10.5).page === 7);
  const far = Array.from({ length: 5 }, () => at(20));
  check("all of them far away: at once", once(far, far[0], 1).page === 7);
  const W = new Vote(), B = at(20), four = [1, 1, 2, 2].map((b) => at(b));
  const r = W.step([B, ...four], B, 1, 0);
  check("the one in charge jumps far away alone: another one that stayed leads, the page stays", r.lead !== B && r.page === 1);
  const X = new Vote(), alone = [at(20), ...[1, 1, 1, 1].map((b) => at(b, { unsure: true }))].map((F, i) => { if (i) F.page = 9; return F; });
  check("no one else knows: after five seconds", X.step(alone, alone[0], 1, 0).page === 1 && X.step(alone, alone[0], 1, 4.9).page === 1 && X.step(alone, alone[0], 1, 5).page === 7);
  const Y = new Vote(), move = [A, ...[20, 20, 20, 20].map((b) => at(b))], other = [A, ...[27, 27, 27, 27].map((b) => at(b))];
  Y.step(move, A, 1, 0);
  check("another far place: the wait starts again", Y.step(other, A, 1, 0.5).page === 1 && Y.step(other, A, 1, 1).page === 10);
  check("one follower: as without a vote", once([B], B, 1).page === 7);
}
// two sections: a taught one of 100 frames, then the sheet music, bars of the given lengths
const two = (bars, position = 0) => {
  const played = [...Array(100).fill(-1), ...bars.flatMap((n, b) => Array(n).fill(b))], n = played.length;
  return { position, status: "following", unsure: false, page: 1, lesson: { length: n, played, measure: played, starts: [0, 100], ends: [100, n], startOf: played.map((_, j) => (j < 100 ? 0 : 100)) } };
};
check("the last bar of a page, the next page already showing: it stays", pageFor(at(2), 2) === 2);
check("the middle of a page, the next page showing: back to this one", pageFor(at(1), 2) === 1);
check("elsewhere in the piece: its page", pageFor(at(9), 1) === 4);
check("the same place at another tempo: the same bar, as far into it", placeIn(two([40, 10, 40]), two([80, 10, 80], 100 + 90 + 40)) === 100 + 50 + 20 && placeIn(two([80, 10, 80]), two([40, 10, 40], 100 + 45)) === 100 + 85);
check("... and in a section taught by playing", placeIn(two([40]), two([80], 30)) === 30);
check("a taught section counts as a place", sureBar(two([40], 30)) === 1e6 && sureBar(two([40], 110)) === 0 && place(two([40], 30)) !== place(two([40], 110)));
process.exit(bad ? 1 : 0);
