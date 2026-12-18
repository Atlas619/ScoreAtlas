// The test box: sessions sent by the owner's tester builds of the iPad app (built from Xcode; the App Store app never
// sends any), kept until Claude has fetched them. See docs/superpowers/specs/2026-12-16-tester-sessions-design.md.
//
//   PUT    /v1/test/sessions/:id/files/:name   body: the file (at most 12 MB)
//   POST   /v1/test/sessions/:id/done          body: the manifest (JSON) → the session is listed
//          …/done?wait=1                       files may still be on their way (background sending): the manifest
//                                              waits (202) and the session is listed once the last file arrives
//   GET    /v1/test/sessions                   → { sessions: [{ id, created, seconds, size, files }] }
//   GET    /v1/test/sessions/:id/files/:name   → the file
//   DELETE /v1/test/sessions/:id
//
// Every call needs the test password in the X-ScoreAtlas-Test header (or Authorization: Bearer). The first password the box ever sees (at least 12
// characters) becomes its password; only its SHA-256 is kept (DATA/test/key), so nothing secret is in the repository.
// Sessions are deleted after 14 days; the box holds 2 GB at most. Files stay in DATA/test/ across restarts.

import { createHash, timingSafeEqual } from "node:crypto";
import fs from "node:fs/promises";
import { createReadStream } from "node:fs";
import path from "node:path";

export const TEST_LIMITS = { fileMB: 12, sessionMB: 400, totalMB: 2048, keepDays: 14, minKey: 12 };
const ID = /^[A-Za-z0-9-]{8,64}$/, NAME = /^[A-Za-z0-9._-]{1,80}$/;

let dataDir = "/data";
const box = () => path.join(dataDir, "test");
const sha = (s) => createHash("sha256").update(String(s)).digest();

function send(res, code, obj) {
  // a refused upload is left unread: close the connection so the next request doesn't land in its leftover body
  res.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store", ...(code === 413 || code === 507 ? { Connection: "close" } : {}) });
  res.end(JSON.stringify(obj));
}

// The password: the first one ever sent claims the box
async function allowed(req) {
  const auth = String(req.headers.authorization || "").trim();
  const bearer = auth.match(/^Bearer\s+(.+)$/i);
  // the app sends the header, Claude's tool Authorization: Bearer (a secret saved without "Bearer" arrives bare)
  const key = String(req.headers["x-scoreatlas-test"] || (bearer ? bearer[1] : auth)).trim();
  if (!key) return { code: 401, error: "The test password is missing." };
  if (key.length < TEST_LIMITS.minKey || key.length > 200) return { code: 400, error: `The test password must be ${TEST_LIMITS.minKey} to 200 characters.` };
  const file = path.join(box(), "key");
  let kept = null;
  try { kept = Buffer.from((await fs.readFile(file, "utf8")).trim(), "hex"); } catch { /* not claimed yet */ }
  if (!kept || kept.length !== 32) {
    await fs.mkdir(box(), { recursive: true });
    await fs.writeFile(file, sha(key).toString("hex"), { mode: 0o600 });
    return null;
  }
  return timingSafeEqual(kept, sha(key)) ? null : { code: 403, error: "That isn't the test password." };
}

async function sizeOf(dir) {
  let n = 0;
  for (const f of await fs.readdir(dir).catch(() => [])) n += (await fs.stat(path.join(dir, f)).catch(() => ({ size: 0 }))).size;
  return n;
}

// Every file a manifest names, there and whole
async function complete(dir, m) {
  for (const f of m.files) {
    const st = NAME.test(String(f.name)) ? await fs.stat(path.join(dir, f.name)).catch(() => null) : null;
    if (!st || st.size !== f.size) return f.name;
  }
  return null;
}

async function totalSize() {
  let n = 0;
  for (const id of await fs.readdir(path.join(box(), "sessions")).catch(() => [])) n += await sizeOf(path.join(box(), "sessions", id));
  return n;
}

async function readBody(req, max) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > max) return null;
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}

export async function handleTest(req, res, parts, data) {
  dataDir = data;
  const no = await allowed(req);
  if (no) return send(res, no.code, { error: no.error });
  const sessions = path.join(box(), "sessions");
  await fs.mkdir(sessions, { recursive: true });
  // parts: ["v1", "test", "sessions", id?, "files"|"done"?, name?]
  if (parts[2] !== "sessions") return send(res, 404, { error: "Not found." });
  const id = parts[3];
  if (!id) {
    if (req.method !== "GET") return send(res, 405, { error: "Not allowed." });
    const list = [];
    for (const s of await fs.readdir(sessions).catch(() => [])) {
      const dir = path.join(sessions, s);
      let m = null;
      try { m = JSON.parse(await fs.readFile(path.join(dir, "manifest.json"), "utf8")); } catch { continue; } // not finished
      list.push({ id: s, created: m.created, seconds: m.seconds, size: await sizeOf(dir), files: m.files });
    }
    list.sort((a, b) => String(a.created).localeCompare(String(b.created)));
    return send(res, 200, { sessions: list });
  }
  if (!ID.test(id)) return send(res, 400, { error: "Bad session id." });
  const dir = path.join(sessions, id);
  if (req.method === "DELETE" && parts.length === 4) {
    await fs.rm(dir, { recursive: true, force: true });
    res.writeHead(204);
    return res.end();
  }
  if (parts[4] === "files" && parts[5]) {
    const name = decodeURIComponent(parts[5]);
    if (!NAME.test(name) || name === "manifest.json") return send(res, 400, { error: "Bad file name." });
    const file = path.join(dir, name);
    if (req.method === "GET") {
      const st = await fs.stat(file).catch(() => null);
      if (!st) return send(res, 404, { error: "No such file." });
      res.writeHead(200, { "Content-Type": "application/octet-stream", "Content-Length": st.size, "Cache-Control": "no-store" });
      return createReadStream(file).pipe(res);
    }
    if (req.method === "PUT") {
      const body = await readBody(req, TEST_LIMITS.fileMB * 1048576);
      if (!body) return send(res, 413, { error: `A file may be at most ${TEST_LIMITS.fileMB} MB.` });
      const before = (await fs.stat(file).catch(() => ({ size: 0 }))).size; // a file sent again replaces itself
      if ((await sizeOf(dir)) - before + body.length > TEST_LIMITS.sessionMB * 1048576) return send(res, 413, { error: "This session is too big." });
      if ((await totalSize()) + body.length > TEST_LIMITS.totalMB * 1048576) return send(res, 507, { error: "The test box is full." });
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(file, body);
      // a manifest that came first (background sending) is kept once the session is whole
      let waiting = null;
      try { waiting = JSON.parse(await fs.readFile(path.join(dir, "pending.json"), "utf8")); } catch { /* none */ }
      if (waiting && !(await complete(dir, waiting))) {
        await fs.writeFile(path.join(dir, "manifest.json"), JSON.stringify({ ...waiting, id }));
        await fs.rm(path.join(dir, "pending.json"), { force: true });
      }
      return send(res, 200, { ok: true, size: body.length });
    }
  }
  if (parts[4] === "done" && req.method === "POST") {
    const body = await readBody(req, 1048576);
    let m = null;
    try { m = JSON.parse(String(body)); } catch { /* checked below */ }
    if (!m || !Array.isArray(m.files)) return send(res, 400, { error: "Send the manifest." });
    if (!m.files.every((f) => NAME.test(String(f.name)) && f.name !== "manifest.json" && f.name !== "pending.json")) return send(res, 400, { error: "Bad file name." });
    const missing = await complete(dir, m);
    if (missing) {
      const wait = new URL(req.url || "/", "http://box").searchParams.get("wait") === "1";
      if (!wait) return send(res, 409, { error: `${missing} hasn't arrived whole.` });
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(path.join(dir, "pending.json"), JSON.stringify(m));
      return send(res, 202, { ok: true, waiting: missing });
    }
    await fs.writeFile(path.join(dir, "manifest.json"), JSON.stringify({ ...m, id }));
    await fs.rm(path.join(dir, "pending.json"), { force: true });
    return send(res, 200, { ok: true });
  }
  send(res, 404, { error: "Not found." });
}

// Sessions older than keepDays go (finished or not)
export async function sweepTests(data) {
  const sessions = path.join(data, "test", "sessions");
  const now = Date.now();
  for (const s of await fs.readdir(sessions).catch(() => [])) {
    const st = await fs.stat(path.join(sessions, s)).catch(() => null);
    if (st && now - st.mtimeMs > TEST_LIMITS.keepDays * 86400000) await fs.rm(path.join(sessions, s), { recursive: true, force: true });
  }
}
