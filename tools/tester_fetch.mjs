// Claude's side of test sessions (see docs/superpowers/specs/2026-12-16-tester-sessions-design.md): list the sessions
// waiting in the test box, fetch one (files checked against its manifest, the sound joined into sound.wav, a short
// summary written), make the copy for Google Drive (the sound as FLAC in parts under 7.3 MB, everything else as it
// is), and delete it from the server once it's kept.
//   node tools/tester_fetch.mjs list
//   node tools/tester_fetch.mjs get ID [OUT]        → OUT/ID/ (default OUT: ./tester-sessions; keep it out of the repo)
//   node tools/tester_fetch.mjs drive ID [OUT]      → OUT/ID/drive/ (needs ffmpeg)
//   node tools/tester_fetch.mjs delete ID
// The password: SCOREATLAS_TEST_KEY, or (in a cloud session) the network secret for the server's host, which the
// proxy puts in the Authorization header (Bearer) in place of the stand-in sent here. SCOREATLAS_TEST_URL picks the server.
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";

// Node's fetch ignores HTTPS_PROXY unless NODE_USE_ENV_PROXY is set; without the cloud session's proxy the network
// secret is never put in, and the box only sees the stand-in. So run again through the proxy when there is one.
if ((process.env.HTTPS_PROXY || process.env.https_proxy) && !process.env.NODE_USE_ENV_PROXY) {
  const r = spawnSync(process.execPath, ["--no-warnings", ...process.argv.slice(1)], { stdio: "inherit", env: { ...process.env, NODE_USE_ENV_PROXY: "1" } });
  process.exit(r.status ?? 1);
}

const URL = process.env.SCOREATLAS_TEST_URL || "https://api.atlas619.com";
// Shorter than the box's 12-character minimum on purpose: if the proxy has no password to put in its place (a session
// started before the secret was saved), the box answers 400 and is never claimed by the stand-in.
const KEY = process.env.SCOREATLAS_TEST_KEY || "stand-in";
const DRIVE_PART = 7.3e6;

const call = async (p, opts = {}) => {
  const r = await fetch(`${URL}/v1/test/sessions${p}`, { ...opts, headers: { Authorization: `Bearer ${KEY}` } });
  if (r.status === 400 && KEY === "stand-in") throw new Error(`the test box refused the password: ${(await r.text().catch(() => "")).slice(0, 200)} (either none is saved as this environment's network secret for the server's host, or the one saved is under 12 characters; fix it there and in the app's Settings → Testing, then start a new session)`);
  if (!r.ok && r.status !== 204) throw new Error(`${p || "list"}: the test box said ${r.status} ${await r.text().catch(() => "")}`);
  return r;
};
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

async function list() {
  const { sessions } = await (await call("")).json();
  if (!sessions.length) return console.log("no sessions waiting");
  for (const s of sessions) console.log(`${s.id}  ${s.created || ""}  ${fmt(s.seconds || 0)}  ${s.files.length} files, ${(s.files.reduce((a, f) => a + f.size, 0) / 1e6).toFixed(1)} MB`);
}

async function get(id, out) {
  const { sessions } = await (await call("")).json();
  const s = sessions.find((x) => x.id === id);
  if (!s) throw new Error(`no finished session ${id}`);
  const dir = path.join(out, id);
  fs.mkdirSync(dir, { recursive: true });
  for (const f of s.files) {
    const bytes = Buffer.from(await (await call(`/${id}/files/${encodeURIComponent(f.name)}`)).arrayBuffer());
    if (bytes.length !== f.size) throw new Error(`${f.name}: ${bytes.length} bytes, the manifest says ${f.size}`);
    fs.writeFileSync(path.join(dir, f.name), bytes);
  }
  fs.writeFileSync(path.join(dir, "manifest.json"), JSON.stringify(s, null, 1));
  // pieces split for sending joined again (sound.wav.001…, and a big sheet music file)
  const split = {};
  for (const f of s.files) { const m = f.name.match(/^(.+)\.(\d{3})$/); if (m) (split[m[1]] ||= []).push(f.name); }
  for (const [name, parts] of Object.entries(split)) {
    const joined = Buffer.concat(parts.sort().map((p) => fs.readFileSync(path.join(dir, p))));
    // sessions saved as they're played (2026-12-18) leave the WAV header's sizes open: filled in here
    if (name === "sound.wav" && joined.length >= 44 && joined.toString("latin1", 0, 4) === "RIFF") { joined.writeUInt32LE(joined.length - 8, 4); joined.writeUInt32LE(joined.length - 44, 40); }
    fs.writeFileSync(path.join(dir, name), joined);
    for (const p of parts) fs.unlinkSync(path.join(dir, p));
  }
  const session = JSON.parse(fs.readFileSync(path.join(dir, "session.json"), "utf8"));
  fs.writeFileSync(path.join(dir, "summary.txt"), summary(session));
  console.log(`${dir}\n${summary(session)}`);
  return dir;
}

// What happened, in a few lines: the piece, how long, the pages shown over time, turns and why, unsure stretches
function summary(s) {
  const c = s.context || {}, tl = s.timeline, names = s.statusNames || ["waiting", "searching", "following", "finished"];
  const lines = [`${c.piece || "?"} · ${c.pages || "?"} pages · app ${c.version || "?"} · ${fmt(s.sound.seconds)} of sound · ${tl.t.length} moments · ${s.pictures.length} pictures`];
  if (s.finished === false) lines.push("not finished: the app closed or stopped while following; saved up to its last minute");
  if (c.sheetMusic) lines.push(`sheet music: ${c.sheetMusic.measures} bars${c.sheetMusic.readByApp ? ", read by the app" : ""}${c.sheetMusic.tempoScale !== 1 ? `, at ${c.sheetMusic.tempoScale}x its tempo` : ""}`);
  if (c.notes) lines.push(`listening for notes: ${c.notes.recognizer || "?"}${c.notes.listening === false ? " (not listening)" : ""}`);
  const share = {};
  tl.status.forEach((x) => { share[names[x]] = (share[names[x]] || 0) + 1; });
  const unsure = tl.unsure.filter(Boolean).length;
  lines.push(`status: ${Object.entries(share).map(([k, v]) => `${k} ${Math.round((100 * v) / tl.t.length)}%`).join(", ")}; unsure ${Math.round((100 * unsure) / Math.max(1, tl.t.length))}%`);
  for (const e of s.events) lines.push(`  ${fmt(e.t - s.sound.startTime)}  ${e.kind}${e.page ? ` → page ${e.page}` : ""}${e.how ? ` (${e.how})` : ""}${e.bar != null ? ` bar ${e.bar}` : ""}${e.why ? ` ${e.why}: bar ${e.fromBar} p${e.fromPage} → bar ${e.toBar} p${e.toPage}` : ""}`);
  return lines.join("\n") + "\n";
}

// The copy kept in Drive: the sound as FLAC (lossless, about half the size), cut into parts the Drive connector takes
function drive(dir) {
  const d = path.join(dir, "drive");
  fs.mkdirSync(d, { recursive: true });
  const flac = path.join(d, "sound.flac");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", path.join(dir, "sound.wav"), "-compression_level", "8", flac]);
  const bytes = fs.readFileSync(flac);
  if (bytes.length > DRIVE_PART) {
    for (let i = 0, n = 1; i < bytes.length; i += DRIVE_PART, n++) fs.writeFileSync(`${flac}.${String(n).padStart(3, "0")}`, bytes.subarray(i, i + DRIVE_PART));
    fs.unlinkSync(flac);
  }
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (f === "sound.wav" || f === "drive" || !fs.statSync(p).isFile()) continue;
    if (fs.statSync(p).size > DRIVE_PART) throw new Error(`${f} is too big for one Drive file`);
    fs.copyFileSync(p, path.join(d, f));
  }
  const files = fs.readdirSync(d);
  console.log(`${d}: ${files.length} files, ${(files.reduce((a, f) => a + fs.statSync(path.join(d, f)).size, 0) / 1e6).toFixed(1)} MB`);
  return d;
}

const [cmd, id, out = "tester-sessions"] = process.argv.slice(2);
try {
  if (cmd === "list") await list();
  else if (cmd === "get" && id) await get(id, out);
  else if (cmd === "drive" && id) drive(fs.existsSync(path.join(out, id)) ? path.join(out, id) : await get(id, out));
  else if (cmd === "delete" && id) { await call(`/${id}`, { method: "DELETE" }); console.log(`deleted ${id} from the test box`); }
  else { console.log("usage: node tools/tester_fetch.mjs list | get ID [OUT] | drive ID [OUT] | delete ID"); process.exit(2); }
} catch (e) { console.error(e.message); process.exit(1); }
