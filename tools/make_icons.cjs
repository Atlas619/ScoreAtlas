// Every icon from one sign (two joined notes carry the world, its lines drawn like slurs; the shapes are made by atlas.py and
// globe.py in the lab): icons/logo.svg by day, logo-night.svg for a dark Home Screen, logo-tinted.svg for a tinted one,
// logo-tiny.svg with fewer, bolder lines up to 48 pixels, mark.svg without its tile. Rendered by Chromium for smooth edges.
//   NODE_PATH="$(npm root -g)" node tools/make_icons.cjs
// --dev makes only ScoreAtlasDev's icon (AppIconDev.appiconset: the same drawing with a "DEV" band), which Xcode uses for
// Run builds once their "Primary App Icon Set Name" is AppIconDev (see native/README.md); the App Store icon is untouched.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const svg = (name) => fs.readFileSync(path.join(ROOT, `icons/${name}.svg`), 'utf8');
const APPICON = path.join(ROOT, 'native/ios/App/App/Assets.xcassets/AppIcon.appiconset');
const APPICON_DEV = path.join(ROOT, 'native/ios/App/App/Assets.xcassets/AppIconDev.appiconset');
const DEV = process.argv.includes('--dev');
const SPLASH = path.join(ROOT, 'native/ios/App/App/Assets.xcassets/Splash.imageset');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  // size: pixels; round: corner radius as a share of the size (0: square, as Apple wants: it rounds them itself);
  // canvas/bg: a larger picture with the icon in the middle (the launch screen)
  async function render(out, size, { round = 0, canvas = size, bg = 'transparent', dev = false, from = 'logo' } = {}) {
    await page.setViewportSize({ width: canvas, height: canvas });
    // the Dev band: teal, across the bottom fifth, "DEV" in heavy letters (clear of the corners Apple rounds off)
    const band = dev ? `<div style="position:absolute;left:0;right:0;bottom:0;height:${0.21 * size}px;background:linear-gradient(#25a08b,#13705f);
      border-top:${0.012 * size}px solid #8fe3d2;display:grid;place-items:center;font:900 ${0.13 * size}px/1 Helvetica,Arial,sans-serif;
      letter-spacing:${0.03 * size}px;color:#fff;text-shadow:0 ${0.006 * size}px ${0.012 * size}px rgba(0,0,0,.35)">DEV</div>` : '';
    await page.setContent(`<html><body style="margin:0;background:${bg};width:${canvas}px;height:${canvas}px;display:grid;place-items:center">
      <div style="position:relative;width:${size}px;height:${size}px;border-radius:${round * size}px;overflow:hidden;line-height:0${dev ? ';background:linear-gradient(#fff,#ececf1)' : ''}">${svg(dev ? 'mark' : from).replace('<svg ', `<svg width="${size}" height="${size}" ${dev ? 'style="transform:translateY(-9%) scale(.84)" ' : ''}`)}${band}</div></body></html>`);
    await page.screenshot({ path: out, omitBackground: bg === 'transparent' });
    console.log(path.relative(ROOT, out));
  }
  if (DEV) {
    fs.mkdirSync(APPICON_DEV, { recursive: true });
    await render(path.join(APPICON_DEV, 'AppIconDev-1024.png'), 1024, { dev: true, bg: '#fff' });
    fs.writeFileSync(path.join(APPICON_DEV, 'Contents.json'), JSON.stringify({ images: [{ filename: 'AppIconDev-1024.png', idiom: 'universal', platform: 'ios', size: '1024x1024' }], info: { author: 'xcode', version: 1 } }, null, 2));
    await render(path.join(ROOT, 'tests/output/AppIconDev-rounded.png'), 360, { dev: true, round: 0.225 }); // how it looks on the Home Screen
    await browser.close();
    return;
  }
  await render(path.join(ROOT, 'icons/icon-1024.png'), 1024);
  await render(path.join(ROOT, 'icons/icon-512.png'), 512);
  await render(path.join(ROOT, 'icons/icon-192.png'), 192);
  await render(path.join(ROOT, 'icons/apple-touch-icon.png'), 180);
  await render(path.join(ROOT, 'site/apple-touch-icon.png'), 180);
  await render(path.join(ROOT, 'site/img/icon-192.png'), 192, { round: 0.225 });
  await render(path.join(ROOT, 'site/favicon.png'), 48, { round: 0.225, from: 'logo-tiny' });
  await render(path.join(ROOT, 'site/img/icon-64.png'), 90, { from: 'mark' });
  // the website's large sign: cut to the figure, names of its own, the four lines through the poles named (site/play.js turns them)
  let n = 0; fs.writeFileSync(path.join(ROOT, 'site/img/sign.svg'), svg('mark').replace('viewBox="0 0 1024 1024"', 'viewBox="151 99 662 836"').replace(/<linearGradient id="g".*?<\/linearGradient>/, '').replace(/id="([a-z]\w*)"/g, 'id="sign-$1"').replace(/url\(#(\w+)\)/g, 'url(#sign-$1)')
    .replace(/<style>.*?<\/style>/, '').replaceAll('class="b"', 'fill="url(#sign-s)"').replaceAll('class="k"', 'fill="url(#sign-n)"').replace(/<path class="l"/g, () => (++n > 3 ? `<path fill="#fff" data-lon="${(n - 4) * 45}"` : '<path fill="#fff"')));
  if (fs.existsSync(APPICON)) {
    await render(path.join(APPICON, 'AppIcon-1024.png'), 1024, { bg: '#fff' }); // (no see-through layer: the App Store refuses it)
    await render(path.join(APPICON, 'AppIcon-dark-1024.png'), 1024, { from: 'logo-night', bg: '#fff' });
    await render(path.join(APPICON, 'AppIcon-tinted-1024.png'), 1024, { from: 'logo-tinted', bg: '#fff' });
    const one = (filename, value) => ({ ...(value && { appearances: [{ appearance: 'luminosity', value }] }), filename, idiom: 'universal', platform: 'ios', size: '1024x1024' }), xc = { author: 'xcode', version: 1 };
    fs.writeFileSync(path.join(APPICON, 'Contents.json'), JSON.stringify({ images: [one('AppIcon-1024.png'), one('AppIcon-dark-1024.png', 'dark'), one('AppIcon-tinted-1024.png', 'tinted')], info: xc }, null, 2));
    // the launch screen: the app's own empty stand, by day and by night, so the app is simply there (Apple's advice: no logo on it)
    const day = 'splash-2732x2732.png', night = 'splash-dark.png';
    for (const [f, bg] of [[day, '#e8e8ec'], [night, '#0b0b0d']]) { await page.setViewportSize({ width: 2732, height: 2732 }); await page.setContent(`<body style="margin:0;background:${bg}">`); await page.screenshot({ path: path.join(SPLASH, f) }); }
    for (const f of ['splash-2732x2732-1.png', 'splash-2732x2732-2.png']) fs.copyFileSync(path.join(SPLASH, day), path.join(SPLASH, f));
    const files = { '1x': 'splash-2732x2732-2.png', '2x': 'splash-2732x2732-1.png', '3x': day }, dark = { appearances: [{ appearance: 'luminosity', value: 'dark' }] };
    fs.writeFileSync(path.join(SPLASH, 'Contents.json'), JSON.stringify({ images: Object.entries(files).flatMap(([scale, filename]) => [{ idiom: 'universal', filename, scale }, { ...dark, idiom: 'universal', filename: night, scale }]), info: xc }, null, 2));
  }
  await browser.close();
})();
