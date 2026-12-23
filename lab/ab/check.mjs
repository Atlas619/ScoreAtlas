// check.mjs: is the material of a big test right? Runs before the test starts; anything wrong: says what, and the test doesn't start (exit 1).
//   node ab/check.mjs [--pages mu6] [--readings mu6r13,mu6r14] [--before SET] [--logs nadd2/pubown5] [--keys DIR]      (the first 36 pieces of mu-order.txt)
// pages: pagecheck.py (all notes printed, nothing over them, the right size). readings: made from these pages, in one piece, complete, all by the same reader with the
// live server's settings. logs: the learning recordings' logs are all there and come from the first reading. keys: never hop to the same place of a twin passage in the middle of playing.
// --before SET: a reading whose faults (bars and pages lost) are what the test measures: shown, no reason to stop. known-gaps.json: pieces of the real editions whose missing bars were looked at.
import fs from "node:fs"; import path from "node:path"; import { createHash } from "node:crypto"; import { execFileSync } from "node:child_process"; import { compare } from "./omrcmp.mjs";
const S = "/tmp/claude-0/s/336006528899/scratchpad", { readScore, keepParts, suggestParts, fitMeters } = await import("/home/user/scoreatlas/engine/score.js");
const omr = process.env.OMR || `${S}/ab/omr`, arg = (k) => { const i = process.argv.indexOf("--" + k); return i < 0 ? null : process.argv[i + 1]; }, bad = [], say = (m) => bad.push(m), sha = (f) => createHash("sha1").update(fs.readFileSync(f)).digest("hex").slice(0, 10);
const P = JSON.parse(fs.readFileSync(`${S}/ab/perfs.json`)), T = (process.env.TAGS || fs.readFileSync(`${S}/ab/mu-order.txt`, "utf8").trim().split("\n").slice(0, 36).join(" ")).split(/\s+/), pages = arg("pages") || "mu6", SC = JSON.parse(fs.readFileSync(`${S}/ab/scans.json`)), R = (arg("readings") || "").split(",").filter(Boolean);
if (!arg("keys") || R.length) try { execFileSync("python3", pages === "scans" ? [`${S}/ab/scancut-check.py`, ...T] : [`${S}/ab/pagecheck.py`, pages, ...T], { encoding: "utf8" }); } catch (e) { e.stdout.trim().split("\n").filter((l) => !l.includes(" pages ")).forEach((l) => say(`page ${l}`)); }

const src = fs.readFileSync("/home/user/scoreatlas/server/reader.mjs", "utf8"), [VER, PAT] = [/const VERSION = "(\d+)"/, /const PATCHES = (\d+)/].map((r) => src.match(r)[1]);
const live = [...src.matchAll(/"-constant", "([^"]+)"/g)].map((m) => `-constant ${m[1]}`).join(" ");
const gaps = pages === "scans" ? JSON.parse(fs.readFileSync(`${S}/ab/known-gaps.json`)) : {}, gap = (v, t, m) => v === arg("before") || gaps[t] ? console.log(`(known) ${v} ${t}: ${m}`) : say(`${v} ${t}: ${m}`);
for (const v of R) { const how = {}, d = `${omr}/${v}`;
  for (const t of T) { const f = `${d}/${t}.mxl`, mv = fs.existsSync(d) ? fs.readdirSync(d).filter((n) => n.startsWith(t + ".mvt")) : [];
    if (mv.length) say(`${v} ${t}: read as ${mv.length + fs.existsSync(f)} separate pieces (${mv.join(", ")})`);
    if (!fs.existsSync(f)) { say(`${v} ${t}: no reading`); continue; }
    const mf = `${d}/${t}.made.json`; if (!fs.existsSync(mf)) say(`${v} ${t}: doesn't say how it was read`); else { const m = JSON.parse(fs.readFileSync(mf)); (how[`${m.reader} ${m.jar}, cleaning ${m.clean}`] ??= []).push(t);
      if (v.endsWith("r" + VER) && !String(m.what).startsWith(`${VER}/${PAT}`)) say(`${v} ${t}: read by ${m.reader} (${m.what || "?"}), not by the live reader (${VER}, patches ${PAT})`);
      if (m.args !== live) say(`${v} ${t}: read with other settings than the live reader (${m.args || "none"})`); if (m.page !== (pages === "scans" ? createHash("sha1").update(JSON.stringify(SC[t]) + "\n").digest("hex").slice(0, 10) : sha(`${S}/ab/${pages}/${t}.pdf`))) say(`${v} ${t}: read from another print of the page`); if (m.look !== sha(`${S}/ab/${pages === "scans" ? "scanjp2.py" : "degrade2.py"}`)) say(`${v} ${t}: read from another scan look (degrade2.py has changed since)`); if (m.tries > 1) say(`${v} ${t}: the reader crashed ${m.tries - 1} time(s) on it`); }
    const full = readScore(fs.readFileSync(f)), s = fitMeters(keepParts(full, suggestParts(full.parts).mine)).score, truth = readScore(fs.readFileSync(`${S}/asap/${P.find((p) => p.folder.replace(/\//g, "_") === t).xml_score}`)), { r2t } = compare(truth, s);
    const got = new Set([...r2t.values()]), all = truth.measures.map((m, i) => m.notes.length ? i : -1).filter((i) => i >= 0), have = all.filter((i) => got.has(i)).length, miss = all.filter((i, k) => all.slice(Math.max(0, k - 19), k + 1).filter((j) => !got.has(j)).length >= 8); // (a lost page comes out as every other bar missing, not as a gap)
    const lost = fs.existsSync(`${d}/${t}.log`) && fs.readFileSync(`${d}/${t}.log`, "utf8").match(/exporting the (\d+) sheets? done/); if (lost) v === arg("before") ? gap(v, t, `the reader lost a page (${lost[1]} read)`) : say(`${v} ${t}: the reader lost a page (${lost[1]} read)`);
    if (have < .85 * all.length) gap(v, t, `only ${have} of ${all.length} bars found in the reading`); else if (miss.length) gap(v, t, `8 or more of 20 bars are missing, between bars ${Math.max(1, miss[0] - 18)} and ${miss.at(-1) + 1} of ${truth.measures.length}`); }
  if (Object.keys(how).length > 1) say(`${v}: not all pieces read alike: ${Object.entries(how).map(([k, l]) => `${l.length} by ${k}`).join("; ")}`); }

if (arg("logs")) for (const t of T) { const own = `${S}/nadd2/pub/${t}.json`; if (!fs.existsSync(own)) continue; const d = path.resolve(S, arg("logs")), j = JSON.parse(fs.readFileSync(own)), n = (Array.isArray(j) ? j : j.recs || j.takes || Object.values(j)).length, have = fs.readdirSync(d).filter((f) => f.startsWith(t + ".") && /\.\d\.json$/.test(f)).length;
  if (have < Math.min(n, 5)) say(`${t}: ${have} of ${Math.min(n, 5)} logs of the learning recordings`); const from = `${d}/${t}.from`, f = `${omr}/${R[0]}/${t}.mxl`; if (!fs.existsSync(from) || !fs.existsSync(f) || fs.readFileSync(from, "utf8").trim() !== sha(f)) say(`${t}: the learning logs come from another reading`); }

const SES = arg("keys") ? JSON.parse(fs.readFileSync(`${S}/nadd2/sessions.json`)) : {};
export function twins(score) { // passages of 12 bars or more printed alike (4 of 5 notes) twice: [first bar, last bar, distance]
  const B = score.measures.map((m) => new Set(m.notes.map((n) => n.midi))), n = B.length, out = [], like = (a, b) => { if (!a.size || !b.size) return a.size === b.size; let k = 0; for (const x of a) if (b.has(x)) k++; return 2 * k >= .8 * (a.size + b.size); };
  for (let d = 12; d < n; d++) { let s = -1, off = 0, last = -1; for (let i = 0; i + d <= n; i++) { const ok = i + d < n && like(B[i], B[i + d]); if (ok) { if (s < 0) { s = i; off = 0; } last = i; } else if (s >= 0 && (++off > .25 * (i - s + 1) || i + d === n)) { if (last - s >= 11 && new Set(score.measures.slice(s, last + 1).flatMap((m) => m.notes.map((x) => x.midi))).size > 12) out.push([s + 1, last + 1, d]); s = -1; } } }
  return out;
}
if (arg("keys")) for (const f of fs.readdirSync(path.resolve(S, arg("keys"))).filter((n) => /^\w+\.json$/.test(n))) { const s = f.slice(0, -5); if (!SES[s]) { say(`key ${s}: its session is not known to this check`); continue; }
  const tw = twins(readScore(fs.readFileSync(`${S}/${SES[s]}/sheet-music.mxl`))), K = JSON.parse(fs.readFileSync(path.resolve(S, arg("keys"), f))).key.filter((m) => m.ok.length && Math.max(...m.ok) - Math.min(...m.ok) <= 4), at = (m) => m.ok.reduce((a, b) => a + b) / m.ok.length, hops = [];
  for (let i = 0; i < K.length; i++) for (let j = i + 1; j < K.length && K[j].t - K[i].t <= 6; j++) { const x = at(K[i]), y = at(K[j]), near = (a, b) => Math.abs(a - b) <= 4; if (tw.some(([a, b, d]) => d > 20 && ((x >= a - 2 && x <= b + 2 && near(y, x + d)) || (x >= a + d - 2 && x <= b + d + 2 && near(y, x - d))))) { if (!hops.length || K[j].t - hops.at(-1)[0] > 8) hops.push([K[j].t, Math.round(x), Math.round(y)]); break; } }
  if (process.env.V) console.log(s, "twins", JSON.stringify(tw.filter((x) => x[2] > 20).slice(0, 12)), "hops", JSON.stringify(hops)); for (const [t, x, y] of hops) say(`key ${s}: at ${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, "0")} it hops from bar ${x} to its twin, bar ${y}, in the middle of playing`); }

console.log(bad.length ? `STOPPED, ${bad.length} things are wrong with the test material:\n` + bad.join("\n") : "test material right"); process.exitCode = bad.length ? 1 : 0;
