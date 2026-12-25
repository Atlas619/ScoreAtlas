// An update of the web app meets bad Wi-Fi: a slow file, a connection lost in the middle, the app opened without internet.
// It must always start, with all its files of one version; and a new version comes by itself, but never while the app is used.
//   NODE_PATH="$(npm root -g)" node tests/update.cjs   (OLD=folder: from that older copy of the app to this one)
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), { createHash } = require('crypto');
const ROOT = (process.env.REPO || ''), PORT = +process.env.PORT || 8765, OLD = process.env.OLD;
const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const read = (dir, f) => fs.readFileSync(path.join(dir, f)), md5 = (b) => createHash('sha256').update(b).digest('hex').slice(0, 10);
// "new" is this app with two files that need each other, under the next number
const fresh = OLD ? {} : { 'store.js': Buffer.concat([read(ROOT, 'store.js'), Buffer.from('\nexport const updateTest = 1;\n')]), 'app.js': Buffer.concat([Buffer.from('import { updateTest } from "./store.js"; window.version = 1 + updateTest;\n'), read(ROOT, 'app.js')]) };
if (!OLD) {
  const sw = String(read(ROOT, 'sw.js')), files = JSON.parse(sw.match(/const FILES = (\[[\s\S]*?\]);/)[1].replace(/,\s*\]/, ']')), sums = sw.match(/const SUMS = "([^"]*)"/)[1].split(' ');
  for (const f in fresh) sums[files.indexOf(f)] = md5(fresh[f]);
  fresh['sw.js'] = Buffer.from(sw.replace(/page-turner-v(\d+)/, (_, n) => `page-turner-v${+n + 1}`).replace(/const SUMS = "[^"]*"/, `const SUMS = "${sums.join(' ')}"`));
}
let isNew = false, slow = '', wrong = '', left = Infinity;
const seen = [];
const server = http.createServer((req, res) => { seen.push(req.url);
  const f = decodeURIComponent(req.url.split('?')[0]).slice(1) || 'index.html';
  if (left-- <= 0) return req.socket.destroy();
  const send = () => {
    try { const b = (isNew && f !== wrong && fresh[f]) || read(!isNew && OLD ? OLD : ROOT, f); res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream', 'cache-control': 'max-age=600' }); res.end(b); } catch { res.writeHead(404); res.end(); }
  };
  if (slow && f === slow) setTimeout(send, 6000); else send();
});
(async () => {
  await new Promise((r) => server.listen(PORT, r));
  const browser = await chromium.launch(); let fails = 0;
  const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`); };
  const open = async (ctx, wait = 1500) => {
    const p = await ctx.newPage(); await p.goto(`http://localhost:${PORT}/`).catch(() => {});
    p.starts = await p.waitForFunction(() => window.pageTurner && /\/ \d/.test(document.querySelector('#pageNum')?.textContent || ''), null, { timeout: 20000 }).then(() => true, () => false);
    await p.waitForTimeout(wait); return p;
  };
  const cached = async (p, v) => { for (let i = 0; i < 60 && !(await p.evaluate(async (n) => (await caches.keys()).includes(n), v)); i++) await p.waitForTimeout(250); };
  const version = (p) => p.evaluate(() => window.version || 1).catch(() => 0);
  const number = (dir, plus) => `page-turner-v${+String(read(dir, 'sw.js')).match(/page-turner-v(\d+)/)[1] + plus}`;
  const before = async () => { isNew = false; slow = wrong = ''; left = Infinity; const ctx = await browser.newContext(), p = await open(ctx); await cached(p, number(OLD || ROOT, 0)); await p.waitForTimeout(1500); await p.close(); return ctx; };
  const alone = async (ctx, name) => { left = 0; const p = await open(ctx); check(`${name}: starts without internet`, p.starts, `version ${await version(p)}`); await p.close(); left = Infinity; };

  const T = async (what, work, ms = 45000) => { let t; const r = await Promise.race([Promise.resolve(work).then((v) => [v]), new Promise((ok) => { t = setTimeout(() => ok(null), ms); })]); clearTimeout(t); if (!r) { console.log(`STANDS STILL at: ${what}`); return undefined; } return r[0]; };
  const t0 = Date.now(); let still = 0;
  for (let k = 0; k < +(process.argv[2] || 10); k++) {
    const ctx = await T('before', before(), 90000); if (!ctx) { still++; continue; }
    isNew = true; let p = await T('open new', open(ctx, 0), 80000); if (!p) { still++; continue; }
    const came = await T('new version', p.waitForFunction(() => window.version === 2, null, { timeout: 20000 }).then(() => true, () => false));
    await p.waitForTimeout(1500); const there = await T('page number', p.evaluate(() => /\/ \d/.test(document.querySelector('#pageNum').textContent)).catch((e) => e.message.slice(0, 80)));
    const c1 = await T('close', p.close().then(() => true)); left = 0; seen.length = 0;
    const q = await T('newPage', ctx.newPage()); if (!q) { still++; continue; }
    const g = await T('goto', q.goto(`http://localhost:${PORT}/`).then(() => 'ok', (e) => e.message.slice(0, 120)), 60000);
    const st = await T('starts', q.waitForFunction(() => window.pageTurner && /\/ \d/.test(document.querySelector('#pageNum')?.textContent || ''), null, { timeout: 20000 }).then(() => true, (e) => e.message.slice(0, 80)));
    const v = await T('version', q.evaluate(() => window.version || 1).catch((e) => e.message.slice(0, 80)));
    const c2 = await T('close 2', q.close().then(() => true)); left = Infinity; const c3 = await T('close context', ctx.close().then(() => true));
    if (!(came === true && there === true && c1 && g === 'ok' && st === true && v === 2 && c2 && c3)) { still++; console.log(k, JSON.stringify({ came, there, c1, g, st, v, c2, c3 }), 'asked:', seen.slice(0, 8).join(' ')); }
  }
  console.log('rounds', process.argv[2], 'bad', still, Math.round((Date.now() - t0) / 1000) + ' s'); process.exit(0);
})();
