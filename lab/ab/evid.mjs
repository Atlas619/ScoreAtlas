// evid.mjs: what speaks for the place a follower is at (EV=1 in replayN.mjs and follow.one.mjs): [belief of the notes near it in %, how badly the notes fit there x100, the best fit 8 s and more away x100,
// tenths of a second since those notes, how badly the sound fits x100, updates of the note belief, 1: a pause since those notes, 1: the best of those far places is a copy of this one, belief there in %, and where the notes alone say it is: bar, belief in %, cost x100]; -1: nothing heard yet. For ab/conf.py (can a jump count sooner when the evidence is strong?)
export function evid(F) {
  const e = F.evidence(), rc = Math.round(100 * (F.recentCost ?? -.01)); // (the app's own, engine/follower.js)
  const N = F.noteBelief, w = N?.cost ? N.best() : null, know = w ? [F.lesson.measure[N.s.endFrame[w.coarse]], Math.round(100 * w.mass), Math.round(100 * N.cost[w.coarse])] : [-1, 0, 0]; // (where the notes alone say it is)
  if (!e) return [-1, -1, -1, -1, rc, 0, 0, 0, 0, ...know];
  // a pause since those notes were heard; the place 8 s and more away where they fit best: is it a copy (written or near) of the one the follower is at, and the belief there
  const B = F.noteBelief, s = B.s, at = Math.max(F.lesson.startOf[F.position], F.position - F.heard.lag - ((F.clock || 0) - F.heard.clock)); let b = -1;
  for (let k = 0; k < B.M; k++) if (Math.abs(s.endFrame[k] - at) > 400 && (b < 0 || B.cost[k] < B.cost[b])) b = k;
  const copy = b >= 0 && F.copyOf(s.endFrame[b], at);
  return [Math.round(100 * e.mass), Math.round(100 * e.near), Math.round(100 * (e.near + e.margin)), Math.round(((F.clock || 0) - F.heard.clock) / 5), rc, B.updates, +(F.pausedAt > F.heard.clock), +copy, copy ? Math.round(100 * B.massNear(b)) : 0, ...know];
}
