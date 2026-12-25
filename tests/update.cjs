// An update of the web app meets bad Wi-Fi: a slow file, a connection lost in the middle, the app opened without internet.
// It must always start, with all its files of one version; and a new version comes by itself, but never while the app is used.
//   NODE_PATH="$(npm root -g)" node tests/update.cjs   (OLD=folder: from that older copy of the app to this one)
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), { createHash } = require('crypto');
const ROOT = path.join(__dirname, '..'), PORT = +process.env.PORT || 8765, OLD = process.env.OLD;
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
const server = http.createServer((req, res) => {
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

  let ctx = await before();
  await alone(ctx, 'nothing new');
  isNew = true; let p = await open(ctx, 0);
  const came = await p.waitForFunction(() => window.version === 2, null, { timeout: 20000 }).then(() => true, () => !!OLD);
  check('a new version comes by itself when nothing is touched', p.starts && came, `version ${await version(p)}`);
  await p.waitForTimeout(1500); check('and the app is there after it', await p.evaluate(() => /\/ \d/.test(document.querySelector('#pageNum').textContent))); await p.close();
  await alone(ctx, 'updated'); await ctx.close();

  if (!OLD) {
    ctx = await before(); isNew = true; p = await open(ctx, 0); await p.keyboard.press('ArrowRight'); await p.evaluate(() => { window.mine = 1; }); await p.waitForTimeout(8000);
    check('the app in use isn’t loaded anew', await p.evaluate(() => window.mine === 1 && !window.version)); await p.close();
    p = await open(ctx, 2500); check('… the next time it’s the new version', (await version(p)) === 2); await ctx.close();
    // another window is in use: the new version waits for both
    ctx = await before(); const used = await open(ctx); await used.keyboard.press('ArrowRight'); isNew = true; p = await open(ctx, 7000);
    check('a second window doesn’t change the files under one in use', (await used.evaluate(async () => (await caches.keys()).length)) === 2 && (await version(p)) === 1);
    await used.close(); await p.close(); p = await open(ctx, 2500); check('… and once they are closed it comes', (await version(p)) === 2); await ctx.close();
    // busy by itself (a reading on its way): not loaded anew
    ctx = await before(); await ctx.addInitScript(() => { let P; Object.defineProperty(window, 'pageTurner', { configurable: true, get: () => P, set: (v) => { P = Object.create(v, { busy: { value: true } }); } }); });
    isNew = true; p = await open(ctx, 7000); check('while the app is busy it isn’t loaded anew', (await version(p)) === 1); await ctx.close();
    // a version that doesn't start is replaced by the next one
    const good = fresh['app.js'], sums = fresh['sw.js'], fix = (n, b) => Buffer.from(String(sums).replace(md5(good), md5(b)).replace(/page-turner-v(\d+)/, (_, v) => `page-turner-v${+v + n}`));
    ctx = await before(); isNew = true; fresh['app.js'] = Buffer.from('import { nothing } from "./store.js";'); fresh['sw.js'] = fix(0, fresh['app.js']); p = await open(ctx, 3000); const up = () => p.evaluate(() => !!window.pageTurner), broken = !(await up().catch(() => p.waitForTimeout(1000).then(up))); /* (it may be loading itself again just then) */ await p.close();
    fresh['app.js'] = good; fresh['sw.js'] = fix(1, good); p = await open(ctx, 9000); check('a version that doesn’t start is replaced by the next', broken && (await version(p)) === 2, `broken ${broken}, version ${await version(p)}`); await ctx.close(); fresh['sw.js'] = sums;
    ctx = await before(); isNew = true; const late = Buffer.concat([Buffer.from(String(good).replace('window.pageTurner = {', 'window.version = 0.5; window.pageTurner = {').replace(/window\.pageTurner\.started = true/, 'throw new Error("late")'))]); fresh['app.js'] = late; fresh['sw.js'] = fix(0, late); p = await open(ctx, 3000); await p.keyboard.press('ArrowRight'); await p.close();
    fresh['app.js'] = good; fresh['sw.js'] = fix(1, good); p = await open(ctx, 9000); check('so is one that breaks at its very end', (await version(p)) === 2, `version ${await version(p)}`); await ctx.close(); fresh['sw.js'] = sums;
    // the same number published twice: the second one arrives
    ctx = await before(); isNew = true; fresh['sw.js'] = fix(-1, good); p = await open(ctx, 9000); check('a second version under the same number arrives whole', (await version(p)) === 2, `version ${await version(p)}`); await p.close(); await alone(ctx, '… and is whole'); await ctx.close(); fresh['sw.js'] = sums;
    // half of the kept files thrown away, and a new version is online: never some from here and some from there
    ctx = await before(); p = await open(ctx); await p.evaluate(async () => { const c = await caches.open((await caches.keys())[0]); for (const k of (await c.keys()).filter((_, i) => i % 2)) await c.delete(k); await c.delete('every-file-is-here'); }); await p.close(); isNew = true; slow = 'sw.js'; p = await open(ctx, 500); check('half of the kept files gone, a new version online: starts', p.starts); await p.close(); await ctx.close(); slow = '';
    // the kept files thrown away by the iPad: online they come back, whole
    ctx = await before(); p = await open(ctx); await p.evaluate(async () => { for (const k of await caches.keys()) await caches.delete(k); }); await p.close(); p = await open(ctx, 5000); check('the kept files thrown away: starts', p.starts); await p.close(); await alone(ctx, '… and is whole again'); await ctx.close();
    ctx = await before(); isNew = true; wrong = 'store.js'; p = await open(ctx, 7000); check('a file that isn’t the new one yet: the old version stays', p.starts && (await version(p)) === 1); await p.close();
    wrong = ''; p = await open(ctx, 7000); check('… and the new one comes when it is', (await version(p)) === 2); await ctx.close();
  }
  for (const f of ['store.js', 'app.js', 'index.html']) { ctx = await before(); isNew = true; slow = f; p = await open(ctx, 9000); check(`${f} is slow: starts`, p.starts, `version ${await version(p)}`); await p.close(); slow = ''; await alone(ctx, `after a slow ${f}`); await ctx.close(); }
  for (const n of [1, 8, 30, 60]) { ctx = await before(); isNew = true; left = n; p = await open(ctx, 4000); check(`the connection is lost after ${n} files: starts`, p.starts, `version ${await version(p)}`); await p.close(); await alone(ctx, `lost after ${n} files`); await ctx.close(); }
  await browser.close(); server.close(); console.log(fails ? `${fails} FAILED` : 'all passed'); process.exitCode = fails ? 1 : 0;
})();
