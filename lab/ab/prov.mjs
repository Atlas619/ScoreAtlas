// prov.mjs: what a lab run ran with, written into its results, so that two runs are only compared when they differ in what is tested.
// (2026-12-22: the owner was given a comparison with an early learner's replay; the results didn't say what they were made with.)
//   stamp(import.meta.url, inputs): { tool, engine, args, env, inputs } with files and folders as short fingerprints of their contents
//   differ(a, b): [[what, a's, b's], ...]    LOGS: settings that only write logs
import fs from "node:fs"; import path from "node:path"; import { createHash } from "node:crypto"; import { fileURLToPath } from "node:url";
const LOGS = /^(MOMLOG|RAWLOG|MVLOG|FRESHLOG|PARDBG|PGDBG|CPDBG|CAPTURE|LABCACHE|FASTENG)$/;
const short = (x) => createHash("sha1").update(x).digest("hex").slice(0, 10);
export function print(p) { // a file's contents; a folder: its files' names and contents (not deeper; no pictures, sound or logs)
  try {
    const st = fs.statSync(p); if (st.isFile()) return short(fs.readFileSync(p));
    const h = createHash("sha1"); for (const n of fs.readdirSync(p).sort()) { const f = path.join(p, n); if (/\.(mxl|musicxml|json|js|mjs)$/.test(n) && fs.statSync(f).isFile()) h.update(n + "\0").update(fs.readFileSync(f)); } return h.digest("hex").slice(0, 10);
  } catch { return null; }
}
export function stamp(url, { engine, args = [], inputs = {} } = {}) {
  const me = fileURLToPath(url), src = fs.readFileSync(me, "utf8"), env = {};
  for (const [, k] of new Set([...src.matchAll(/process\.env\.([A-Z][A-Z0-9_]*)/g)].map((m) => m[0]).sort()).entries()) { const n = k.slice(12), v = process.env[n]; if (v === undefined || v === "" || LOGS.test(n)) continue;
    const near = /[/.]/.test(v) && !/^[[{]/.test(v) ? [v, path.join(path.dirname(me), v)].find((f) => fs.existsSync(f)) : null; env[n] = near ? `${v} #${print(near)}` : v; }
  return { tool: short(src), engine: engine ? print(engine) : null, args, env, inputs: Object.fromEntries(Object.entries(inputs).map(([k, f]) => [k, `${path.basename(f)} #${print(f)}`])) };
}
export function differ(a, b) {
  const out = [], one = (k, x, y) => { if (JSON.stringify(x ?? null) !== JSON.stringify(y ?? null)) out.push([k, x ?? "-", y ?? "-"]); };
  one("tool", a.tool, b.tool); one("engine", a.engine, b.engine); one("args", a.args.join(" "), b.args.join(" "));
  for (const g of ["env", "inputs"]) for (const k of new Set([...Object.keys(a[g]), ...Object.keys(b[g])])) one(k, a[g][k], b[g][k]);
  return out;
}
// node ab/prov.mjs FILE FILE ...: what the others (replays, onef/r/NAME/S.json) ran with, against the first
if (process.argv[1] === fileURLToPath(import.meta.url)) { const L = process.argv.slice(2).map((f) => [f, JSON.parse(fs.readFileSync(f, "utf8")).run]);
  for (const [f, r] of L) if (!r) console.log(`${f}: made before 2026-12-22, doesn't say what it ran with`); const [f0, r0] = L[0];
  if (r0) for (const [f, r] of L.slice(1)) if (r) { const d = differ(r0, r); console.log(`${f} against ${f0}: ${d.length ? d.map((x) => `${x[0]} ${x[1]} -> ${x[2]}`).join("; ") : "the same run"}`); } }
