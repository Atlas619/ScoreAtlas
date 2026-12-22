// node mkfast.mjs ENGINE OUT: a copy of an engine folder whose three hot loops run in C (fast.node), for lab runs. Same
// results bit for bit. Stops if a loop's text changed (then the C has to be checked against it again).
import fs from "node:fs"; import path from "node:path"; import { createHash } from "node:crypto";
const [src, out] = process.argv.slice(2).map((p) => path.resolve(p)), lib = path.join(path.dirname(new URL(import.meta.url).pathname), "fast.node");
fs.rmSync(out, { recursive: true, force: true }); fs.cpSync(src, out, { recursive: true, dereference: true });
const head = `import { createRequire as __cr } from "node:module"; const FASTC = __cr(import.meta.url)(${JSON.stringify(lib)});\n`;
const sub = (s, from, to, name) => { if (s.split(from).length !== 2) throw new Error("not found once: " + name); return s.replace(from, () => to); };
const cut = (s, a, b, name) => { const i = s.indexOf(a), j = s.indexOf(b, i); if (i < 0 || j < 0 || s.indexOf(a, i + 1) >= 0) throw new Error("not found once: " + name); return [i, j + b.length]; };
const known = { pair: "1a45a75cf92e", dtw: "e1e731bba364", track: "ca96dc6b70d1", cost: "63b9f5b74150" }, sums = {};
const sum = (k, t) => (sums[k] = createHash("sha1").update(t).digest("hex").slice(0, 12));
let f = path.join(out, "search.js"), s = fs.readFileSync(f, "utf8");
{ const [i, j] = cut(s, "  pairRow(Q) {", "\n  }\n", "pairRow"); sum("pair", s.slice(i, j));
  s = sub(s, "  pairRow(Q) {\n", "  pairRow(Q) {\n    if (!this.trust) { const C = this.coarse, M = C.length; this.fastT ||= FASTC.table(C.chroma, C.onset, C.sound, Float64Array.from({ length: M }, (_, j) => this.onsetWeight[j]), M); if (!this.pcOut || this.pcOut.length !== M) this.pcOut = new Float64Array(M); const T = this.fastT, o = this.pcOut, sil = this.cfg.silenceCost; return (i) => { FASTC.row(T, Q.chroma, Q.onset, i * 12, Q.sound[i] === 1 ? 1 : 0, sil, o); return o; }; }\n", "pairRow start"); }
{ const a = "      for (let j = 0; j < M; j++) {\n        // a match may not run from one taught section into another", [i, j] = cut(s, a, "cur[j] = b + pr[j];\n      }\n", "dtw loop"); sum("dtw", s.slice(i, j));
  s = s.slice(0, i) + "      if (!(pr instanceof Float64Array)) throw new Error('fast: costs are not doubles');\n      FASTC.dtw(prev, cur, pr, first, cfg.stayCost, cfg.skip2Cost, cfg.skip3Cost, M);\n" + s.slice(j); }
fs.writeFileSync(f, head + s);
f = path.join(out, "follower.js"); s = fs.readFileSync(f, "utf8");
{ const [i, j] = cut(s, "  cost(f, j) {", "\n  }\n", "cost"); sum("cost", s.slice(i, j)); }
{ const [i, j] = cut(s, "    for (let j = lo; j <= hi; j++) {\n      // the path may not cross", "if (v < best) { best = v; bestJ = j; }\n    }\n", "track loop"); sum("track", s.slice(i, j));
  s = s.slice(0, i) + "    const LF = this.lesson; if (this.fastL !== LF) { this.fastL = LF; this.fastT = LF.trust ? null : FASTC.table(LF.chroma, LF.onset, LF.sound, Float64Array.from({ length: M }, (_, j) => (LF.fromScore && LF.fromScore[j] ? cfg.scoreOnsetWeight : cfg.onsetWeight)), M); this.fastS = Int32Array.from({ length: M }, (_, j) => startOf[j]); this.fastC = new Float64Array(M); }\n    if (this.fastT) bestJ = FASTC.track(this.fastT, D, next, this.fastS, frame.chroma, frame.onset, frame.sounding ? 1 : 0, cfg.silenceCost, cfg.stayCost, cfg.skip2Cost, cfg.skip3Cost, lo, hi, this.fastC, this.position);\n    else " + s.slice(i + 4); }
fs.writeFileSync(f, head + s);
for (const k in sums) if (known[k] !== sums[k]) { if (process.env.ACCEPT) console.log(k, sums[k]); else { fs.rmSync(out, { recursive: true }); throw new Error(`${k} changed (${sums[k]}): check fast.c against it`); } }
