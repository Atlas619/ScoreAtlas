// diag5.mjs DIR: diag4.mjs without the part that needs the true scores: what is missing, by kind and by time since the restart
import fs from "node:fs"; import path from "node:path";
const [DIR] = process.argv.slice(2);
const tags = fs.readdirSync(DIR).filter((t) => fs.existsSync(`${DIR}/${t}/sf-b.mom`)), SEEDS = ["b", "p", "m"], R = {};
for (const c of ["sf", "tf", "sn", "tn"]) R[c] = tags.flatMap((t) => SEEDS.flatMap((q) => { const f = `${DIR}/${t}/${c}-${q}.mom`; return fs.existsSync(f) ? fs.readFileSync(f, "utf8").trim().split("\n").filter(Boolean).map((x) => ({ ...JSON.parse(x), q })) : []; }));
const kind = (r) => (r.ok ? "right" : r.none ? (r.st === "following" ? "unsure" : "searching") : r.cp ? "a copy" : Math.abs(r.got - r.truth) <= 4 ? "2-4 bars off" : "far off"), age = (r) => (r.since < 2 ? "0-2 s" : r.since < 4 ? "2-4 s" : r.since < 8 ? "4-8 s" : "8 s+");
const T = {}, cols = Object.keys(R); for (const c of cols) { T[c] = {}; for (const r of R[c]) for (const k of r.ok ? ["right"] : ["missing", `missing, ${age(r)}`, kind(r), `${kind(r)}, ${age(r)}`]) T[c][k] = (T[c][k] || 0) + 1; }
console.log(`${tags.length} pieces, points (pooled moments, ${SEEDS.length} seeds)`.padEnd(48), cols.map((c) => ({ sf: "reading", tf: "true", sn: "reading,nf", tn: "true,nf" })[c].padStart(11)).join(""));
for (const k of [...new Set(cols.flatMap((c) => Object.keys(T[c])))].sort()) console.log(k.padEnd(48), cols.map((c) => ((100 * (T[c][k] || 0)) / R[c].length).toFixed(2).padStart(11)).join(""));
console.log("page right".padEnd(48), cols.map((c) => ((100 * R[c].filter((r) => r.pg).length) / R[c].length).toFixed(2).padStart(11)).join("")); console.log("moments".padEnd(48), cols.map((c) => String(R[c].length).padStart(11)).join(""));
// each piece: points missing with the reading and with the true score; and when a wrong stretch of 4 s and more begins (time in the recording), with flips, seed b
for (const t of tags) { const g = (c) => { const r = SEEDS.flatMap((q) => { const f = `${DIR}/${t}/${c}-${q}.mom`; return fs.existsSync(f) ? fs.readFileSync(f, "utf8").trim().split("\n").filter(Boolean).map((x) => JSON.parse(x)) : []; }); return ((100 * r.filter((x) => !x.ok).length) / r.length).toFixed(1); }; console.log(t.padEnd(44), "missing: reading", g("sf"), "true", g("tf"), "| no flips", g("sn"), g("tn")); }
