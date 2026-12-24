// The picture shown when someone shares the website's link: the first screen, without its buttons, with the sign.
//   NODE_PATH="$(npm root -g)" node tools/make_share_picture.cjs
const { chromium } = require('playwright'), path = require('path'), { serve } = require('../tests/serve.cjs');
(async () => {
  const root = path.resolve(__dirname, '..'), server = await serve(root, 8968), browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.goto('http://localhost:8968/site/index.html');
  await page.addStyleTag({ content: '.top, .cta, figcaption { display: none !important; } .hero { padding: 0 !important; height: 630px; } .hero .wrap { height: 100%; } .hero figure { width: 370px !important; } h1 { font-size: 68px !important; }' });
  await page.evaluate(() => document.querySelector('.hero h1').insertAdjacentHTML('beforebegin', '<img src="img/sign.svg" alt="" style="display:block;height:150px;margin:0 0 26px">'));
  await page.waitForTimeout(3000);
  await page.screenshot({ path: path.join(root, 'site/img/share.jpg'), type: 'jpeg', quality: 86 });
  await browser.close(); server.close();
})();
