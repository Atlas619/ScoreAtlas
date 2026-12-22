// dev_release.mjs "what changed" ["what else"]: puts this checkout's web app on the repository's dev-build branch, where ScoreAtlasDev (the
// owner's test app, native/ios/App/App/SceneDelegate.swift) finds it and brings itself up to date. The App Store app, the web app and the
// website don't look there. The notes are what the owner reads in Settings → Testing: plain words, the most important first. Needs a clean
// checkout with `cd native && npm run build` done. --dry says what would go out.   node tools/dev_release.mjs "Badly read bars …"
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
const root = path.join(path.dirname(new URL(import.meta.url).pathname), ".."), pub = path.join(root, "native/ios/App/App/public");
const dry = process.argv.includes("--dry"), notes = process.argv.slice(2).filter((a) => a !== "--dry");
const git = (args, opts = {}) => String(execFileSync("git", args, { cwd: root, maxBuffer: 1 << 28, ...opts })).trim();
const no = (why) => { console.error(why); process.exit(1); };
if (!notes.length) no("Say what changed: the owner reads it in the app.");
if (git(["status", "--porcelain"])) no("Commit first: what goes out has to be in git.");
execFileSync("node", ["tests/release-unit.js"], { cwd: root, stdio: ["ignore", "ignore", "inherit"] });

let last = null, parent = null;
try { git(["fetch", "-q", "origin", "dev-build"], { stdio: ["ignore", "pipe", "ignore"] }); parent = git(["rev-parse", "FETCH_HEAD"]); last = JSON.parse(git(["show", "FETCH_HEAD:dev.json"])); } catch { /* the first one */ }
const { cache } = JSON.parse(fs.readFileSync(path.join(pub, "build.json")));
if (last && cache < last.cache) no(`This web app (cache ${cache}) is older than the last build's (${last.cache}).`);
const files = {}, blobs = {};
for (const f of fs.readdirSync(pub, { recursive: true }).map(String).sort()) {
  if (!fs.statSync(path.join(pub, f)).isFile()) continue;
  const sum = crypto.createHash("sha256").update(fs.readFileSync(path.join(pub, f))).digest("hex");
  files[f] = sum; blobs[sum] = path.join(pub, f);
}
const changed = Object.keys(files).filter((f) => !last || last.files[f] !== files[f]);
if (last && !changed.length && Object.keys(files).length === Object.keys(last.files).length) no("Nothing differs from the last build.");
const build = { number: (last ? last.number : 0) + 1, cache, date: new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "America/Los_Angeles" }), notes, from: git(["rev-parse", "HEAD"]), files };
console.log(`update ${build.number} (web app ${cache}): ${changed.length} files differ, ${(changed.reduce((n, f) => n + fs.statSync(path.join(pub, f)).size, 0) / 1e6).toFixed(1)} MB`);
if (dry) process.exit();

// the branch holds only this build: dev.json and f/<sha256>; made without touching the checkout
const env = { ...process.env, GIT_INDEX_FILE: path.join(git(["rev-parse", "--absolute-git-dir"]), "dev-build-index") };
fs.rmSync(env.GIT_INDEX_FILE, { force: true });
const add = (name, blob) => git(["update-index", "--add", "--cacheinfo", `100644,${blob},${name}`], { env });
for (const [sum, file] of Object.entries(blobs)) add(`f/${sum}`, git(["hash-object", "-w", file]));
add("dev.json", git(["hash-object", "-w", "--stdin"], { input: JSON.stringify(build, null, 1) }));
const tree = git(["write-tree"], { env });
fs.rmSync(env.GIT_INDEX_FILE, { force: true });
const commit = git(["commit-tree", tree, ...(parent ? ["-p", parent] : []), "-m", `ScoreAtlasDev update ${build.number}\n\n${notes.join("\n")}\n\n${process.env.TRAILERS || ""}`.trim()]);
git(["push", "origin", `${commit}:refs/heads/dev-build`], { stdio: ["ignore", "pipe", "pipe"] });
console.log("on dev-build:", commit.slice(0, 7));
