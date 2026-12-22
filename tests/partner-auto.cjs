// Playing with a partner, Automatic (2026-12-19): aba_dc as a two-piano score whose Solo part rests in bars 13-16 while
// Piano II (the same music an octave lower) plays on. Played as a duet through the fake microphone, Automatic hears the
// partner and the follower listening for every part takes over; the solo part alone never does. The test lets the
// watch hear by sound (pt-test-partner-sound): in the app it also needs the notes to vouch (Listen for notes).
//   NODE_PATH="$(npm root -g)" node tests/partner-auto.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { serve } = require('./serve.cjs');

const ROOT = path.resolve(__dirname, '..');
const ORIGIN = `http://localhost:${process.env.PORT || 8765}`;

// the two-piano score, and the solo part alone (for its recording)
function scores(dir) {
  let x = execFileSync('unzip', ['-p', path.join(__dirname, 'fixtures/aba_dc.mxl'), 'aba_dc.xml']).toString();
  x = x.replace('<part-name>Piano</part-name>', '<part-name>Solo</part-name>');
  const sp = x.match(/<score-part id="P1">[\s\S]*?<\/score-part>/)[0];
  let part = x.match(/<part id="P1">[\s\S]*?<\/part>/)[0];
  const low = part.replace('<part id="P1">', '<part id="P2">').replace(/<octave>(\d)<\/octave>/g, (m, o) => `<octave>${Math.max(1, +o - 1)}</octave>`);
  // the solo rests in bars 13-16
  const solo = part.replace(/<measure number="(\d+)"[\s\S]*?<\/measure>/g, (m, n) => (+n >= 13 ? m.replace(/<pitch>[\s\S]*?<\/pitch>/g, '<rest/>') : m));
  const soloOnly = x.replace(part, solo);
  x = soloOnly.replace(sp, sp + '\n' + sp.replace(/P1/g, 'P2').replace('<part-name>Solo</part-name>', '<part-name>Piano II</part-name>'));
  x = x.replace('</score-partwise>', low + '\n</score-partwise>');
  const duet = path.join(dir, 'aba_dc.musicxml'), alone = path.join(dir, 'solo.musicxml');
  fs.writeFileSync(duet, x);
  fs.writeFileSync(alone, soloOnly);
  const wav = (src, out) => { execFileSync(process.execPath, [path.join(ROOT, 'tools/synth_wav.mjs'), src, out, '90'], { stdio: 'ignore' }); return out; };
  return { xml: duet, duetWav: wav(duet, path.join(dir, 'duet.wav')), soloWav: wav(alone, path.join(dir, 'solo.wav')) };
}

const results = [];
const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  (' + extra + ')' : ''}`);

async function session(dir, xml, wav, label) {
  const ctx = await chromium.launchPersistentContext(path.join(dir, 'profile-' + label), {
    viewport: { width: 820, height: 1180 },
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${wav}%noloop`],
  });
  await ctx.grantPermissions(['microphone'], { origin: ORIGIN });
  const page = ctx.pages()[0] || (await ctx.newPage());
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${ORIGIN}/`);
  await page.evaluate(() => localStorage.setItem('pt-test-partner-sound', '1'));
  await page.waitForFunction(() => document.querySelector('#pageNum').value === '1 / 4');
  await page.setInputFiles('#fileInput', [path.join(__dirname, 'fixtures/aba_dc.pdf'), xml]);
  await page.waitForFunction(() => /Sheet music: 16 measures/.test(document.querySelector('#lessonInfo').textContent), null, { timeout: 30000 });
  const ready = await page.waitForFunction(() => window.pageTurner.partnerReady, null, { timeout: 60000 }).then(() => true, () => false);
  const choice = await page.evaluate(() => window.pageTurner.partnerChoice);
  await page.click('#followBtn');
  await page.waitForFunction(() => window.pageTurner.mode === 'follow', null, { timeout: 20000 });
  // until a partner is heard, or the recording is over (about 70 s)
  const t0 = Date.now();
  let heardAt = null, note = '';
  while (Date.now() - t0 < 85000) {
    const s = await page.evaluate(() => ({ leads: window.pageTurner.partnerLeads, heard: window.pageTurner.partnerHeard, bar: window.pageTurner.followBar }));
    if (s.leads && heardAt === null) {
      heardAt = s.heard;
      if (await page.isHidden('#practiceMenu')) await page.click('#practiceBtn');
      note = await page.textContent('#partnerNote');
      await page.keyboard.press('Escape');
      break;
    }
    await page.waitForTimeout(500);
  }
  const sessionPartner = await page.evaluate(() => window.pageTurner.sessionPartner);
  await page.click('#followBtn');
  await page.waitForFunction(() => window.pageTurner.mode === 'idle', null, { timeout: 15000 }).catch(() => {});
  await ctx.close();
  return { ready, choice, heardAt, note, sessionPartner, errors };
}

(async () => {
  const server = await serve(ROOT);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-partner-auto-'));
  const { xml, duetWav, soloWav } = scores(dir);

  const duet = await session(dir, xml, duetWav, 'duet');
  check('the partner\'s part is ready before Follow, Automatic by default', duet.ready && duet.choice === 'auto');
  check('a duet: Automatic hears the partner, and their follower takes over', duet.heardAt !== null && duet.heardAt !== false, `heard at ${duet.heardAt}`);
  check('the Practice menu says so', /Hearing a partner/.test(duet.note), duet.note);
  check('nothing is learned from that session', duet.sessionPartner === true);
  check('no page errors (duet)', duet.errors.length === 0, duet.errors.join(' | '));

  const solo = await session(dir, xml, soloWav, 'solo');
  check('the solo part alone: no partner heard, the pianist\'s own follower stays in charge', solo.heardAt === null && solo.sessionPartner === false);
  check('no page errors (solo)', solo.errors.length === 0, solo.errors.join(' | '));

  for (const r of results) console.log(r);
  server.close();
  const failed = results.filter((r) => r.startsWith('FAIL')).length;
  console.log(failed ? `${failed} FAILED` : 'all passed');
  process.exit(failed ? 1 : 0);
})();
