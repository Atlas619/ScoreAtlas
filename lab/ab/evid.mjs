// evid.mjs: what speaks for the place a follower is at (EV=1 in replayN.mjs and follow.one.mjs): [belief of the notes near it in %, how badly the notes fit there x100, the best fit 8 s and more away x100,
// tenths of a second since those notes, how badly the sound fits x100, updates of the note belief]; -1: nothing heard yet. For ab/conf.py (can a jump count sooner when the evidence is strong?)
export function evid(F) {
  const e = F.evidence(), rc = Math.round(100 * (F.recentCost ?? -.01)); // (the app's own, engine/follower.js)
  return e ? [Math.round(100 * e.mass), Math.round(100 * e.near), Math.round(100 * (e.near + e.margin)), Math.round(((F.clock || 0) - F.heard.clock) / 5), rc, F.noteBelief.updates] : [-1, -1, -1, -1, rc, 0];
}
