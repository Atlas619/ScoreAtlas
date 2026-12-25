// conf.mjs MODE SOURCE... : can a place that was jumped to count sooner when the evidence for it is strong? (step 2 of "sure first": make the jumps faster)
// SOURCE: own:REPLAY (conf.own.mjs, only here) or pub:DIR (tracks of a GitHub run with TRACK=1 EV=1: DIR/PIECE/s*.raw.trk).
//   ask    what the place most of them have jumped to is like, 0.1 s after 0.1 s, and how often it is right by what is known then
//   fit    a logistic model of "this place is right" on those moments (half of the pieces to fit, the other half to look at), its weights as JSON on the last line
//   run    the app's own Vote with MODEL=weights.json: a place counts once it is right with a chance of TH (0.97), or by the rule as it is when the chance is at least LOW (0); HOLD: for that many seconds: own -> a replay OUT (for ab/land.py), pub -> OUT/PIECE/*.trk (for ab/sure2.py --ran). OUT=... ; without MODEL the rule as it is
//          BUILT=1: with the evidence as built into voters.js (MODEL, TH, LOW, HOLD then set the app's own weights and limits)
// VOTERS=path of voters.js (default nadd2/xs4/engine/voters.js)
import fs from "node:fs";
import path from "node:path";
const S = process.env.LAB || path.resolve(path.dirname(new URL(import.meta.url).pathname), ".."), [mode, ...sources] = process.argv.slice(2);
const VM = await import(path.resolve(S, process.env.VOTERS || "nadd2/xs4/engine/voters.js"));
const read = (f) => JSON.parse(fs.readFileSync(f)), lines = (f) => fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));

// one recording: { name, group, page (at the start), top (bars), rows: [{ t, tk, ev, flip, ok: [bars that are right] or null }], done(out) }
async function* load(src) {
  const [kind, where] = [src.slice(0, 3), src.slice(4)];
  if (kind === "own") yield* (await import("./conf.own.mjs")).load(where, S, read);
  else for (const d of fs.readdirSync(where)) for (const f of fs.existsSync(`${where}/${d}`) && fs.statSync(`${where}/${d}`).isDirectory() ? fs.readdirSync(`${where}/${d}`) : []) {
    if (!f.endsWith(".trk")) continue;
    const T = lines(`${where}/${d}/${f}`), hand = f.startsWith("sf"); if (!T.length || !T[0][9]) continue;
    yield { name: `${d}/${f}`, group: d, pub: T, file: `${d}/${f}`, page: T[0][6], toKey: (b) => b,
      rows: T.map((x, i) => ({ t: x[1], tk: x[7], ev: x[9], flip: hand && i && x[0] >= 0 && x[0] !== T[i - 1][0] && x[4] ? { page: x[4] } : null, ok: x[0] >= 0 && x[3] >= 0 && x[2] > .3 ? [x[3]] : null })) };
  }
}

// what is known about the place most of them have jumped to. m: mass of the note belief there, n: how much better the notes fit there than elsewhere, near: how badly they fit there, s: how badly the sound does (the best of those that are there)
const ALL = ["one", "sure2", "sure3", "sure4", "sure5", "time2", "time4", "mass", "mass2", "margin", "near", "sound", "stale", "against", "back", "faraway", "fresh", "there3", "there4", "there5", "been", "begun", "new"], NAMES = process.env.ONLY ? process.env.ONLY.split(",") : ALL, PICK = NAMES.map((n) => ALL.indexOf(n)); // ONLY=one,mass,...: a smaller model
// the pianist's habits so far in this recording, from what the app has shown: been here in the last 10 minutes, begun here before (after a jump), never been here. HIST: the bars shown, HIST.begun: where counted jumps landed
let HIST = new Map(); const habits = (b, time) => { let last = -1e9; for (let k = b - 1; k <= b + 1; k++) last = Math.max(last, HIST.get(k) ?? -1e9); return [time - last < 600, (HIST.begun || []).some((x) => Math.abs(x - b) <= 1), last < 0]; };
function features(V, F, time) {
  const f = V.found, ANY = +(process.env.ANY || 0); if (!f || (!f.sure && !ANY)) return null; // (ANY=1: also while none of those that are there is sure; there3..5: how many are there, sure or not)
  const at = (G) => VM.place(G), there = F.filter((G) => G.status === "following" && Math.abs(at(G) - f.bar) <= 2), S1 = there.filter((G) => !G.unsure); if ((!S1.length && !ANY) || there.length < +(process.env.MIN || 1)) return null; // (MIN=3: only while at least three are there)
  const E = there.map((G) => G.ev).filter((e) => e[0] >= 0), mass = E.map((e) => e[0] / 100).sort((a, b) => b - a), margin = Math.max(-1, ...E.map((e) => Math.min(1, (e[2] - e[1]) / 100))), near = Math.min(1.5, ...E.map((e) => e[1] / 100)), sound = Math.min(1.5, ...there.map((G) => G.ev[4] / 100));
  const from = V.at ? V.at.bar : -1, d = f.bar - from, h = (i) => Math.min(1.5, f.held[i] ?? 0);
  const others = F.filter((G) => G.status === "following" && !G.unsure && !there.includes(G)).length;
  if (!E.length) return null; // (nothing heard in the notes: the rule decides alone)
  const all = [1, f.sure > 1, f.sure > 2, f.sure > 3, f.sure > 4, h(1), h(3), mass[0] ?? 0, mass[1] ?? 0, margin, near, sound, Math.min(3, Math.min(...E.map((e) => e[3]), 30) / 10), others, from >= 0 && d < 0 && d > -25, from >= 0 && Math.abs(d) > 40, E.length ? Math.min(20, Math.max(...E.map((e) => e[5]))) / 20 : 0, there.length > 2, there.length > 3, there.length > 4, ...habits(f.bar, time)].map(Number); return PICK.map((i) => all[i]);
}
const W = process.env.MODEL ? read(process.env.MODEL).w : null, TH = +(process.env.TH || .97), LOW = +(process.env.LOW || 0), HOLD = +(process.env.HOLD || 0), sig = (x) => 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, x)))), P = (w, x) => sig(x.reduce((a, v, i) => a + v * w[i], 0));

if (process.env.BUILT && W) VM.VOTE_SETTINGS.clear = { chance: TH, weak: LOW, hold: HOLD, weights: Object.fromEntries(["base", "four", "five", "mass", "margin", "sound"].map((k, i) => [k, W[i]])) }; // (MODEL with ONLY=one,sure4,sure5,mass,margin,sound)

// PAUSE=1: notes from before a pause say nothing. COPY=1: notes that fit a copy of this place better speak for it as well (never more than for its copy)
const heard = (e) => (process.env.PAUSE && e[6] ? [-1, -1, -1, -1, e[4], 0] : process.env.COPY && e[7] && e[2] < e[1] ? [Math.min(100, e[0] + e[8]), e[2], e[2], ...e.slice(3)] : e);

// the app's own vote on one recording; each(x): every moment at which a place that was jumped to is known
function simulate(R, each) {
  const top = 1 + R.rows.reduce((a, x) => Math.max(a, x.tk[0], x.tk[3], x.tk[6], x.tk[9], x.tk[12]), 0), votes = Array.from({ length: top }, () => ({}));
  for (const { tk } of R.rows) for (let i = 0; i < 15; i += 3) if (tk[i] >= 0) votes[tk[i]][tk[i + 2]] = (votes[tk[i]][tk[i + 2]] || 0) + 1;
  let last = 1; const pageAt = votes.map((v) => (last = +(Object.entries(v).sort((a, b) => b[1] - a[1])[0] || [last])[0])), idx = pageAt.map((_, i) => i);
  const lesson = { length: top, measure: idx, played: idx, pageAt, starts: [0], ends: [top], startOf: idx.map(() => 0), endOf: idx.map(() => top), turns: [] };
  const F = Array.from({ length: 5 }, () => ({ lesson, position: 0, page: R.page, moves: 0, status: "following", unsure: false, ev: [-1, -1, -1, -1, 0, 0] })), V = new VM.Vote([R.page]); let lead = F[0], page = R.page, now = 0;
  if (W && !process.env.BUILT) { const base = V.agreed.bind(V); V.agreed = (p) => { const b = base(p); if (!V.found || Math.abs(V.found.bar - p.bar) > 2) return b; const x = features(V, F, now); if (!x) return b; const q = P(W, x); if (q < TH || (V.strong && Math.abs(V.strong.bar - V.found.bar) > 6)) V.strong = null; if (q >= TH) V.strong ??= { t: now, bar: V.found.bar }; return (q >= TH && now - V.strong.t >= HOLD - 1e-6) || (b && (q >= LOW || V.found.held.some((s) => s >= 9))); }; }
  // ORACLE=1: the best possible case, a place that is right counts at once (the rule as it is for the others); 2: and a wrong one never
  let row; if (process.env.ORACLE) { const base = V.agreed.bind(V); V.agreed = (p) => { const right = !!row.ok && row.ok.some((b) => Math.abs(b - R.toKey(p.bar)) <= 2); return right || (process.env.ORACLE === "1" && base(p)); }; }
  if (process.env.SURE) VM.VOTE_SETTINGS.sure = process.env.SURE.split(",").map(Number);
  const out = []; HIST = new Map(); HIST.begun = [];
  for (row of R.rows) {
    now = row.t;
    F.forEach((G, i) => { const b = row.tk[3 * i], st = row.tk[3 * i + 1]; if (b >= 0) { if (b - G.position < -4 || b - G.position > 6) G.moves++; G.position = b; } G.status = st ? "following" : "searching"; G.unsure = st === 1; G.page = row.tk[3 * i + 2]; G.ev = heard(row.ev.slice(i * row.ev.length / 5, (i + 1) * row.ev.length / 5)); if (process.env.BUILT) { const e = G.ev; G.heard = e[6] ? null : {}; G.recentCost = e[4] / 100; G.evidence = () => (e[0] < 0 ? null : { mass: e[0] / 100, near: e[1] / 100, margin: (e[2] - e[1]) / 100 }); } });
    if (row.flip && !(row.flip.from !== undefined && Math.abs(page - row.flip.from) > 2 && Math.abs(page - row.flip.page) > 2)) { page = row.flip.page; V.told([page]); }
    if (lead.page === page + 1 && V.counts(lead)) page = lead.page; // (it turned by itself)
    const before = lead, was = lead.position, r = V.step(F, lead, page, now); lead = r.lead; page = r.page;
    out.push({ bar: lead.position, page, st: V.held || Math.abs(lead.page - page) > 1 ? (V.held ? 1 : 0) : lead.status === "following" ? (lead.unsure ? 1 : 2) : 0, moved: lead !== before || lead.position - was < -4 || lead.position - was > 6 });
    { const o = out[out.length - 1]; if (o.st === 2) HIST.set(o.bar, now); if (o.moved && o.st === 2) HIST.begun.push(o.bar); }
    if (each && V.found && row.ok) { const x = features(V, F, now); if (x) each({ x, right: row.ok.some((b) => Math.abs(b - R.toKey(V.found.bar)) <= 2), held: V.held, name: R.name, group: R.group, t: now, bar: V.found.bar, sure: V.found.sure, time4: V.found.held[3] ?? 0 }); }
  }
  return out;
}

const D = []; let k = 0;
for (const src of sources) for await (const R of load(src)) {
  if (mode === "run") {
    const o = simulate(R), OUT = process.env.OUT; k++;
    if (R.own) (await import("./conf.own.mjs")).write(R, o, S, OUT);
    else { fs.mkdirSync(path.dirname(`${OUT}/${R.file}`), { recursive: true }); fs.writeFileSync(`${OUT}/${R.file}`, R.pub.map((x, i) => JSON.stringify([...x.slice(0, 6), o[i].page, x[7], o[i].st === 2 ? o[i].bar : -1])).join("\n") + "\n"); }
  } else simulate(R, (e) => D.push(e));
}
if (mode === "run") { console.log(`${k} recordings -> ${process.env.OUT}`); process.exit(0); }
const pc = (L) => (L.length ? `${(100 * L.filter((e) => e.right).length / L.length).toFixed(1)}% of ${L.length}` : "-");
console.log(`${D.length} moments with a place that was jumped to; right ${pc(D)}`);
if (mode === "ask") {
  for (const n of [1, 2, 3, 4, 5]) console.log(`${n} sure:`, [[0, .05], [.05, .25], [.25, .5], [.5, 9]].map(([a, b]) => `${a}-${b} s ${pc(D.filter((e) => e.sure === n && e.x[n === 1 ? 5 : n >= 4 ? 6 : 5] >= a && e.x[n === 1 ? 5 : n >= 4 ? 6 : 5] < b))}`).join(" | "));
  for (const [i, cuts] of [[7, [.2, .5, .8, .95]], [8, [.2, .5, .8, .95]], [9, [0, .05, .1, .2]], [10, [.3, .4, .5, .6]], [11, [.1, .2, .3, .4]], [13, [1, 2]], [14, [1]], [15, [1]], [16, [.2, .5]]]) console.log(NAMES[i].padEnd(8), [-9, ...cuts].map((a, j) => `>=${a}: ${pc(D.filter((e) => e.x[i] >= a && e.x[i] < (cuts[j] ?? 99)))}`).join(" | "));
}
if (mode === "fit") {
  // (moments of one jump are much alike: each counts by one over the number of moments of its jump)
  let id = 0; D.forEach((e, i) => { const p = D[i - 1]; e.id = p && p.name === e.name && e.t - p.t < .35 && Math.abs(e.bar - p.bar) <= 6 ? p.id : ++id; }); const size = new Map(); for (const e of D) size.set(e.id, (size.get(e.id) || 0) + 1); for (const e of D) e.weight = 1 / Math.sqrt(size.get(e.id));
  const G = [...new Set(D.map((e) => e.group))].sort(), n = NAMES.length;
  const fit = (L) => { let w = new Array(n).fill(0); const l2 = .5; // Newton steps
    for (let it = 0; it < 25; it++) { const g = w.map((v, i) => -l2 * v * (i > 0)), H = w.map((_, i) => w.map((__, j) => (i === j ? (i ? l2 : 1e-6) : 0))); for (const e of L) { const p = P(w, e.x), r = e.weight * (e.right - p), q = e.weight * p * (1 - p) + 1e-9; for (let i = 0; i < n; i++) { if (!e.x[i]) continue; g[i] += r * e.x[i]; for (let j = 0; j < n; j++) H[i][j] += q * e.x[i] * e.x[j]; } }
      const A = H.map((r, i) => [...r, g[i]]); for (let i = 0; i < n; i++) { let m = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[m][i])) m = r; [A[i], A[m]] = [A[m], A[i]]; for (let r = 0; r < n; r++) if (r !== i) { const f = A[r][i] / A[i][i]; for (let c = i; c <= n; c++) A[r][c] -= f * A[i][c]; } }
      const d = A.map((r, i) => r[n] / r[i]); w = w.map((v, i) => v + d[i]); if (Math.max(...d.map(Math.abs)) < 1e-6) break; } return w; };
  const odd = new Set(G.filter((_, i) => i % 2)), A = D.filter((e) => odd.has(e.group)), B = D.filter((e) => !odd.has(e.group));
  const test = (w, L) => { for (const e of L) e.p = P(w, e.x); };
  test(fit(A), B); test(fit(B), A); // each piece judged by the model of the others
  console.log(`${id} jumps, ${G.length} pieces; judged by a model that never saw the piece:`); for (const [a, b] of [[0, .5], [.5, .8], [.8, .9], [.9, .95], [.95, .97], [.97, .98], [.98, .99], [.99, 1.01]]) console.log(`  says ${a}-${Math.min(1, b)}: ${pc(D.filter((e) => e.p >= a && e.p < b))}, before the rule lets it count: ${pc(D.filter((e) => e.p >= a && e.p < b && e.held))}`);
  const B2 = D.filter((e) => e.held), ll = (L) => -L.reduce((a, e) => a + e.weight * Math.log(Math.max(1e-6, e.right ? e.p : 1 - e.p)), 0) / L.reduce((a, e) => a + e.weight, 0); console.log(`log loss ${ll(D).toFixed(4)}, while the rule waits ${ll(B2).toFixed(4)}; while it waits, let in at once with 90% / 95% right:`, [.9, .95].map((goal) => { const L = [...B2].sort((a, b) => b.p - a.p); let ok = 0, best = 0; L.forEach((e, i) => { ok += e.right; if (ok / (i + 1) >= goal) best = i + 1; }); return `${(100 * best / L.length).toFixed(1)}%`; }).join(" / "));
  const w = fit(D); console.log(NAMES.map((m, i) => `${m} ${w[i].toFixed(2)}`).join(", ")); console.log(JSON.stringify({ w: w.map((v) => +v.toFixed(3)) }));
}
