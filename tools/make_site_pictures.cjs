// The website's pictures and the bar boxes of its moving page, from the app itself: Chopin's Étude Op. 10 No. 12 in the
// Mutopia Project edition by Roland Goretzki (public domain).
//   HERO_DIR=dir NODE_PATH="$(npm root -g)" node tools/make_site_pictures.cjs OUT [only,names]
// dir holds etude.pdf (mutopiaproject.org, ChopinFF/O10/op-10-12-wfi, A4), etude.mxl (our reader's reading of it) and
// play.wav (tools/synth_wav.mjs). Writes PNGs and bars.json into OUT; tools/site_pictures.py turns them into site/img.
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const { serve } = require('../tests/serve.cjs');
const ROOT = path.resolve(__dirname, '..'), DIR = process.env.HERO_DIR, OUT = process.argv[2], ONLY = process.argv[3] && process.argv[3].split(',');
const NAME = 'Chopin – Étude Op. 10 No. 12';
fs.mkdirSync(OUT, { recursive: true });

async function open({ landscape = false, theme = 'light', mic = false } = {}) {
  const args = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', ...(mic ? [`--use-file-for-fake-audio-capture=${path.join(DIR, 'play.wav')}%noloop`] : [])];
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'pt-site-')), { viewport: landscape ? { width: 1194, height: 834 } : { width: 834, height: 1194 }, deviceScaleFactor: 2, colorScheme: theme, args });
  const page = ctx.pages()[0] || (await ctx.newPage());
  await page.addInitScript(() => { localStorage.setItem('pt-test-quiet', '1'); });
  await page.goto(`http://localhost:${process.env.PORT || 8765}/`);
  await page.waitForFunction(() => /\d+ \/ \d+/.test(document.querySelector('#pageNum').value));
  // (Playwright's file picker drops files with accented names: hand them over inside the page)
  await page.evaluate(({ NAME, pdf, mxl }) => {
    const bin = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0)), dt = new DataTransfer();
    dt.items.add(new File([bin(pdf)], `${NAME}.pdf`)); dt.items.add(new File([bin(mxl)], `${NAME}.mxl`));
    const i = document.querySelector('#fileInput'); i.files = dt.files; i.dispatchEvent(new Event('change', { bubbles: true }));
  }, { NAME, pdf: fs.readFileSync(path.join(DIR, 'etude.pdf')).toString('base64'), mxl: fs.readFileSync(path.join(DIR, 'etude.mxl')).toString('base64') });
  await page.waitForFunction(() => /Sheet music: 8\d measures/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 120000 });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(600);
  await page.addStyleTag({ content: '.toast { visibility: hidden !important; }' }); // no passing messages in the pictures
  return { ctx, page };
}
const shot = (page, name) => page.screenshot({ path: path.join(OUT, `${name}.png`) });

const shots = {
  // every bar's box on every page, [page, left, top, width, height] in thousandths, and the moving page itself: the app
  // follows play.wav through the microphone; timeline.json has the page and the highlighted bar at every change
  async bars() {
    const { ctx, page } = await open({ mic: true });
    const all = [], pages = +(await page.$eval('#pageNum', (x) => x.value)).match(/\/ (\d+)/)[1];
    for (let p = 0; p < pages; p++) {
      for (const b of await page.evaluate(() => window.pageTurner.layoutOnPage().filter(Boolean))) all.push([p, ...[b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0].map((v) => Math.round(v * 1000))]);
      if (p < pages - 1) { await page.click('#nextBtn'); await page.waitForTimeout(400); }
    }
    for (let p = 1; p < pages; p++) { await page.click('#prevBtn'); await page.waitForTimeout(150); }
    await page.evaluate(() => { const c = document.querySelector('#setNotes'); if (!c.checked) c.click(); }); // as for anyone who hasn't changed it
    await page.click('#followBtn'); await page.waitForFunction(() => window.pageTurner.audioTime > 0);
    const seconds = fs.statSync(path.join(DIR, 'play.wav')).size / 96000; // 48 kHz, 16 bit, one channel
    const seen = await page.evaluate((seconds) => new Promise((done) => {
      const out = [], tick = setInterval(() => {
        const t = window.pageTurner.audioTime, m = document.querySelector('.measure-mark'), c = document.querySelector('#sheet .page canvas').getBoundingClientRect(), r = m.hidden ? null : { l: m.offsetLeft, t: m.offsetTop, w: m.offsetWidth };
        const o = m.offsetParent && m.offsetParent.getBoundingClientRect(), now = [window.pageTurner.page, r && o ? Math.round((r.l + r.w / 2 + o.x - c.x) / c.width * 1000) : -1, r && o ? Math.round((r.t + o.y - c.y) / c.height * 1000) : -1];
        if (!out.length || now.some((v, i) => v !== out[out.length - 1][i + 1])) out.push([Math.round(t * 100) / 100, ...now]);
        if (t > seconds) { clearInterval(tick); done(out); }
      }, 40);
    }), seconds);
    const line = [];
    for (const [t, p, x, y] of seen) { // the box under the highlight's middle, on the page shown
      const near = x < 0 ? -1 : all.reduce((k, b, i) => (b[0] === p - 1 && (k < 0 || Math.hypot(b[1] + b[3] / 2 - x, b[2] - y) < Math.hypot(all[k][1] + all[k][3] / 2 - x, all[k][2] - y)) ? i : k), -1);
      let last = line[line.length - 1];
      if (last && t - last[0] < 0.2) { line.pop(); last = line[line.length - 1]; } // the highlight on its way there
      if (!last || last[1] !== p - 1 || last[2] !== near) line.push([t, p - 1, near]);
    }
    console.log(JSON.stringify(await page.evaluate(() => window.pageTurner.notes())));
    fs.writeFileSync(path.join(OUT, 'bars.json'), JSON.stringify(all));
    fs.writeFileSync(path.join(OUT, 'timeline.json'), JSON.stringify(line));
    console.log(`${all.length} bars on ${pages} pages, ${line.length} changes`);
    await ctx.close();
  },
  async history() {
    const { ctx, page } = await open();
    await page.evaluate(async (key) => {
      const store = await import('./store.js'), day = 86400000, now = Date.now();
      const s = (d, seconds, hesitations, tempo, missed, byMeasure) => ({ date: now - d * day, seconds, plays: [[9, 3], [10, 3], [11, 2], [15, 4], [16, 4]], hesitations, tempo, notes: { checked: 600, missed, wrong: 3, byMeasure } });
      await store.saveLesson(`${key}|practice`, { sessions: [
        s(11, 1320, [[9, 3], [15, 3]], [[9, 96], [10, 94], [15, 88], [16, 90]], 34, [[9, 5, 24], [15, 6, 24]]),
        s(9, 1740, [[9, 2], [15, 3]], [[9, 104], [10, 102], [15, 94], [16, 96]], 29, [[9, 4, 24], [15, 5, 24]]),
        s(6, 1500, [[9, 2], [15, 2]], [[9, 112], [10, 110], [15, 104], [16, 103]], 24, [[9, 3, 24], [15, 4, 24]]),
        s(4, 2100, [[15, 2], [28, 2]], [[9, 118], [10, 120], [15, 108], [16, 110]], 21, [[15, 4, 24], [28, 3, 24]]),
        s(3, 900, [[15, 2], [28, 1]], [[9, 122], [10, 124], [15, 114], [16, 113]], 15, [[15, 3, 24], [28, 2, 24]]),
        s(1, 1860, [[15, 1], [28, 2]], [[9, 128], [10, 128], [15, 120], [16, 121]], 13, [[15, 2, 24], [28, 2, 24]]),
        s(0, 1620, [[15, 1], [28, 1]], [[9, 132], [10, 133], [15, 126], [16, 128]], 9, [[15, 2, 24], [28, 1, 24]]),
      ] });
    }, await page.evaluate(() => window.pageTurner.key));
    await page.click('#practiceBtn'); await page.click('#historyBtn');
    await page.waitForTimeout(900); await page.mouse.move(5, 600); await page.waitForTimeout(400);
    await shot(page, 'history'); await ctx.close();
  },
  async marks() {
    const { ctx, page } = await open();
    await page.click('#markBtn'); await page.waitForTimeout(500);
    const boxes = await page.evaluate(() => window.pageTurner.layoutOnPage().filter(Boolean));
    const at = (fx, fy) => page.$eval('#sheet .page canvas', (c, [fx, fy]) => { const r = c.getBoundingClientRect(); return [r.x + r.width * fx, r.y + r.height * fy]; }, [fx, fy]);
    const tap = async (fx, fy) => { await page.mouse.click(...await at(fx, fy)); await page.waitForTimeout(150); };
    await page.click('[data-tool="stamp"]'); await page.waitForTimeout(500);
    for (const [k, fx, fy] of [['fermata', 0.868, 0.098], ['cresc.', 0.3, 0.418]]) {
      const b = await page.$(`#stampRow [data-stamp="${k}"]`);
      if (!b) { console.log('no stamp', k); continue; }
      await b.click(); await tap(fx, fy);
    }
    await page.click('[data-tool="finger"]'); await page.click('#inkRow [data-color="#1f5fc4"]'); await page.waitForTimeout(400);
    const digits = await page.$$('#digitRow button');
    for (const [d, fx, fy] of [[4, 0.292, 0.253], [3, 0.316, 0.255], [2, 0.34, 0.257], [0, 0.364, 0.26], [3, 0.388, 0.262]]) { await digits[d].click(); await tap(fx, fy); }
    // a red circle around a bar
    await page.click('[data-tool="pen"]'); await page.click('#inkRow [data-color="#c62828"]'); await page.waitForTimeout(400);
    const b = boxes[4], [x0, y0] = await at(b.x0, b.y0), [x1, y1] = await at(b.x1, b.y1);
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = (x1 - x0) * 0.54, ry = (y1 - y0) * 0.62;
    await page.mouse.move(cx + rx * Math.cos(-2), cy + ry * Math.sin(-2)); await page.mouse.down();
    for (let a = -2; a <= Math.PI * 2.1 - 2; a += 0.06) await page.mouse.move(cx + rx * Math.cos(a) * (1 + 0.012 * Math.sin(2 * a)), cy + ry * Math.sin(a) * (1 + 0.03 * Math.sin(3 * a)));
    await page.mouse.up();
    await page.click('[data-tool="text"]'); await tap(0.1, 0.443);
    await page.fill('#noteText', 'Listen for the left hand'); await page.click('#noteOk');
    await page.click('[data-tool="pen"]'); await page.waitForTimeout(500);
    await shot(page, 'marks'); await ctx.close();
  },
  async stage() {
    const { ctx, page } = await open({ landscape: true, theme: 'dark', mic: true });
    await page.click('#viewBtn'); await page.check('#twoUpToggle'); await page.check('#darkPagesToggle'); await page.keyboard.press('Escape'); await page.waitForTimeout(800);
    await page.click('#followBtn'); await page.waitForFunction(() => window.pageTurner.mode === 'follow');
    await page.waitForTimeout(+(process.env.HERO_AT || 14) * 1000);
    // the same moment with dark and with light pages (again if the highlight moved on in between)
    const where = () => page.evaluate(() => { const r = document.querySelector('.measure-mark').getBoundingClientRect(); return `${r.x | 0} ${r.y | 0}`; });
    const dark = async (on) => { await page.emulateMedia({ colorScheme: on ? 'dark' : 'light' }); await page.evaluate((on) => { const t = document.querySelector('#darkPagesToggle'); if (t.checked !== on) t.click(); }, on); await page.waitForTimeout(350); };
    for (let k = 0; k < 12; k++) {
      await dark(true); const a = await where(); await shot(page, 'stage'); await dark(false); await shot(page, 'day');
      if (a === (await where())) break;
      console.log('  the bar moved on, once more');
    }
    await ctx.close();
  },
};
(async () => {
  const server = await serve(ROOT, +process.env.PORT || 8765);
  for (const [n, f] of Object.entries(shots)) if (!ONLY || ONLY.includes(n)) { console.log(n); await f(); }
  server.close();
})();
