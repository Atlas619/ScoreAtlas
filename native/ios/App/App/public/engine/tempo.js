// The pianist's tempo, learned from their playing (1.2.3).
//
// Sheet music without a tempo marking is made at 90 quarter notes a minute, and a marking is often far from how a
// piece is played (the owner plays Encourage One Another about 2.2x and the Schumann about 1.5x the reference). The
// follower copes with a different tempo (it may move up to 3 frames of the reference per frame heard), but a
// reference made at the pianist's own tempo matches better: on the owner's memos, following by sound with the
// reference at 2x for Encourage One Another went from 45-67% right to 72-82% (all five memos better), and at 1.5x
// for the Schumann from 59.5% to 65.8%.
//
// playedPace measures, after a session, how fast the pianist moved through the reference where the follower was sure
// of the place (4-second stretches with no unsure moment, moving on, no restart); nextScale turns the last sessions'
// measures into the scale the sheet music is made at, changed only when it settles more than 25% away. When the
// reference is much slower than the playing, the follower creeps along at about its own pace and catches up with
// small jumps forward: those count (on the owner's Encourage One Another at 90, stretches without jumps read 1.1x,
// with the catch-up jumps 2.1-2.4x, as the answer key says).

export const TEMPO_SETTINGS = {
  sample: 0.5, // seconds between the places looked at
  window: 4, // seconds of following in one measure
  step: 2, // seconds between windows
  minWindows: 5, // fewer than this: no measure for the session (about 12 s of following)
  // the share of the session the windows cover (windows x step over its length): under this the follower was mostly
  // lost or unsure, and what it was sure of may be the wrong place (public set: a Beethoven sonata followed 39% right
  // at the default tempo read 0.35x for 2.3x, covering 20%; every reading covering 25% or more was within about 20%)
  minShare: 0.25,
  jump: 4, // seconds of the reference the follower may move on between two looks (a catch-up jump); more: a restart
  trim: 0.2, // the share of windows left out at each end
  back: 0.3, // seconds of the reference the follower may step back (a small correction) inside a window
  minAdvance: 1, // seconds of the reference a window must move on (a held chord or a pause isn't a pace)
  minScale: 0.5,
  maxScale: 3,
  change: 1.25, // the scale changes only when the pianist's pace is this far from it
  keep: 5, // the last sessions that count
};

// time: each logged frame's time (s); pos: the follower's lesson frame when sure, else -1; n: frames logged;
// frameRate: lesson frames a second; keep(j): false for lesson frames not to count (e.g. a taught section).
// Returns { windows, share, ratio } (ratio = reference seconds per second played) or null.
export function playedPace(time, pos, n, frameRate = 50, keep = null, cfg = TEMPO_SETTINGS) {
  if (!n) return null;
  // the place every cfg.sample seconds (null where the log has a gap)
  const samples = [];
  for (let i = 0, t = time[0]; t <= time[n - 1] + 1e-9; t += cfg.sample) {
    while (i < n - 1 && time[i] < t - 1e-9) i++;
    samples.push(Math.abs(time[i] - t) <= cfg.sample / 4 ? i : null);
  }
  const good = (i) => i !== null && pos[i] >= 0 && (!keep || keep(pos[i]));
  const per = Math.round(cfg.window / cfg.sample), every = Math.max(1, Math.round(cfg.step / cfg.sample));
  const maxStep = cfg.jump * frameRate, back = cfg.back * frameRate;
  const ratios = [];
  for (let a = 0; a + per < samples.length; a += every) {
    let ok = true;
    for (let k = a; k <= a + per && ok; k++) {
      if (!good(samples[k])) ok = false;
      else if (k > a) {
        const d = pos[samples[k]] - pos[samples[k - 1]];
        if (d > maxStep || d < -back) ok = false;
      }
    }
    if (!ok) continue;
    const i0 = samples[a], i1 = samples[a + per];
    const moved = pos[i1] - pos[i0], seconds = time[i1] - time[i0];
    if (moved < cfg.minAdvance * frameRate || seconds <= 0) continue;
    ratios.push(moved / (seconds * frameRate));
  }
  if (ratios.length < cfg.minWindows) return null;
  const share = (ratios.length * cfg.step) / Math.max(time[n - 1] - time[0], 1e-9);
  if (share < cfg.minShare) return null;
  // a trimmed mean (the middle 60%): catch-up jumps make the windows' ratios come in two kinds (one jump or two), whose
  // median is off; held chords and wrong jumps fall in the trimmed ends
  ratios.sort((x, y) => x - y);
  const cut = Math.floor(ratios.length * cfg.trim), mid = ratios.slice(cut, ratios.length - cut);
  const ratio = mid.reduce((a, b) => a + b, 0) / mid.length;
  return { windows: ratios.length, share: Math.round(Math.min(1, share) * 100) / 100, ratio: Math.round(ratio * 1000) / 1000 };
}

// current: the scale the sheet music is made at now; history: the pianist's pace in the last sessions, each as a
// scale of the written tempo (the session's ratio times the scale it was followed with), oldest first.
export function nextScale(current, history, cfg = TEMPO_SETTINGS) {
  const last = history.filter((x) => x > 0).slice(-cfg.keep).sort((x, y) => x - y);
  if (!last.length) return current;
  const h = last.length >> 1;
  let m = last.length % 2 ? last[h] : (last[h - 1] + last[h]) / 2;
  m = Math.min(cfg.maxScale, Math.max(cfg.minScale, m));
  const away = m > current ? m / current : current / m;
  return away < cfg.change ? current : Math.round(m * 100) / 100;
}
