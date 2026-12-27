// Every screen on small and large iPhones and on iPads, upright and on its side: nothing outside the screen, no text cut off, no button under another.
const { chromium } = require("playwright"), path = require("path"), { serve, still } = require("./serve.cjs");
const PORT = process.env.PORT || 8765, SIZES = [[320, 568], [375, 667], [430, 932], [568, 320], [667, 375], [744, 1133], [820, 1180], [1180, 820]];
const SCREENS = [["library", "#libraryBtn"], ["piece", "#helpBtn"], ["more", "#viewBtn"], ["help", "#openHelp"], ["settings", "#openSettings"], ["history", "#historyBtn"], ["practice", "#practiceBtn"], ["hearing the music", "#hearBtn"], ["loop", "#loopBtn"], ["metronome", "#openMetro"]];
// (runs in the page) what is wrong with what shows now
const look = () => {
  const W = innerWidth, H = innerHeight, out = [], open = document.querySelector(".panel:not([hidden]), .view-menu:not([hidden])");
  for (const e of document.querySelectorAll("button, input, select, h2, h3, p, label, summary, a")) {
    if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const r = e.getBoundingClientRect(), name = `${e.id ? "#" + e.id : e.tagName.toLowerCase()} “${(e.textContent || e.getAttribute("aria-label") || "").trim().slice(0, 30)}”`;
    if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > H) continue;
    let swipes = false, y = (r.top + r.bottom) / 2, gone = false; // in a row that scrolls sideways; scrolled out of its panel
    for (let up = e.parentElement; up; up = up.parentElement) { const o = getComputedStyle(up), b = up.getBoundingClientRect(); if (/auto|scroll/.test(o.overflowX) && up.scrollWidth > up.clientWidth + 1) swipes = true; if (o.overflowY !== "visible" && (y < b.top || y > b.bottom)) gone = true; }
    if (gone) continue;
    if (!swipes && r.right > 0 && r.left < W && (r.left < -1 || r.right > W + 1)) out.push(`${name} is outside the screen`);
    const inside = e.closest(".panel, .floatbar"); if (inside && !swipes) { const b = inside.getBoundingClientRect(); if (r.left < b.left - 1 || r.right > b.right + 1) out.push(`${name} hangs over the edge of its panel`); }
    const css = getComputedStyle(e); if (e.tagName !== "INPUT" && e.clientWidth && e.scrollWidth > e.clientWidth + 1 && !/visible|auto|scroll/.test(css.overflowX) && css.textOverflow !== "ellipsis") out.push(`${name} is cut off`);
    if (e.tagName === "BUTTON" && !swipes && r.top >= 0 && r.bottom <= H && (!open || open.contains(e))) {
      const over = document.elementFromPoint((Math.max(r.left, 0) + Math.min(r.right, W)) / 2, y);
      if (over && !e.contains(over) && !over.contains(e) && !over.closest(".panel-head, .actions") && over.closest(".floatbar, button")) out.push(`${name} lies under ${over.id || over.className.baseVal || over.className || over.tagName}`);
    }
  }
  if (document.documentElement.scrollWidth > W) out.push("the page is wider than the screen");
  return out;
};
(async () => {
  const server = await serve(path.join(__dirname, "..")), browser = await chromium.launch(); let bad = 0;
  for (const [width, height] of SIZES) {
    const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true }), page = await ctx.newPage(), errors = []; await page.addInitScript(() => localStorage.setItem("pt-test-sample", "1")); // (with its sheet music)
    page.on("pageerror", (e) => errors.push(`error: ${e.message}`));
    await page.goto(`http://localhost:${PORT}/`); await page.waitForFunction(() => document.querySelector("#pageNum").value === "1 / 4" && /Sheet music: 64 measures/.test(document.querySelector("#lessonInfo").textContent));
    const check = async (name) => { await still(page); const l = [...new Set([...(await page.evaluate(look)), ...errors.splice(0)])]; if (l.length) { bad += l.length; for (const x of l.slice(0, 6)) console.log(`FAIL  ${width}x${height}, ${name}: ${x}`); } return !l.length; };
    const click = (q) => page.evaluate((s) => document.querySelector(s).click(), q); let good = 0, all = 1;
    await page.waitForTimeout(500); if (await check("the page")) good++;
    for (const [name, button] of SCREENS) {
      await click(button); await page.waitForTimeout(450); all++; let ok = await check(name);
      await page.evaluate(() => document.querySelectorAll(".panel:not([hidden]) details").forEach((d) => (d.open = true)));
      for (let i = 0; i < 30; i++) { // ... down to its end
        const more = await page.evaluate(() => { const e = [...document.querySelectorAll(".panel:not([hidden])")].flatMap((x) => [x, ...x.querySelectorAll("*")]).find((x) => x.scrollHeight > x.clientHeight + 5 && /auto|scroll/.test(getComputedStyle(x).overflowY)); if (!e) return false; const y = e.scrollTop; e.scrollTop += e.clientHeight * 0.8; return e.scrollTop > y; });
        if (!more) break; ok = (await check(name)) && ok; }
      if (ok) good++; if (/hear|loop/.test(name)) await click(button); // (off again)
      if (name !== "metronome") { await page.keyboard.press("Escape"); await page.waitForTimeout(250); }
    }
    for (const dock of ["top", "bottom", "left", "right"]) { // marking, with the metronome still open
      await click("#markBtn"); await page.waitForTimeout(300); for (let i = 0; i < 4 && (await page.evaluate(() => document.querySelector("#markBar").dataset.dock)) !== dock; i++) { await click("#markGrip"); await page.waitForTimeout(300); }
      all++; if (await check(`marking, toolbar ${dock}`)) good++; await click("#markBtn"); await page.waitForTimeout(250);
    }
    console.log(`${good === all ? "PASS" : "FAIL"}  ${width}x${height}: ${good} of ${all} screens fit`); await ctx.close();
  }
  await browser.close(); server.close(); process.exit(bad ? 1 : 0);
})();
