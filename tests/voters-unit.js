// Followers at other tempos vote (engine/voters.js): who leads, when a far page shows, the same place in another lesson.
import { Vote, Steady, HeldPlaces, pageFor, place, placeIn, sureBar } from "../engine/voters.js";

let bad = 0;
const check = (name, ok) => { console.log(`${ok ? "ok  " : "FAIL"} ${name}`); if (!ok) bad++; };
// a follower at a bar (4 frames a bar, 3 bars a page), sure or not
// (repeat: the bars after which the music starts again from the first)
const at = (bar, { unsure = false, status = "following", bars = 30, repeat = bars } = {}) => {
  const n = bars * 4, idx = Array.from({ length: n }, (_, j) => j), played = idx.map((j) => j >> 2), measure = played.map((b) => b % repeat), pageAt = measure.map((b) => 1 + Math.floor(b / 3));
  return { status, unsure, position: bar * 4 + 1, page: pageAt[bar * 4 + 1], lesson: { length: n, measure, played, pageAt, starts: [0], startOf: idx.map(() => 0), endOf: idx.map(() => n), turns: [] } };
};
const once = (list, lead, showing) => new Vote([showing]).step(list, lead, showing, 0);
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
  const A = at(1), all = [A, ...[20, 20, 20, 20].map((b) => at(b))], V = new Vote([1]);
  V.step([A, ...[1, 1, 1, 1].map((b) => at(b))], A, 1, 9.9);
  check("four of five far away: not at once", V.step(all, A, 1, 10).lead === A);
  check("... half a second later their page", V.step(all, A, 1, 10.4).page === 1 && V.step(all, A, 1, 10.5).page === 7);
  const far = Array.from({ length: 5 }, () => at(20));
  const Z = new Vote([1]);
  check("all of them far away: half a second later", Z.step(far, far[0], 1, 0).page === 1 && Z.held && Z.step(far, far[0], 1, 0.4).page === 1 && Z.step(far, far[0], 1, 0.5).page === 7);
  const W = new Vote([1]), B = at(20), four = [1, 1, 2, 2].map((b) => at(b));
  const r = W.step([B, ...four], B, 1, 0);
  check("the one in charge jumps far away alone: another one that stayed leads, the page stays", r.lead !== B && r.page === 1);
  const X = new Vote([1]), alone = [at(20), ...[1, 1, 1, 1].map((b) => at(b, { unsure: true }))].map((F, i) => { if (i) F.page = 9; return F; });
  check("no one else knows: after nine seconds", X.step(alone, alone[0], 1, 0).page === 1 && X.step(alone, alone[0], 1, 8.9).page === 1 && X.step(alone, alone[0], 1, 9).page === 7);
  const Y = new Vote([1]), move = [A, ...[20, 20, 20, 20].map((b) => at(b))], other = [A, ...[27, 27, 27, 27].map((b) => at(b))];
  Y.step(move, A, 1, 0);
  check("another far place: the wait starts again", Y.step(other, A, 1, 0.5).page === 1 && Y.step(other, A, 1, 1).page === 10);
  const O = new Vote([1]); O.step([B], B, 1, 0);
  check("one follower: half a second", O.step([B], B, 1, 0.5).page === 7);
}
{ // sure first (owner, 2026-12-24): a jump counts once four of the five have been there for half a second
  const go = (F, bar, moved = 1) => { F.position = bar * 4 + 1; F.page = F.lesson.pageAt[F.position]; F.moves = (F.moves || 0) + moved; F.unsure = false; };
  const run = (V, list, s, from, to) => { for (let t = from; t < to - 1e-9; t += 0.02) { const r = V.step(list, s.lead, s.page, t); s.lead = r.lead; s.page = r.page; } return s; };
  const five = () => [1, 1, 1, 1, 1].map((b) => at(b)), start = (list) => { const V = new Vote([1]), s = { lead: list[0], page: 1 }; run(V, list, s, 0, 1); return [V, s]; };
  { const L = five(), [V, s] = start(L); for (const F of L) go(F, 9); run(V, L, s, 1, 1.45); const early = [s.page, V.held].join(); run(V, L, s, 1.45, 1.6); check("all five jump: the page stays for half a second, then turns", early === "1,true" && s.page === 4 && !V.held); }
  { const L = five(), [V, s] = start(L); for (const F of L.slice(0, 3)) go(F, 9); run(V, L, s, 1, 2.5); const three = s.page; go(L[3], 9); run(V, L, s, 2.5, 2.9); const four = s.page; run(V, L, s, 2.9, 3.1); check("three are not enough for now, the fourth's half second counts from when it came", three === 1 && four === 1 && !V.held && s.page === 4); }
  { const L = five(), [V, s] = start(L); for (const F of L.slice(0, 3)) go(F, 9); run(V, L, s, 1, 9.9); const three = s.page; run(V, L, s, 9.9, 10.1); check("... three alone need nine seconds", three === 1 && s.page === 4 && !V.held); }
  { const L = five(), [V, s] = start(L), unsure = (u) => { for (const F of L) F.unsure = u; };
    for (const F of L) go(F, 9); run(V, L, s, 1, 1.3); unsure(true); run(V, L, s, 1.3, 2.3); unsure(false); run(V, L, s, 2.3, 2.44); const early = s.page; run(V, L, s, 2.44, 2.6);
    check("unsure for a moment after the jump: the clock stands still, then goes on", early === 1 && s.page === 4 && !V.held); }
  { const L = five(), [V, s] = start(L); for (const F of L) go(F, 9); run(V, L, s, 1, 1.3); for (const F of L) go(F, 1); run(V, L, s, 1.3, 1.6); check("a jump away and back again within half a second: nothing happened", s.page === 1 && !V.held); }
  { const L = five(), [V, s] = start(L); for (const F of L) go(F, 9, 0); run(V, L, s, 1, 1.02); check("a long rest that is walked over is no jump", !V.held && s.page === 4); }
  { const L = five(), [V, s] = start(L), three = (bar) => { for (const F of L.slice(0, 3)) go(F, bar); };
    s.page = 4; for (const F of L) F.page = 4; V.told([4]); run(V, L, s, 1, 1.4); three(10); run(V, L, s, 1.4, 1.42);
    check("a page the pianist turned to: a place found there counts at once", !V.held && s.page === 4 && L.indexOf(s.lead) < 3);
    three(1); run(V, L, s, 1.42, 3); three(10); run(V, L, s, 3, 3.02); check("... the next jump waits again", V.held); }
  { const L = five(), [V, s] = start(L); s.page = 4; for (const F of L) go(F, 9); V.told([4]); run(V, L, s, 1, 1.02); check("\"I'm here\" counts at once", !V.held && s.lead === L[0] && s.page === 4); }
  { const L = five(), [V, s] = start(L); for (const F of L) { go(F, 9); F.unsure = true; } run(V, L, s, 1, 3); check("jumped, but not sure of it: the page stays, and nothing goes by it", s.page === 1 && V.held); }
  { const L = five(), [V, s] = start(L); for (const F of L) F.page = 3; V.told([3, 4]); s.page = 3; for (const F of L.slice(0, 3)) go(F, 9); run(V, L, s, 1, 1.02); check("two pages side by side: a place on the right one counts at once, too", !V.held && s.page === 4); }
  { const L = five(), [V, s] = start(L); s.page = 2; for (const F of L) F.page = 2; V.told([2]); go(L[0], 9); run(V, L, s, 1, 3); check("turned by hand, then one alone finds a place on another page: the page stays", s.page === 2); }
  { const L = [19, 19, 19, 19, 19].map((b) => at(b, { bars: 40, repeat: 20 })), [V, s] = start(L); s.page = 7; for (const F of L) F.page = 7; V.told([7]); run(V, L, s, 1, 2);
    for (const F of L.slice(1)) go(F, 21, 0); run(V, L, s, 2, 2.4); const held = V.held; run(V, L, s, 2.4, 2.6); check("over a repeat sign, another one takes the lead: no jump", !held && s.lead !== L[0] && !V.held && s.page === 1); }
  { const L = five(), [V, s] = start(L); for (const F of L) go(F, 9); run(V, L, s, 1, 1.1); check("a held place doesn't count, one it has walked on from does", !V.counts(L[0]) && V.counts(at(2))); }
  { const L = five(), [V, s] = start(L); for (const F of L.slice(1)) F.status = "waiting"; [4, 7, 11].forEach((b, i) => { go(L[0], b, 0); run(V, L, s, 1 + i / 2, 1.5 + i / 2); }); go(L[0], 6); run(V, L, s, 3, 4); const held = [s.page, V.held].join(); L[0].status = "waiting"; run(V, L, s, 4, 5);
    check("a held place that is given up again: the page stays", held === "4,true" && s.page === 4 && !V.held); }
  { const L = [1, 1].map((b) => at(b)), [V, s] = start(L); L[1].unsure = true; go(L[0], 9); run(V, L, s, 1, 3); const one = s.page; go(L[1], 9); run(V, L, s, 3, 3.6); check("two followers only: one alone isn't enough, both are", one === 1 && s.page === 4); }
  { const L = [at(9), at(1, { status: "waiting" }), at(1, { status: "waiting" })], V = new Vote([5], L[0]), s = { lead: L[0], page: 5 }; L[0].page = 5; run(V, L, s, 0, 1); check("the others join while the first one is sure of its place, another page showing: it counts", !V.held && V.at.bar === 9); }
  // the evidence (what the followers hear there): clear for 0.3 s is enough, weak keeps the place waiting
  const hear = (L, e, sound) => { for (const F of L) { F.evidence = () => e; F.heard = e || F.heard; F.recentCost = sound; } }, turns = (e, sound, n = 5) => { const L = five(), [V, s] = start(L); hear(L, e, sound); for (const F of L.slice(0, n)) go(F, 9); let t = 1; while (s.page === 1 && t < 12) { run(V, L, s, t, t + 0.02); t += 0.02; } return t - 1; };
  const clear = turns({ mass: 1, margin: 0.5 }, 0.05), weak = turns({ mass: 0.1, margin: -0.4 }, 0.4), none = turns(null, 0.05);
  check("what they hear fits there and nowhere else: a third of a second is enough", clear > 0.28 && clear < 0.36);
  check("it fits badly there: the wait goes on, up to nine seconds", weak > 8.9 && weak < 9.2);
  check("no notes heard: half a second", none > 0.48 && none < 0.56);
  { const L = five(), [V, s] = start(L); hear(L, { mass: 0.1, margin: -0.4 }, 0.4); for (const F of L) go(F, 9); run(V, L, s, 1, 3); hear(L, null, 0.4); run(V, L, s, 3, 5); check("notes that spoke against it and are old now: it still waits", s.page === 1); for (const F of L) F.heard = null; run(V, L, s, 5, 5.4); check("... after a pause it is counted afresh", s.page === 1); run(V, L, s, 5.4, 5.6); check("... and then half a second is enough", s.page !== 1); }
  { const L = five(), [V, s] = start(L); hear(L, { mass: 1, margin: 1 }, 0.05); for (const F of L.slice(2)) { go(F, 9); F.unsure = F !== L[2]; } run(V, L, s, 1, 1.4); for (const F of L.slice(3)) { go(F, 1); F.unsure = true; } run(V, L, s, 1.4, 1.6); for (const F of L.slice(0, 2)) F.unsure = true; run(V, L, s, 1.6, 3); check("the others have gone back: one alone doesn't get by on what was clear before", s.page === 1); }
  { const L = five(), [V, s] = start(L), good = { mass: 1, margin: 0.8 }; hear(L, good, 0.05); go(L[0], 9); for (const F of L.slice(1)) F.unsure = true; run(V, L, s, 1, 4); check("one alone, the others unsure: not even when it fits well", s.page === 1); }
  { const L = five(), [V, s] = start(L), good = { mass: 1, margin: 0.8 }; hear(L, good, 0.05); for (const F of L) go(F, 9); run(V, L, s, 1, 1.1); hear(L, good, 0.9); for (const F of L) F.unsure = true; run(V, L, s, 1.1, 4); hear(L, good, 0.05); for (const F of L) F.unsure = false; run(V, L, s, 4, 4.1); check("the time the sound fitted badly doesn't count", s.page === 1); run(V, L, s, 4.1, 4.4); check("... and then it does", s.page !== 1); }
  { const L = five(), [V, s] = start(L); for (const F of L) go(F, 3); run(V, L, s, 1, 1.02); check("two bars on: no wait", !V.held && s.page === 2); }
}
// two sections: a taught one of 100 frames, then the sheet music, bars of the given lengths
const two = (bars, position = 0) => {
  const played = [...Array(100).fill(-1), ...bars.flatMap((n, b) => Array(n).fill(b))], n = played.length;
  return { position, status: "following", unsure: false, page: 1, lesson: { length: n, played, measure: played, starts: [0, 100], ends: [100, n], startOf: played.map((_, j) => (j < 100 ? 0 : 100)) } };
};
{
  const near = [2, 2, 2, 2].map((b) => at(b, { unsure: true })), B = at(20), V = new Vote([1]), list = [B, ...near];
  let r = { lead: B, page: 1 };
  for (let t = 0; t < 8.95; t += 0.02) r = V.step(list, r.lead, r.page, t);
  check("alone and far away, the others unsure on the page: not before nine seconds", r.page === 1);
  for (let t = 8.96; t < 9.1; t += 0.02) r = V.step(list, r.lead, r.page, t);
  check("... then its page", r.lead === B && r.page === 7);
  const W = new Vote([1]), C = at(4), D = at(1, { unsure: true });
  check("alone on the page or next to it: the one in charge stays", W.step([D, C, at(1, { unsure: true })], D, 1, 0).lead === D);
}
{
  const F = {}, G = {}, S = new Steady();
  check("a new one in charge a little behind: the log waits for it", [S.step(F, 500, 0), S.step(G, 350, 0), S.step(G, -1, 0), S.step(G, 499, 0), S.step(G, 502, 0), S.step(G, 501, 0)].join() === "500,500,-1,500,502,501");
  check("... unless the place jumped", S.step(F, 300, 1) === 300 && S.step(G, 290, 1) === 300 && S.step(G, 100, 2) === 100);
  S.step(G, -1, 3);
  check("... also when that place counted only later, and another one leads by then", S.step(F, 50, 3) === 50 && S.step(F, 60, 3) === 60);
  const H = new HeldPlaces(), played = Array.from({ length: 100 }, (_, j) => j >> 2);
  const log = [H.step(0, 80, false, played), H.step(1, 8, true, played), H.step(2, 60, true, played), H.step(3, -1, true, played), H.step(4, 61, true, played), H.step(5, 62, false, played), H.step(6, 63, false, played)];
  check("played while a jump was held: logged once the place counts, what was left for another place isn't", JSON.stringify(log) === "[[],[],[],[],[],[[2,60],[4,61]],[]]");
  H.step(7, 8, true, played);
  check("... and dropped when it didn't come true", H.step(8, 64, false, played).length === 0 && !H.kept.length);
}
{
  const F = at(2);
  F.lesson.turns = [{ frame: 12, page: 2 }]; F.turnIndex = 1; F.page = 2;
  check("it has turned a beat early itself: the page turns when it leads", pageFor(F, 1) === 2);
}
check("the last bar of a page, the next page already showing: it stays", pageFor(at(2), 2) === 2);
check("the middle of a page, the next page showing: back to this one", pageFor(at(1), 2) === 1);
check("elsewhere in the piece: its page", pageFor(at(9), 1) === 4);
check("the same place at another tempo: the same bar, as far into it", placeIn(two([40, 10, 40]), two([80, 10, 80], 100 + 90 + 40)) === 100 + 50 + 20 && placeIn(two([80, 10, 80]), two([40, 10, 40], 100 + 45)) === 100 + 85);
check("... and in a section taught by playing", placeIn(two([40]), two([80], 30)) === 30);
check("a taught section counts as a place", sureBar(two([40], 30)) === 1e6 && sureBar(two([40], 110)) === 0 && place(two([40], 30)) !== place(two([40], 110)));
process.exit(bad ? 1 : 0);
