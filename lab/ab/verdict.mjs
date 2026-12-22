// node ab/verdict.mjs BASE:NEW [BASE:NEW ...]   (one pair per tempo seed; paths without .p0.tmp, from the scratchpad)
// Is a change real or luck? Pooled right / wrong bars and pages with a 95% interval: pieces are drawn again 4000 times,
// all seeds of a piece together (seeds of one piece aren't independent evidence).
import fs from "node:fs"; import { differ } from "./prov.mjs";
// First: were the two run with the same things, but for what is tested? More than one difference, or parts that differ: refused.
// (DIFF=a,b names differences that are meant, DIFF=any takes all.)
const runs = (L) => [0, 1].flatMap((p) => { const f = `${L}.p${p}.tmp`; return fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter((l) => l.startsWith('{"run"')).map((l) => JSON.parse(l).run) : []; });
for (const pr of process.argv.slice(2)) { const [A, B] = pr.split(":").map(runs), no = (t) => { console.log(`${pr}: NOT COMPARED, ${t}`); process.exit(2); };
  if (!A.length || !B.length) { console.log(`${pr}: made before 2026-12-22, doesn't say what it ran with; check by hand`); continue; }
  for (const R of [A, B]) for (const r of R) { const d = differ(R[0], r); if (d.length) no(`one run's parts differ: ${d.map((x) => x[0]).join(", ")}`); }
  const d = differ(A[0], B[0]), meant = (process.env.DIFF || "").split(","), extra = d.filter((x) => !meant.includes(x[0]) && !meant.includes("any"));
  console.log(`${pr}: differs in ${d.map((x) => `${x[0]} (${x[1]} -> ${x[2]})`).join(", ") || "nothing"}`); if (extra.length > 1 || (extra.length && meant[0])) no("more than one thing differs (DIFF=names if meant)"); }
const load = (L) => { const m = new Map(); for (const p of [0, 1]) { const f = `${L}.p${p}.tmp`; if (fs.existsSync(f)) for (const l of fs.readFileSync(f, "utf8").split("\n")) if (l.startsWith("{")) { const j = JSON.parse(l); if (j.practice) m.set(j.tag, j.practice); } } return m; };
const by = new Map(), val = (x) => [x.n * x.right, x.n * (1 - x.right - x.none), x.n * x.page]; let seeds = 0;
for (const pr of process.argv.slice(2)) { const [A, B] = pr.split(":").map(load); seeds++; const s = [0, 0, 0, 0, 0, 0]; let n = 0; for (const [t, x] of B) { const y = A.get(t); if (!y) continue; const a = val(y), b = val(x), r = by.get(t) || { n: 0, d: [0, 0, 0], a: [0, 0, 0] }; r.n += x.n; for (let k = 0; k < 3; k++) { r.d[k] += b[k] - a[k]; r.a[k] += a[k]; s[k] += a[k]; s[k + 3] += b[k]; } n += x.n; by.set(t, r); } const p = (i) => (100 * s[i] / n).toFixed(2); console.log(`${pr.split(":")[1].split("/").pop()}: right ${p(0)} -> ${p(3)}  wrong ${p(1)} -> ${p(4)}  page ${p(2)} -> ${p(5)}  (${n} moments)`); }
const P = [...by.values()], N = P.reduce((q, r) => q + r.n, 0); let sd = 9; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
const boot = Array.from({ length: 4000 }, () => { let n = 0; const d = [0, 0, 0]; for (let i = 0; i < P.length; i++) { const r = P[Math.floor(rnd() * P.length)]; n += r.n; for (let k = 0; k < 3; k++) d[k] += r.d[k]; } return d.map((x) => 100 * x / n); });
["right", "wrong", "page"].forEach((nm, k) => { const v = boot.map((b) => b[k]).sort((a, b) => a - b), m = 100 * P.reduce((q, r) => q + r.d[k], 0) / N, lo = v[100], hi = v[3899], good = nm === "wrong" ? hi < 0 : lo > 0, bad = nm === "wrong" ? lo > 0 : hi < 0; console.log(`${nm.padEnd(5)} ${m >= 0 ? "+" : ""}${m.toFixed(2)}  95% ${lo.toFixed(2)} to ${hi.toFixed(2)}  ${good ? "better" : bad ? "WORSE" : "could be luck"}`); });
const e = [...by].map(([t, r]) => [t, 100 * r.d[0] / r.n]); console.log(`${P.length} pieces, ${seeds} seed(s): ${e.filter((x) => x[1] > 1).length} up, ${e.filter((x) => x[1] < -1).length} down; lowest ${e.sort((a, b) => a[1] - b[1]).slice(0, 3).map((x) => `${x[0]} ${x[1].toFixed(1)}`).join(", ")}`);
