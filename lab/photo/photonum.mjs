// photonum.mjs FILE.pdf [ENGINE]: the photo check's numbers (engine/photocheck.js) for every page, one JSON line
import { execFileSync } from "node:child_process"; import fs from "node:fs"; import path from "node:path";
const { photoNumbers } = await import(path.resolve(process.argv[3] || new URL("./photocheck.js", import.meta.url).pathname)), d = fs.mkdtempSync("/tmp/pn-"), out = []; execFileSync("pdftoppm", ["-r", "300", "-gray", process.argv[2], d + "/p"]);
for (const f of fs.readdirSync(d).sort()) { const b = fs.readFileSync(d + "/" + f); const m = /^P5\s+(\d+)\s+(\d+)\s+255\s/.exec(b.subarray(0, 40).toString("latin1")), t = Date.now(), r = photoNumbers(b.subarray(m[0].length), +m[1], +m[2]); out.push(JSON.parse(JSON.stringify(r, (k, v) => (typeof v === "number" ? +v.toFixed(3) : v)))); out.at(-1).ms = Date.now() - t; }
fs.rmSync(d, { recursive: true }); console.log(JSON.stringify(out));
