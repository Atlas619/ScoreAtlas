// The test box on the reading server (server/testbox.mjs): sessions from tester builds behind a password.
//   node tests/testbox-server.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), "testbox-"));
Object.assign(process.env, { PORT: "8793", DATA, WORKERS: "1", TRUST_PROXY: "0", AUDIVERIS: path.join(HERE, "fake-audiveris.sh") });
const { start, CONFIG } = await import("../server/reader.mjs");
const server = await start();
const B = `http://localhost:${CONFIG.port}/v1/test/sessions`;
let fails = 0;
const check = (name, ok, extra = "") => { if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  (" + extra + ")" : ""}`); };
const KEY = "a long test pass phrase";
const call = (url, opts = {}, key = KEY) => fetch(url, { ...opts, headers: { ...(key ? { "X-ScoreAtlas-Test": key } : {}), ...(opts.headers || {}) } });

check("no password: 401", (await call(B, {}, "")).status === 401);
check("a short password: 400", (await call(B, {}, "short")).status === 400);
check("the first password claims the box", (await call(B)).status === 200);
check("only its fingerprint is kept", fs.readFileSync(path.join(DATA, "test", "key"), "utf8").trim().length === 64 && !fs.readFileSync(path.join(DATA, "test", "key"), "utf8").includes("phrase"));
check("the password as Authorization: Bearer works too", (await fetch(B, { headers: { Authorization: `Bearer ${KEY}` } })).status === 200);
check("the password as a bare Authorization header works too", (await fetch(B, { headers: { Authorization: KEY } })).status === 200);
check("a wrong bare Authorization header is refused", (await fetch(B, { headers: { Authorization: "not-the-password-123" } })).status === 403);
check("another password: 403", (await call(B, {}, "someone else's password")).status === 403);

const id = "20261216-abc123";
const a = new Uint8Array(300000).map((_, i) => i & 255), b = new TextEncoder().encode('{"x":1}');
let r = await call(`${B}/${id}/files/sound.wav.001`, { method: "PUT", body: a });
check("upload a file", r.status === 200, `${r.status}`);
await call(`${B}/${id}/files/session.json`, { method: "PUT", body: b });
let list = (await (await call(B)).json()).sessions;
check("not listed before it's finished", list.length === 0);
r = await call(`${B}/${id}/done`, { method: "POST", body: JSON.stringify({ id, seconds: 30, files: [{ name: "session.json", size: b.length }, { name: "sound.wav.001", size: a.length + 1 }] }) });
check("a file that didn't arrive whole: 409", r.status === 409);
r = await call(`${B}/${id}/done`, { method: "POST", body: JSON.stringify({ id, created: "2026-12-16T10:00:00Z", seconds: 30, files: [{ name: "session.json", size: b.length }, { name: "sound.wav.001", size: a.length }] }) });
check("finished", r.status === 200);
list = (await (await call(B)).json()).sessions;
check("listed", list.length === 1 && list[0].id === id && list[0].seconds === 30 && list[0].files.length === 2);
const back = new Uint8Array(await (await call(`${B}/${id}/files/sound.wav.001`)).arrayBuffer());
check("fetched byte for byte", back.length === a.length && back.every((x, i) => x === a[i]));
check("another password can't fetch", (await call(`${B}/${id}/files/sound.wav.001`, {}, "someone else's password")).status === 403);
check("bad names refused", (await call(`${B}/${id}/files/..%2Fkey`, { method: "PUT", body: b })).status === 400 && (await call(`${B}/bad!id/files/x`, { method: "PUT", body: b })).status === 400);
check("a file over 12 MB refused", (await call(`${B}/${id}/files/big.bin`, { method: "PUT", body: new Uint8Array(13 * 1048576) })).status === 413);
const pre = await fetch(`${B}`, { method: "OPTIONS", headers: { Origin: "capacitor://localhost", "Access-Control-Request-Method": "PUT", "Access-Control-Request-Headers": "x-scoreatlas-test" } });
check("the iPad app may send (CORS)", pre.status === 204 && /PUT/.test(pre.headers.get("access-control-allow-methods")) && /X-ScoreAtlas-Test/i.test(pre.headers.get("access-control-allow-headers")));
r = await call(`${B}/${id}`, { method: "DELETE" });
check("deleted", r.status === 204 && (await (await call(B)).json()).sessions.length === 0 && !fs.existsSync(path.join(DATA, "test", "sessions", id)));

// background sending: the manifest may come before the files, which come in any order
const id2 = "20261218-bg0001";
const f1 = new Uint8Array(1000).fill(7), f2 = new Uint8Array(2000).fill(9);
const m2 = { id: id2, created: "2026-12-18T10:00:00Z", seconds: 60, files: [{ name: "session.json", size: f1.length }, { name: "sound.wav.001", size: f2.length }] };
r = await call(`${B}/${id2}/done?wait=1`, { method: "POST", body: JSON.stringify(m2) });
check("a manifest before its files waits (202)", r.status === 202);
check("not listed while files are missing", !(await (await call(B)).json()).sessions.some((s) => s.id === id2));
await call(`${B}/${id2}/files/sound.wav.001`, { method: "PUT", body: f2 });
check("still not listed with one file missing", !(await (await call(B)).json()).sessions.some((s) => s.id === id2));
await call(`${B}/${id2}/files/session.json`, { method: "PUT", body: f1 });
list = (await (await call(B)).json()).sessions;
check("listed once the last file arrives", list.some((s) => s.id === id2 && s.files.length === 2) && !fs.existsSync(path.join(DATA, "test", "sessions", id2, "pending.json")));
r = await call(`${B}/${id2}/files/sound.wav.001`, { method: "PUT", body: f2 });
check("a file sent again replaces itself", r.status === 200);
check("a manifest naming pending.json refused", (await call(`${B}/${id2}/done?wait=1`, { method: "POST", body: JSON.stringify({ files: [{ name: "pending.json", size: 1 }] }) })).status === 400);
await call(`${B}/${id2}`, { method: "DELETE" });

// the box survives a restart (jobs are cleared, the test box isn't)
server.close();
const again = await start();
check("the password still holds after a restart", (await call(B)).status === 200 && (await call(B, {}, "someone else's password")).status === 403);
again.close();
fs.rmSync(DATA, { recursive: true, force: true });
console.log(fails ? `${fails} FAILED` : "all pass");
process.exit(fails ? 1 : 0);
