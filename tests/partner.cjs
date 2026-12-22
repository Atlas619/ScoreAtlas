// Playing with a partner (2026-12-19): a two-piano score where the pianist plays the Solo part offers Automatic (the
// default), Alone and With a partner in the Practice menu; With a partner, Follow listens for both pianos from the start;
// the choice is kept per piece, can change while following, and waits with one hand (tests/partner-auto.cjs: Automatic).
//   NODE_PATH="$(npm root -g)" node tests/partner.cjs   (needs tests/output/scores/warmups_play.wav for the microphone)
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { serve } = require('./serve.cjs');

const ROOT = path.resolve(__dirname, '..');
const ORIGIN = `http://localhost:${process.env.PORT || 8765}`;
const WAV = path.join(__dirname, 'output/scores/warmups_play.wav');

// aba_dc with a second piano part ("Piano II"): the same music a sixth lower, so it holds as many notes as the solo
function twoPianos(dir) {
  let x = execFileSync('unzip', ['-p', path.join(__dirname, 'fixtures/aba_dc.mxl'), 'aba_dc.xml']).toString();
  x = x.replace('<part-name>Piano</part-name>', '<part-name>Solo</part-name>');
  const sp = x.match(/<score-part id="P1">[\s\S]*?<\/score-part>/)[0];
  x = x.replace(sp, sp + '\n' + sp.replace(/P1/g, 'P2').replace('<part-name>Solo</part-name>', '<part-name>Piano II</part-name>'));
  const part = x.match(/<part id="P1">[\s\S]*?<\/part>/)[0];
  const low = part.replace('<part id="P1">', '<part id="P2">').replace(/<octave>(\d)<\/octave>/g, (m, o) => `<octave>${Math.max(1, +o - 1)}</octave>`);
  x = x.replace('</score-partwise>', low + '\n</score-partwise>');
  const file = path.join(dir, 'aba_dc.musicxml');
  fs.writeFileSync(file, x);
  return file;
}

(async () => {
  const server = await serve(ROOT);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-partner-'));
  const xml = twoPianos(dir);
  const ctx = await chromium.launchPersistentContext(path.join(dir, 'profile'), {
    viewport: { width: 820, height: 1180 },
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${WAV}%noloop`],
  });
  await ctx.grantPermissions(['microphone'], { origin: ORIGIN });
  const page = ctx.pages()[0] || (await ctx.newPage());
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const results = [];
  const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  (' + extra + ')' : ''}`);
  const pt = (fn, arg) => page.evaluate(fn, arg);
  const menu = async () => { if (await page.isHidden('#practiceMenu')) await page.click('#practiceBtn'); };
  const pressed = (v) => page.$eval(`#partnerChoice [data-partner="${v}"]`, (b) => b.getAttribute('aria-pressed'));

  await page.goto(`${ORIGIN}/`);
  await page.waitForFunction(() => document.querySelector('#pageNum').value === '1 / 4');
  await menu();
  check('without sheet music, no partner choice', await page.isHidden('#partnerRow'));
  await page.keyboard.press('Escape');

  await page.setInputFiles('#fileInput', [path.join(__dirname, 'fixtures/aba_dc.pdf'), xml]);
  const added = await page.waitForFunction(() => /Sheet music: 16 measures/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 30000 }).then(() => true, () => false);
  check('a two-piano score is added', added);
  await menu();
  check('the Practice menu offers playing with a partner, Automatic first (Solo ticked, Piano II not)', await page.isVisible('#partnerRow') && (await pressed('auto')) === 'true'
    && (await pt(() => window.pageTurner.partnerChoice)) === 'auto' && /Automatic/.test(await page.textContent('#partnerNote')), await page.textContent('#partnerNote'));
  const warmed = await page.waitForFunction(() => window.pageTurner.partnerReady, null, { timeout: 60000 }).then(() => true, () => false);
  check('the partner\'s part is made in the background while idle', warmed);
  await page.click('#partnerChoice [data-partner="partner"]');
  await page.waitForFunction(() => window.pageTurner.partner, null, { timeout: 20000 }).catch(() => {});
  check('With a partner turns it on', (await pt(() => window.pageTurner.partner)) && (await pressed('partner')) === 'true' && /partner's part too/.test(await page.textContent('#partnerNote')));
  check('the Practice button shows something is on', await page.isVisible('#practiceDot'));
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  // accessibility of the open menu with the partner row, light and dark (when AXE points at axe.min.js)
  if (process.env.AXE) {
    const src = fs.readFileSync(process.env.AXE, 'utf8');
    for (const theme of ['light', 'dark']) {
      await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
      await page.waitForTimeout(200);
      const v = await page.evaluate(async (src) => {
        if (!window.axe) eval(src);
        const r = await window.axe.run(document.querySelector('#practiceMenu'), { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } });
        return r.violations.map((x) => x.id + ' ' + x.nodes.map((n) => n.target.join(' ')).join(', '));
      }, src);
      check(`the Practice menu with the partner choice passes accessibility (${theme})`, v.length === 0, v.join(' | '));
    }
    await page.evaluate(() => document.documentElement.removeAttribute('data-theme'));
  }

  await page.click('#handsChoice [data-hand=left]');
  await page.waitForFunction(() => window.pageTurner.hands === 'left', null, { timeout: 15000 }).catch(() => {});
  await menu();
  check('with one hand, the partner choice waits', await page.isDisabled('#partnerChoice [data-partner="alone"]') && /one hand/.test(await page.textContent('#partnerNote')));
  await page.click('#handsChoice [data-hand=both]');
  await page.waitForFunction(() => window.pageTurner.hands === 'both', null, { timeout: 15000 }).catch(() => {});
  await page.keyboard.press('Escape');

  await page.click('#followBtn');
  const started = await page.waitForFunction(() => window.pageTurner.mode === 'follow' && window.pageTurner.sessionPartner && window.pageTurner.partnerLeads, null, { timeout: 20000 }).then(() => true, () => false);
  check('Follow listens for the partner too', started);
  await page.waitForTimeout(2000);
  // the safety: choosing Alone while following puts the pianist's own follower in charge at once, and back
  await menu();
  const live = !(await page.isDisabled('#partnerChoice [data-partner="alone"]'));
  await page.click('#partnerChoice [data-partner="alone"]');
  const aloneNow = await page.waitForFunction(() => !window.pageTurner.partnerLeads, null, { timeout: 5000 }).then(() => true, () => false);
  check('while following, Alone takes over at once', live && aloneNow && /your part only/.test(await page.textContent('#partnerNote')), await page.textContent('#partnerNote'));
  await page.click('#partnerChoice [data-partner="partner"]');
  const back = await page.waitForFunction(() => window.pageTurner.partnerLeads, null, { timeout: 5000 }).then(() => true, () => false);
  check('and With a partner takes over again', back);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1000);
  await page.click('#followBtn');
  await page.waitForFunction(() => window.pageTurner.mode === 'idle', null, { timeout: 15000 }).catch(() => {});

  await page.reload();
  await page.waitForFunction(() => /Sheet music: 16 measures/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 30000 }).catch(() => {});
  await menu();
  check('the choice is kept for the piece after a reload', (await pt(() => window.pageTurner.partner)) && (await pressed('partner')) === 'true');
  await page.click('#partnerChoice [data-partner="alone"]');
  await page.waitForFunction(() => window.pageTurner.partnerChoice === 'alone', null, { timeout: 5000 }).catch(() => {});
  check('Alone turns it off', !(await pt(() => window.pageTurner.partner)) && (await pressed('alone')) === 'true');
  await page.keyboard.press('Escape');
  await page.click('#followBtn');
  const alone = await page.waitForFunction(() => window.pageTurner.mode === 'follow', null, { timeout: 20000 }).then(() => true, () => false);
  await page.waitForTimeout(3000);
  check('then Follow listens for the solo part only', alone && !(await pt(() => window.pageTurner.sessionPartner)) && !(await pt(() => window.pageTurner.partnerLeads)));
  await page.click('#followBtn');
  await page.waitForFunction(() => window.pageTurner.mode === 'idle', null, { timeout: 15000 }).catch(() => {});
  await menu();
  await page.click('#partnerChoice [data-partner="auto"]');
  await page.waitForFunction(() => window.pageTurner.partnerChoice === 'auto', null, { timeout: 5000 }).catch(() => {});
  check('Automatic again', (await pressed('auto')) === 'true' && !(await pt(() => window.pageTurner.partner)));
  // the two-choice menu of the morning kept "true" for With a partner: still With a partner
  const old = await pt(() => { const k = window.pageTurner.key; localStorage.setItem('pt-partner', JSON.stringify({ [k]: true })); return window.pageTurner.partnerChoice; });
  check('a choice kept by the two-choice menu still reads as With a partner', old === 'partner');

  check('no page errors', errors.length === 0, errors.join(' | '));
  for (const r of results) console.log(r);
  await ctx.close();
  server.close();
  const failed = results.filter((r) => r.startsWith('FAIL')).length;
  console.log(failed ? `${failed} FAILED` : 'all passed');
  process.exit(failed ? 1 : 0);
})();
