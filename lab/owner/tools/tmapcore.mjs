// The per-bar tempo map (lab), shared by tempomap.mjs (owner memos) and ab/follow.mjs --selfmap (public set).
// sessions: [{ t: frame times, p: sure lesson frame or -1, meas: bar of each lesson frame, scale: the reference's scale }]
// Windows as engine/tempo.js playedPace (4 s, samples 0.5 s apart, all sure, catch-up jumps up to 4 s of reference per
// 0.5 s, back at most 0.3 s, at least 1 s moved), every 1 s, attributed to the bars they cover; per bar the median
// (2+ windows), gaps filled from the nearest measured bars within 10, else the global median; smoothed by a running
// median over +-smooth bars; clamped 0.5-3.
export function tempoMap(sessions, nbars, smooth = 5, FR = 50) {
  const SAMPLE = 0.5, WIN = 4, STEP = 1;
  const per = new Map(), all = [];
  for (const { t, p, meas, scale } of sessions) {
    const idx = []; let next = t[0];
    for (let i = 0; i < t.length; i++) if (t[i] >= next - 1e-6) { idx.push(i); next = t[i] + SAMPLE; }
    const per4 = Math.round(WIN / SAMPLE), stepS = Math.round(STEP / SAMPLE);
    for (let s = 0; s + per4 < idx.length; s += stepS) {
      let ok = true;
      for (let k = s; k <= s + per4 && ok; k++) if (p[idx[k]] < 0) ok = false;
      for (let k = s + 1; k <= s + per4 && ok; k++) { const dp = p[idx[k]] - p[idx[k - 1]]; if (dp > 4 * FR || dp < -0.3 * FR) ok = false; }
      if (!ok) continue;
      const a = p[idx[s]], b = p[idx[s + per4]], secs = t[idx[s + per4]] - t[idx[s]];
      if (b - a < FR || secs <= 0) continue;
      const r = (b - a) / (secs * FR) * scale;
      all.push(r);
      const bars = new Set(); for (let j = a; j <= b; j++) if (meas[j] >= 0) bars.add(meas[j]);
      for (const m of bars) { if (!per.has(m)) per.set(m, []); per.get(m).push(r); }
    }
  }
  const med = (v) => { v = [...v].sort((x, y) => x - y); return v.length % 2 ? v[v.length >> 1] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2; };
  const g = all.length ? med(all) : 1;
  const raw = Array.from({ length: nbars }, (_, m) => (per.has(m) && per.get(m).length >= 2 ? med(per.get(m)) : null));
  const filled = raw.map((v, m) => {
    if (v !== null) return v;
    let l = -1, r = -1;
    for (let k = m - 1; k >= Math.max(0, m - 10); k--) if (raw[k] !== null) { l = k; break; }
    for (let k = m + 1; k <= Math.min(nbars - 1, m + 10); k++) if (raw[k] !== null) { r = k; break; }
    if (l >= 0 && r >= 0) return (raw[l] + raw[r]) / 2;
    if (l >= 0) return raw[l]; if (r >= 0) return raw[r];
    return g;
  });
  // MAPSHRINK=a (lab): each bar's scale pulled toward the global one, g * (s / g)^a (a = 1: none)
  const A = process.env.MAPSHRINK ? Number(process.env.MAPSHRINK) : 1;
  const scale = filled.map((_, m) => Math.min(3, Math.max(0.5, (A === 1 ? med(filled.slice(Math.max(0, m - smooth), m + smooth + 1)) : g * Math.pow(med(filled.slice(Math.max(0, m - smooth), m + smooth + 1)) / g, A)))));
  return { global: g, covered: raw.filter((v) => v !== null).length, windows: all.length, scale };
}
