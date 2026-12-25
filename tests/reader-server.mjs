// The reading service (server/reader.mjs) with a stand-in Audiveris (or the real one: AUDIVERIS=path and REAL=1).
//   node tests/reader-server.mjs
//   REAL=1 AUDIVERIS=/opt/omr/audiveris/app/build/install/app/bin/Audiveris TESSDATA_PREFIX=... node tests/reader-server.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REAL = process.env.REAL === "1";
Object.assign(process.env, {
  PORT: "8791", DATA: fs.mkdtempSync(path.join(os.tmpdir(), "reader-")), WORKERS: "1", DAILY_JOBS: "4", IP_FACTOR: "3", MAX_PAGES: "10", KEEP_MIN: "60", TRUST_PROXY: "0",
});
if (!REAL) process.env.AUDIVERIS = path.join(HERE, "fake-audiveris.sh");
const { start, CONFIG } = await import("../server/reader.mjs");
const server = await start();
const B = `http://localhost:${CONFIG.port}`;
const results = [];
const check = (name, ok, extra = "") => results.push(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  (" + extra + ")" : ""}`);
const pdf = fs.readFileSync(path.join(HERE, REAL ? "../samples/warm-ups.pdf" : "fixtures/aba_dc.pdf"));
const send = (body, name = "Song.pdf", headers = {}) => fetch(`${B}/v1/read?name=${encodeURIComponent(name)}`, { method: "POST", body, headers: { "Content-Type": "application/pdf", "X-ScoreAtlas-Device": "dev-1", Origin: "capacitor://localhost", ...headers } });
const until = async (id, ms) => {
  const t = Date.now(), seen = new Set();
  for (;;) {
    const j = await (await fetch(`${B}/v1/jobs/${id}`)).json();
    seen.add(`${j.state}:${j.page}`);
    if (j.state === "done" || j.state === "failed" || Date.now() - t > ms) return { ...j, seen: [...seen] };
    await new Promise((r) => setTimeout(r, 200));
  }
};

const h = await (await fetch(`${B}/v1/health`)).json();
check("health", h.ok === true);
{ // an address that isn't one ended the server, and with it every reading under way (2026-12-24)
  const net = await import("node:net"), first = (text) => new Promise((done) => { const c = net.connect(new URL(B).port, "localhost", () => c.write(text)); let o = ""; c.on("data", (d) => { o += d; c.end(); }); c.on("error", () => {}); c.on("close", () => done(o.split("\r\n")[0])); });
  const said = await first("GET // HTTP/1.1\r\nHost: x\r\n\r\n");
  check("an address that isn't one is refused, the server goes on", / 400 /.test(said) && (await (await fetch(`${B}/v1/health`)).json()).ok === true, said);
}
{ const fs = await import("node:fs"); check("health says how many Audiveris patches it was built with", h.patches === fs.readdirSync(new URL("../server/audiveris-patches/", import.meta.url)).filter((f) => f.endsWith(".patch")).length, String(h.patches)); }
const pre = await fetch(`${B}/v1/read`, { method: "OPTIONS", headers: { Origin: "capacitor://localhost", "Access-Control-Request-Method": "POST" } });
check("the iPad app may call it (CORS)", pre.status === 204 && pre.headers.get("access-control-allow-origin") === "capacitor://localhost");
const other = await fetch(`${B}/v1/health`, { headers: { Origin: "https://evil.example" } });
check("other websites may not", !other.headers.get("access-control-allow-origin"));

const t0 = Date.now();
let r = await send(pdf, "Song in A A B A form (1).pdf");
let j = await r.json();
check("a PDF is taken", r.status === 202 && j.id && j.pages >= 1, `${r.status} ${JSON.stringify(j)}`);
const done = await until(j.id, REAL ? 300000 : 20000);
check("it is read into sheet music", done.state === "done" && done.files.length >= 1, `${done.state} ${JSON.stringify(done.files)} in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
check("progress shows the page being read", done.seen.some((s) => /^reading:[1-9]/.test(s)), done.seen.join(" "));
const f = await fetch(`${B}/v1/jobs/${j.id}/files/${encodeURIComponent(done.files[0])}`);
const bytes = Buffer.from(await f.arrayBuffer());
check("the file comes back (a zipped MusicXML)", f.status === 200 && bytes[0] === 0x50 && bytes[1] === 0x4b, `${done.files[0]}, ${bytes.length} bytes`);
const dir = path.join(process.env.DATA, "jobs", j.id);
check("the uploaded PDF is gone once read", !fs.existsSync(path.join(dir, "in.pdf")));
await fetch(`${B}/v1/jobs/${j.id}`, { method: "DELETE" });
check("deleting removes everything", !fs.existsSync(dir) && (await fetch(`${B}/v1/jobs/${j.id}`)).status === 404);

if (!REAL) {
  r = await send(Buffer.from("hello, not a pdf"));
  check("a file that isn't a PDF is refused", r.status === 415, String(r.status));
  // a PDF with too many pages
  const big = Buffer.from("%PDF-1.4\n" + Array.from({ length: 12 }, () => "<< /Type /Page >>").join("\n") + "\n%%EOF");
  r = await send(big);
  check("over the page limit is refused", r.status === 413 && /12 pages/.test((await r.json()).error));
  // a reading that fails
  process.env.FAKE_FAIL = "1";
  r = await send(pdf);
  j = await r.json();
  const bad = await until(j.id, 20000);
  check("a failed reading says so", bad.state === "failed" && /couldn't read/.test(bad.error), bad.error);
  delete process.env.FAKE_FAIL;
  // a page breaks down while the others are read: the reading is done, and says which page was skipped
  process.env.FAKE_PARTIAL = "1";
  r = await send(Buffer.concat([pdf, Buffer.from("\n% partial\n")]), "Partial.pdf", { "X-ScoreAtlas-Device": "dev-5" });
  j = await r.json();
  const part = await until(j.id, 20000);
  check("a page that breaks down is skipped, the rest is read", part.state === "done" && JSON.stringify(part.skipped) === "[2]", `${part.state} ${JSON.stringify(part.skipped)} of ${part.pages}`);
  delete process.env.FAKE_PARTIAL;
  // no music found on a page between others: said too; on a title page: not
  process.env.FAKE_EMPTY = "1";
  j = await (await send(fs.readFileSync(path.join(HERE, "../samples/warm-ups.pdf")), "Empty.pdf", { "X-ScoreAtlas-Device": "dev-6" })).json();
  const empty = await until(j.id, 20000);
  check("a page in the middle without music is named, a title page isn't", empty.state === "done" && JSON.stringify(empty.skipped) === "[3]", `${empty.state} ${JSON.stringify(empty.skipped)} of ${empty.pages}`);
  delete process.env.FAKE_EMPTY;
  // nothing read from the cleaned pages: the original PDF is tried and read
  process.env.FAKE_FAIL_CLEAN = "1";
  r = await send(Buffer.concat([pdf, Buffer.from("\n% fallback\n")]), "Fallback.pdf", { "X-ScoreAtlas-Device": "dev-4" });
  j = await r.json();
  const fb = await until(j.id, 20000);
  check("if the cleaned pages can't be read, the original PDF is", fb.state === "done", fb.state + " " + (fb.error || ""));
  delete process.env.FAKE_FAIL_CLEAN;
  // queue: one at a time
  process.env.FAKE_SLOW = "1";
  const variant = (n) => Buffer.concat([pdf, Buffer.from(`\n% copy ${n}\n`)]); // a different file each time
  const a = await (await send(variant("A"), "A.pdf", { "X-ScoreAtlas-Device": "dev-2" })).json();
  const b = await (await send(variant("B"), "B.pdf", { "X-ScoreAtlas-Device": "dev-2" })).json();
  check("a second piece waits its turn", b.position === 1 || b.state === "queued", JSON.stringify(b));
  const again = await (await send(variant("B"), "B.pdf", { "X-ScoreAtlas-Device": "dev-2" })).json();
  check("the same PDF sent twice from one iPad is one reading", again.id === b.id, `${again.id} vs ${b.id}`);
  // the daily limit (4 per device)
  r = await send(variant("C"), "C.pdf", { "X-ScoreAtlas-Device": "dev-2" });
  const r2 = await send(variant("D"), "D.pdf", { "X-ScoreAtlas-Device": "dev-2" });
  const r3 = await send(variant("E"), "E.pdf", { "X-ScoreAtlas-Device": "dev-2" });
  check("the daily limit holds (4 a day for this iPad)", r.status === 202 && r2.status === 202 && r3.status === 429, `${r.status} ${r2.status} ${r3.status}`);
  await until(b.id, 20000);
  delete process.env.FAKE_SLOW;
  check("an unknown reading is 404", (await fetch(`${B}/v1/jobs/nope`)).status === 404);
}

// bar numbers printed on the pianist's pages (needs Tesseract installed)
{
  const png = (n) => fs.readFileSync(path.join(HERE, `fixtures/barnumber-${n}.png`)).toString("base64");
  const r = await fetch(`${B}/v1/numbers`, { method: "POST", body: JSON.stringify({ crops: [png(185), png(77), "not a picture"] }), headers: { "Content-Type": "application/json", "X-ScoreAtlas-Device": "dev-3", Origin: "capacitor://localhost" } });
  const j = await r.json().catch(() => ({}));
  check("bar numbers are read from little pictures", r.status === 200 && j.texts && j.texts[0] === "185" && j.texts[1] === "77" && j.texts[2] === "", `${r.status} ${JSON.stringify(j)}`);
  const bad = await fetch(`${B}/v1/numbers`, { method: "POST", body: "{}", headers: { "Content-Type": "application/json" } });
  check("a bar-number request without pictures is refused", bad.status === 400);
  check("nothing is left behind", !fs.existsSync(path.join(process.env.DATA, "numbers")) || fs.readdirSync(path.join(process.env.DATA, "numbers")).length === 0);
}

// the server's copy of the layout code (it straightens pages before reading) must match the app's
check("server/layout.js is the same as engine/layout.js", fs.readFileSync(path.join(HERE, "../server/layout.js"), "utf8") === fs.readFileSync(path.join(HERE, "../engine/layout.js"), "utf8"), "copy engine/layout.js to server/");
{
  const { cleanPdf } = await import("../server/clean.mjs");
  const out = path.join(process.env.DATA, "cleaned.pdf");
  const r = await cleanPdf(path.join(HERE, "fixtures/scan-test.pdf"), out);
  const head = fs.readFileSync(out).subarray(0, 5).toString("latin1");
  check("pages are cleaned into a new PDF before reading", r.pages === 3 && head === "%PDF-", JSON.stringify(r));
}
{
  // pages whose staff lines are too close for Audiveris (under 13 px apart at 300 dpi) are drawn larger, and pages too
  // big for it (over 20 million pixels) smaller; others stay as they are
  const { staffSpacing, pageScale } = await import("../server/clean.mjs");
  const w = 400, h = 300, staff = (sp) => {
    const g = new Uint8Array(w * h).fill(255);
    for (let s = 0; s < 3; s++) for (let l = 0; l < 5; l++) { const y = 20 + s * 90 + l * sp; for (let x = 10; x < w - 10; x++) { g[y * w + x] = 0; g[(y + 1) * w + x] = 0; } }
    return g;
  };
  const s7 = staffSpacing(staff(7), w, h), s16 = staffSpacing(staff(16), w, h);
  check("staff spacing is measured", s7 === 7 && s16 === 16, `${s7} ${s16}`);
  check("small staves are drawn larger, big pages smaller, the rest kept", Math.abs(pageScale(7, 1157, 1631) - 20 / 7) < 0.01 && pageScale(16, 2550, 3300) === 1 && Math.abs(pageScale(16, 5479, 7725) - Math.sqrt(19.5e6 / (5479 * 7725))) < 0.001, `${pageScale(7, 1157, 1631)} ${pageScale(16, 2550, 3300)} ${pageScale(16, 5479, 7725)}`);
}
{
  // pencil (gray, never near-black) is taken out; print too thin to get near-black on a scan stays (a ledger line, a
  // small printed number, the dashes of an 8va line run together, with its hook), and so does a notehead (black)
  const { removePencil } = await import("../server/clean.mjs");
  const w = 400, h = 120, g = new Uint8Array(w * h).fill(255), box = (x0, y0, bw, bh, v) => { for (let y = y0; y < y0 + bh; y++) for (let x = x0; x < x0 + bw; x++) g[y * w + x] = v; };
  box(20, 20, 34, 6, 140); // ledger line
  box(80, 20, 12, 18, 120); // a small number
  for (let x = 100; x < 380; x += 10) { box(x, 60, 7, 3, 130); box(x + 7, 60, 3, 3, 215); } // dashes, gray between them
  box(377, 60, 3, 20, 130); // the hook at the end
  box(20, 90, 14, 10, 10); // notehead
  for (let a = 0; a < 6.3; a += 0.01) { const x = Math.round(200 + 25 * Math.cos(a)), y = Math.round(28 + 25 * Math.sin(a)); g[y * w + x] = g[y * w + x + 1] = 120; } // pencil circle
  for (let x = 250; x < 330; x++) for (let k = 0; k < 3; k++) g[(Math.round(45 - (x - 250) / 3) + k) * w + x] = 120; // slanted pencil stroke
  box(60, 100, 4, 4, 200); // dust
  box(110, 88, 14, 24, 140); // a pencilled fingering, as small as a printed number but fainter
  removePencil(g, w, h, { spacing: 20 });
  const at = (x, y) => g[y * w + x];
  check("pencil and dust are taken out", at(225, 28) === 255 && at(280, 36) === 255 && at(61, 101) === 255 && at(115, 95) === 255, `${at(225, 28)} ${at(280, 36)} ${at(61, 101)} ${at(115, 95)}`);
  check("thin print stays: ledger line, small number, 8va line with its hook", at(30, 22) === 140 && at(85, 28) === 120 && at(102, 61) === 130 && at(378, 75) === 130, `${at(30, 22)} ${at(85, 28)} ${at(102, 61)} ${at(378, 75)}`);
  check("notes stay", at(25, 95) === 10);
}
{ // a page of a scan in two inks: a system printed in gray isn't pencil, nor are its notes; a pencil mark at a black system is
  const { removePencil } = await import("../server/clean.mjs");
  const w = 400, h = 340, g = new Uint8Array(w * h).fill(255), box = (x0, y0, bw, bh, v) => { for (let y = y0; y < y0 + bh; y++) for (let x = x0; x < x0 + bw; x++) g[y * w + x] = v; };
  for (const [top, v] of [[20, 10], [190, 130]]) { for (let l = 0; l < 5; l++) box(10, top + l * 20, 380, 2, v); box(10, top, 2, 82, v); box(200, top + 24, 22, 14, v); for (let a = 0; a < 6.3; a += 0.01) box(Math.round(320 + 20 * Math.cos(a)), Math.round(top + 108 + 20 * Math.sin(a)), 2, 1, 130); } // (a thin ring under each)
  removePencil(g, w, h, { spacing: 20 });
  const at = (x, y) => g[y * w + x];
  check("a system printed in gray stays, with its notes and what stands beside it", at(100, 190) === 130 && at(210, 220) === 130 && at(340, 298) === 130, `${at(100, 190)} ${at(210, 220)} ${at(340, 298)}`);
  check("the same gray beside a black system is pencil", at(340, 128) === 255 && at(210, 50) === 10, `${at(340, 128)} ${at(210, 50)}`);
  // a wide pencil arc isn't a staff that vouches for itself and the marks beside it (nor is the gray edge of a scan)
  g.fill(255); for (let l = 0; l < 5; l++) box(10, 20 + l * 20, 380, 2, 10); box(10, 20, 2, 82, 10);
  for (let a = 0; a < 3.15; a += 0.002) box(Math.round(200 + 90 * Math.cos(a)), Math.round(300 - 90 * Math.sin(a)), 3, 3, 130);
  removePencil(g, w, h, { spacing: 20 });
  check("a wide pencil arc is pencil", at(201, 211) === 255 && at(100, 20) === 10, `${at(201, 211)} ${at(100, 20)}`);
  // small pencil signs and dust beside staves a little gray, as most scans' are
  const beside = [30, 60, 115].map((ink) => {
    g.fill(255); for (let l = 0; l < 5; l++) box(10, 20 + l * 20, 380, 2, ink); box(10, 20, 2, 82, ink); box(200, 150, 12, 16, 140); box(300, 150, 3, 3, 225);
    removePencil(g, w, h, { spacing: 20 });
    return [at(100, 20), at(205, 155), at(301, 151)].join(" ");
  });
  check("a pencil finger number and dust beside a gray staff are none of it", beside.join() === "30 255 255,60 255 255,115 140 255", beside.join());
}
{ // a last page with one line of music (under 1% ink) and the shadow of the binding: the shadow isn't taken for ink
  const { cleanPage } = await import("../server/clean.mjs");
  const w = 600, h = 900, gray = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) gray[y * w + x] = x < 60 ? 170 : y >= 60 && y < 100 && y % 10 < 1 ? 20 : 222;
  const c = cleanPage({ w, h, gray, dpi: 300 }, { straight: false, pencil: false }), at = (x, y) => c.gray[y * w + x];
  check("on a nearly empty page the binding's shadow isn't taken for ink", at(30, 500) > 150 && at(300, 80) < 30 && at(300, 500) === 255, `${at(30, 500)} ${at(300, 80)} ${at(300, 500)}`);
  for (const ink of [130, 185]) { // faint print and a thin black edge: the print still comes out dark
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) gray[y * w + x] = x < 2 ? 0 : x >= 60 && x < 540 && y >= 60 && y % 10 < 1 ? ink : 230;
    const f = cleanPage({ w, h, gray: gray.slice(), dpi: 300 }, { straight: false, pencil: false }).gray;
    check(`faint print (${ink} on 230) comes out dark, black edge or not`, f[80 * w + 300] < 30, String(f[80 * w + 300]));
  }
}

console.log(results.join("\n"));
server.close();
process.exit(results.some((x) => x.startsWith("FAIL")) ? 1 : 0);
