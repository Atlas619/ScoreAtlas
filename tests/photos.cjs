// Photos of printed pages (2026-12-24: the app said "PDFs, scans and photos all work", but took only PDFs): chosen together they
// become one piece, a page each in the camera's order; one that can't be shown doesn't keep the others out; Edit pages takes them
// too; an iPad app that may not use the camera doesn't offer them.
//   NODE_PATH="$(npm root -g)" node tests/photos.cjs
const { chromium } = require('playwright');
const path = require('path');
const { serve } = require('./serve.cjs');

const ORIGIN = `http://localhost:${process.env.PORT || 8765}`;

(async () => {
  const server = await serve(path.resolve(__dirname, '..'));
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 820, height: 1180 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const results = [];
  const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  (' + extra + ')' : ''}`);
  // a photo: w x h, one gray all over
  const photo = async (name, w, h, gray, type = 'image/jpeg') => ({ name, mimeType: type, buffer: Buffer.from((await page.evaluate(([w, h, gray, type]) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = `rgb(${gray},${gray},${gray})`; x.fillRect(0, 0, w, h); return c.toDataURL(type);
  }, [w, h, gray, type])).split(',')[1], 'base64') });
  const shade = () => page.evaluate(() => { const c = document.querySelector('#sheet canvas'); return c.getContext('2d').getImageData(c.width >> 1, c.height >> 1, 1, 1).data[0]; });
  const pages = (n) => page.waitForFunction((n) => document.querySelector('#pageNum').value === n, n, { timeout: 15000 }).then(() => true, () => false);
  try {
    await page.goto(`${ORIGIN}/`);
    await pages('1 / 4');
    await page.click('#libraryBtn');
    await page.waitForTimeout(400);
    if (process.env.SHOT) for (const [w, h] of [[820, 1180], [390, 844], [320, 640]]) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(200); await page.screenshot({ path: `${process.env.SHOT}${w}.png`, clip: { x: 0, y: 0, width: w, height: 320 } }); }
    await page.setViewportSize({ width: 820, height: 1180 });
    check('the library offers photos', await page.isVisible('.lib-photos'));
    // the second photo first, a picture that is none, and a name the camera gave
    await page.setInputFiles('#photoInput', [await photo('IMG_10.jpg', 3024, 4032, 60), await photo('IMG_9.png', 1500, 2000, 200, 'image/png'), { name: 'IMG_11.heic', mimeType: 'image/heic', buffer: Buffer.from('not a photo') }]);
    check('two photos become one piece of two pages', await pages('1 / 2'));
    await page.waitForTimeout(600);
    const first = await shade();
    check('in the order the camera took them', Math.abs(first - 200) < 6, `page 1 is ${first}`);
    const name = await page.textContent('#fileName');
    check('named by the day, not by the camera', /^Photos, \w{3} \d+$/.test(name.trim()), name);
    check('a photo that can’t be shown is named', /Couldn’t open IMG_11\.heic/.test(await page.textContent('#statusText')), await page.textContent('#statusText'));
    // one with a name of its own keeps it
    // (held sideways: an iPhone keeps the picture as the camera saw it and writes down how to turn it, Exif orientation 6)
    const side = await photo('Minuet in G.jpg', 1600, 1200, 120), exif = Buffer.from('ffe1001e45786966000049492a00080000000100120103000100000006000000', 'hex');
    side.buffer = Buffer.concat([side.buffer.subarray(0, 2), exif, side.buffer.subarray(2)]);
    await page.setInputFiles('#photoInput', [side]);
    check('a photo with a name of its own gives it to the piece', (await pages('1 / 1')) && /Minuet in G/.test(await page.textContent('#fileName')), await page.textContent('#fileName'));
    const shape = await page.evaluate(() => { const c = document.querySelector('#sheet canvas'); return c.height / c.width; });
    check('a photo taken with the camera turned stands upright', Math.abs(shape - 4 / 3) < 0.02, shape.toFixed(2));
    // Edit pages: a photo at the end
    if (await page.isVisible('.lib-close')) await page.click('.lib-close');
    await page.waitForSelector('#readAsk:not([hidden])', { timeout: 5000 }).then(() => page.click('#readNo'), () => {});
    if (await page.isHidden('#card')) await page.click('#helpBtn');
    for (let i = 0; i < 8 && (await page.isHidden('#pagesPanel')); i++) { if (await page.isHidden('#card')) await page.click('#helpBtn'); await page.click('#editPagesBtn'); await page.waitForTimeout(700); }
    await page.setInputFiles('.pe-file', [await photo('IMG_12.jpg', 1200, 1600, 90)]);
    check('Edit pages adds a photo as a page', await page.waitForFunction(() => document.querySelectorAll('.pe-page img').length === 2, null, { timeout: 10000 }).then(() => true, () => false));
    // the iPad app from before the camera permission
    const old = await browser.newPage();
    await old.addInitScript(() => { window.Capacitor = { isNativePlatform: () => true, Plugins: {} }; });
    await old.goto(`${ORIGIN}/`);
    await old.waitForFunction(() => window.scoreAtlasCamera);
    check('an iPad app that may not use the camera doesn’t offer photos', await old.evaluate(() => document.querySelector('.lib-photos').hidden && !/image/.test(document.querySelector('.pe-file').accept)));
    check('and offers them once it may', await old.evaluate(() => { window.scoreAtlasCamera(); return !document.querySelector('.lib-photos').hidden && /image/.test(document.querySelector('.pe-file').accept); }));
    check('no page errors', !errors.length, errors.join(' | '));
  } catch (e) { check('the test ran through', false, e.message.slice(0, 300)); }
  console.log(results.join('\n'));
  await browser.close();
  server.close();
  process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
})();
