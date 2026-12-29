// What has gone wrong at releases before, checked in a second: files the app needs but doesn't keep offline (the iPad app
// then doesn't start), iPad files or the server's copy left behind, a cache version not raised, versions that disagree, and
// private files on their way into this public repository.   node tests/release-unit.js
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
const root = path.join(path.dirname(new URL(import.meta.url).pathname), ".."), at = (f) => path.join(root, f), read = (f) => fs.readFileSync(at(f), "utf8");
let fails = 0;
const check = (name, bad) => { const list = [].concat(bad || []).filter(Boolean); console.log(`${list.length ? "FAIL" : "ok  "} ${name}${list.length ? ": " + list.slice(0, 8).join(", ") : ""}`); if (list.length) fails++; };
const git = (...a) => { try { return execFileSync("git", a, { cwd: root, stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 28 }); } catch { return null; } };

const filesOf = (sw) => JSON.parse(sw.match(/const FILES = (\[[\s\S]*?\]);/)[1].replace(/,\s*\]/, "]")).filter((f) => f !== "./");
const sw = read("sw.js"), files = filesOf(sw);
check("every file in sw.js's list exists", files.filter((f) => !fs.existsSync(at(f))));

const all = ["index.html", ...files], sums = sw.match(/const SUMS = "([^"]*)"/)[1].split(" ");
check("sw.js knows today's files, or no update would ever arrive (cd native && npm run build)", all.length !== sums.length ? "another number of files" : all.filter((f, i) => createHash("sha256").update(fs.readFileSync(at(f))).digest("hex").slice(0, 10) !== sums[i]));

// everything app.js reaches: imports, workers, audio worklets
const seen = new Set(), todo = ["app.js"];
while (todo.length) {
  const f = todo.pop();
  if (seen.has(f) || !fs.existsSync(at(f))) continue;
  seen.add(f);
  const s = read(f).replace(/^\s*\/\/.*$/gm, "");
  for (const m of s.matchAll(/(?:from\s*|import\s*\(\s*|import\s+|new Worker\(\s*(?:new URL\(\s*)?|addModule\(\s*(?:new URL\(\s*)?)["'](\.{1,2}\/[^"']+\.m?js)["']/g)) todo.push(path.normalize(path.join(path.dirname(f), m[1])));
}
const optional = ["engine/lrefmodel.js"]; // the learned sound's model, only loaded when that sound is switched on
check(`all ${seen.size} files the app loads are kept offline (sw.js)`, [...seen].filter((f) => !files.includes(f) && !optional.includes(f)));

const head = (f) => git("show", `HEAD:${f}`), same = (f) => { const o = head(f); return o && o.equals(fs.readFileSync(at(f))); };
check("sw.js is committed together with the files it describes", files.every(same) !== same("sw.js") ? `commit ${same("sw.js") ? files.filter((f) => !same(f)).join(", ") : "sw.js"} too` : "");
const pub = "native/ios/App/App/public/";
check("the iPad app has today's files (cd native && npm run build)", files.filter((f) => !f.endsWith("sw.js") && fs.existsSync(at(f)) && !(fs.existsSync(at(pub + f)) && fs.readFileSync(at(f)).equals(fs.readFileSync(at(pub + f))))));
check("server/layout.js is the app's layout.js", read("engine/layout.js") === read("server/layout.js") ? "" : "copy engine/layout.js to server/");
check("the website listens with the app's own files", ["listen.js", "engine/features.js", "engine/fft.js", "audio/capture-worklet.js"].filter((f) => read(f) !== read("site/ear/" + f)).map((f) => `copy ${f} to site/ear/`));

const plist = read("native/ios/App/App/Info.plist"), of = (k) => plist.match(new RegExp(`<key>${k}</key>\\s*<string>([^<]*)`))[1];
const about = `version ${of("CFBundleShortVersionString")} (build ${of("CFBundleVersion")})`;
check(`Settings says ${about}, as the iPad app does`, read("index.html").includes(about) ? "" : "index.html #aboutText differs");

const live = git("show", "origin/main:sw.js");
if (live) {
  const cache = (s) => +String(s).match(/page-turner-v(\d+)/)[1], changed = files.filter((f) => { const o = git("show", `origin/main:${f}`); return !o || !o.equals(fs.readFileSync(at(f))); });
  check(`the cache version is raised when the web app changes (${changed.length} files differ from what is live)`, changed.length && cache(sw) <= cache(live) ? `still v${cache(sw)}` : "");
}

const css = read("site/site.css"), oldPages = fs.readdirSync(at("site")).filter((f) => f.endsWith(".html") && (!read(`site/${f}`).includes(css) || /rel="stylesheet"/.test(read(`site/${f}`))));
check("every page of the website carries today's site.css (python3 tools/make_site_pages.py)", oldPages.join(", "));
// (Caddy reads its settings only when it starts: without this, visitors would go on getting them as they were)
const caddy = createHash("sha256").update(read("server/Caddyfile")).digest("hex").slice(0, 10);
check("the server starts Caddy again when its settings change (server/compose.yaml, CADDYFILE)", read("server/compose.yaml").includes(`CADDYFILE: "${caddy}"`) ? "" : `write CADDYFILE: "${caddy}"`);

// recordings and sheet music only where our own samples and test pieces are (and the website's Étude: Edward Neeman for Musopen, public domain; and the sound of its keys, made by tools/site_play/make.sh)
const own = /^(samples|tests\/fixtures|native\/ios\/App\/App\/public\/samples)\//;
const tracked = String(git("ls-files", "--cached", "--others", "--exclude-standard") || "").split("\n");
check("no recordings, sheet music or archives outside our own samples", tracked.filter((f) => /\.(wav|m4a|mp3|flac|aac|caf|pdf|mxl|musicxml|midi?|scoreatlas|tgz|tar|gz|zip|7z)$/i.test(f) && !own.test(f) && !["site/img/etude.m4a", "site/img/keys.mp3"].includes(f) && f !== "mac/ScoreAtlas-Reader.zip"));
// (only code and what a visitor needs: notes, plans and work files are kept elsewhere. Something new that belongs here: add it)
const top = /^(audio|engine|icons|mac|native|samples|server|site|tests|tools|vendor)\/|^docs\/(code|scanner|testing)\.md$|^(README\.md|LICENSE|package\.json|manifest\.webmanifest|\.gitignore|\.gitattributes|\.nojekyll|\.github\/.+)$|^[a-z]+\.(js|html|css)$/;
check("nothing in the repository that doesn't belong here", tracked.filter((f) => f && fs.existsSync(at(f)) && (!top.test(f) || /(^|\/)(\.claude|CLAUDE\.md|notes?\.(md|txt))/i.test(f))));
console.log(fails ? `${fails} FAILED` : "all passed");
process.exitCode = fails ? 1 : 0;
