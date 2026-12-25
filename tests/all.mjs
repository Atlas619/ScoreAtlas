// Every test in one go, before anything goes live: node tests/all.mjs [name ...] [--units] [--jobs 3]
// Units first, then the browser tests side by side (each on its own port). What fails is run once more alone: a fake
// microphone on a busy computer can miss, so "passed alone" is reported apart. Synthetic suites: see docs/testing.md.
import { spawn } from "node:child_process";
import { execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const dir = path.dirname(new URL(import.meta.url).pathname), args = process.argv.slice(2);
const jobs = args.includes("--jobs") ? +args[args.indexOf("--jobs") + 1] : 3;
const wanted = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--jobs");
const pick = (f) => !wanted.length || wanted.some((w) => f.startsWith(w));
const files = fs.readdirSync(dir).filter(pick);
const units = files.filter((f) => /-unit\.js$|^(reader|testbox)-server\.mjs$/.test(f));
const browser = args.includes("--units") ? [] : files.filter((f) => f.endsWith(".cjs") && !["serve.cjs", "speed.cjs"].includes(f));
const NODE_PATH = execSync("npm root -g").toString().trim();
const run = (f, port) => new Promise((done) => {
  const t = Date.now(), tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pt-test-")); let out = ""; // (its own temp folder, gone afterwards: 14 GB of browser profiles had piled up)
  const p = spawn("node", [path.join(dir, f)], { env: { ...process.env, TMPDIR: tmp, NODE_PATH, PORT: String(port), ...(f.endsWith(".cjs") && { ORIGINS: `http://localhost:${port},capacitor://localhost` }) }, cwd: path.join(dir, "..") });
  const kill = setTimeout(() => p.kill("SIGKILL"), 15 * 60e3);
  p.stdout.on("data", (d) => (out += d)); p.stderr.on("data", (d) => (out += d));
  p.on("close", (code) => { clearTimeout(kill); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }); } catch {} done({ f, ok: code === 0, stopped: code === null, s: Math.round((Date.now() - t) / 1000), out }); });
});
async function pool(list, n, port) {
  const left = [...list], res = [];
  await Promise.all(Array.from({ length: n }, async (_, k) => { while (left.length) { const r = await run(left.shift(), port + k); res.push(r); console.log(`${r.ok ? "ok  " : "FAIL"} ${r.f} ${r.s} s`); } }));
  return res;
}
const t0 = Date.now(), res = [...await pool(units, 4, 8700), ...await pool(browser, jobs, 8765)];
const bad = [];
for (const r of res.filter((r) => !r.ok)) {
  const again = await run(r.f, 8765), wrong = (out) => out.split("\n").filter((l) => !/^\s*(ok|✓|PASS)\b/i.test(l)).slice(-25).join("\n");
  if (again.ok) { console.log(`\n${r.f}: failed beside others, passed alone\n${r.stopped ? `stood still after:\n${r.out.trimEnd().split("\n").slice(-8).join("\n")}` : wrong(r.out)}`); continue; }
  bad.push(r.f); console.log(`\n=== ${r.f} FAILED twice\n${wrong(again.out)}`);
}
console.log(`\n${res.length - bad.length} of ${res.length} passed in ${Math.round((Date.now() - t0) / 1000)} s${bad.length ? `. NOT ALL PASSED: ${bad.join(", ")}` : ", all of them"}`); // (the last line says it all: a failure was once reported as a pass)
process.exitCode = bad.length ? 1 : 0;
