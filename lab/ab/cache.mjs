// Work that comes out the same every time (a recording's frames, a sheet music's reference), kept on disk between lab runs.
// The key covers the input and the engine files that make it, so an engine change never reads an old answer. LABCACHE=0: off.
import fs from "node:fs"; import path from "node:path"; import v8 from "node:v8"; import { createHash } from "node:crypto";
const DIR = path.join(path.dirname(new URL(import.meta.url).pathname), "cache"), ON = process.env.LABCACHE !== "0";
if (ON) fs.mkdirSync(DIR, { recursive: true });
if (ON) { // over 3 GB: what was not read for longest goes, down to 2 GB
  const l = fs.readdirSync(DIR).map((n) => { const f = path.join(DIR, n), s = fs.statSync(f, { throwIfNoEntry: false }); return { f, z: s?.size || 0, t: Math.max(s?.atimeMs || 0, s?.mtimeMs || 0) }; }).sort((a, b) => a.t - b.t);
  let all = l.reduce((a, x) => a + x.z, 0); if (all > 3e9) for (const x of l) { if (all <= 2e9) break; fs.rmSync(x.f, { force: true }); all -= x.z; }
}
const codes = new Map();
export const code = (eng, names) => { const k = eng + names; if (!codes.has(k)) { const h = createHash("sha1"); for (const n of names) h.update(fs.readFileSync(path.join(eng, n))); codes.set(k, h.digest("hex")); } return codes.get(k); };
export function cached(kind, parts, make, pack = (x) => x, unpack = (x) => x) {
  if (!ON) return make();
  const h = createHash("sha1"); for (const p of parts) h.update(ArrayBuffer.isView(p) ? new Uint8Array(p.buffer, p.byteOffset, p.byteLength) : String(p));
  const f = path.join(DIR, kind + "-" + h.digest("hex"));
  try { return unpack(v8.deserialize(fs.readFileSync(f))); } catch {}
  const r = make(); const tmp = f + "." + process.pid; fs.writeFileSync(tmp, v8.serialize(pack(r))); fs.renameSync(tmp, f); return r;
}
// frames as columns: numbers and flags in Float64Arrays, vectors in one Float32Array; `display` (screen only) is left out
export const packFrames = (F) => { const n = F.length, num = {}, vec = {}, flag = []; for (const [k, v] of Object.entries(F[0] || {})) { if (k === "display") continue; if (ArrayBuffer.isView(v)) { if (!(v instanceof Float32Array)) throw new Error("frame field " + k); const a = new Float32Array(n * v.length); F.forEach((f, i) => a.set(f[k], i * v.length)); vec[k] = [v.length, a]; } else { if (typeof v === "boolean") flag.push(k); else if (typeof v !== "number") throw new Error("frame field " + k); num[k] = Float64Array.from(F, (f) => +f[k]); } } return { n, num, vec, flag }; };
export const unpackFrames = ({ n, num, vec, flag }) => Array.from({ length: n }, (_, i) => { const f = {}; for (const k in num) f[k] = flag.includes(k) ? !!num[k][i] : num[k][i]; for (const k in vec) { const [w, a] = vec[k]; f[k] = a.subarray(i * w, i * w + w); } return f; });
// The engine folder to run: a copy with its hot loops in C (../fast), made again whenever the engine changes; the engine
// itself when those loops were rewritten (then ../fast/fast.c has to be brought up to date first). FASTENG=0: off.
import { execFileSync } from "node:child_process";
export function fastEngine(src) {
  if (process.env.FASTENG === "0") return src;
  const F = path.join(path.dirname(new URL(import.meta.url).pathname), "../fast"), names = fs.readdirSync(src).filter((f) => f.endsWith(".js")).sort();
  const out = path.join(F, "eng-" + code(src, names).slice(0, 12));
  if (fs.existsSync(out)) return out;
  try { const tmp = out + "." + process.pid; execFileSync("node", [path.join(F, "mkfast.mjs"), src, tmp], { stdio: "pipe" }); try { fs.renameSync(tmp, out); } catch { fs.rmSync(tmp, { recursive: true, force: true }); } return out; }
  catch (e) { console.error("fast engine not used: " + String(e.stderr || e).match(/Error: .*/)?.[0]); return src; }
}
