// evid.mjs: what speaks for the place a follower is at (EV=1 in replayN.mjs and follow.one.mjs): [belief of the notes near it in %, how badly the notes fit there x100, the best fit 8 s and more away x100,
// tenths of a second since those notes, how badly the sound fits x100, updates of the note belief]; -1: nothing heard yet. For ab/conf.py (can a jump count sooner when the evidence is strong?)
export function evid(F) {
  const B = F.noteBelief, rc = Math.round(100 * (F.recentCost ?? -.01));
  if (!B || !B.cost) return [-1, -1, -1, -1, rc, 0];
  const s = B.s, c = s.coarseIndex(Math.max(F.lesson.startOf[F.position], F.position - B.sinceUpTo)), r = B.cfg.radius; let near = Infinity, far = Infinity;
  for (let k = 0; k < B.M; k++) { const d = Math.abs(k - c); if (d <= r) { if (B.cost[k] < near) near = B.cost[k]; } else if (Math.abs(s.endFrame[k] - F.position) > 400 && B.cost[k] < far) far = B.cost[k]; }
  return [Math.round(100 * B.massNear(c)), Math.round(100 * near), far < Infinity ? Math.round(100 * far) : 999, Math.round(B.sinceUpTo / 5), rc, B.updates];
}
