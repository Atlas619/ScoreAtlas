// trills.mjs: runs of four and more quick notes (0.26 of a quarter at most apart) that change between the same two neighboring pitches (1 or 2 semitones), as trills are written out in the true scores
export function trillRuns(notes) {
  const out = [], N = [...notes].sort((a, b) => a.start - b.start), used = new Set();
  for (const n of N) { if (used.has(n)) continue; for (const d of [1, 2, -1, -2]) { const run = [n]; let want = n.midi + d, at = n.start;
      for (;;) { const next = N.find((x) => !used.has(x) && x.midi === want && x.start > at + 0.01 && x.start <= at + 0.26); if (!next) break; run.push(next); at = next.start; want = run.length % 2 ? n.midi + d : n.midi; }
      if (run.length >= 4) { run.forEach((x) => used.add(x)); out.push(run); break; } } }
  return out;
}
