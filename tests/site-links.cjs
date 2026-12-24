// The website's links and buttons, by where a finger really lands: on every page, at four widths, the middle and the edges of everything
// that can be tapped belong to it and not to something lying over it (2026-12-24: the app button's touch area lay over the whole
// bar, and Practice, Privacy and Support all opened the App Store); every link leads somewhere that exists.
const { chromium, webkit } = require("playwright"), http = require("http"), fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "../site"), TYPES = { html: "text/html", css: "text/css", js: "text/javascript", png: "image/png", webp: "image/webp", jpg: "image/jpeg", svg: "image/svg+xml", m4a: "audio/mp4", mp3: "audio/mpeg", txt: "text/plain" };
const PAGES = fs.readdirSync(ROOT).filter((f) => f.endsWith(".html")), SIZES = [[390, 844], [820, 1180], [1180, 820], [1440, 900]];
let failed = 0; const check = (name, ok, info = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${name}${info ? `  (${info})` : ""}`); if (!ok) failed++; };
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": TYPES[f.split(".").pop()] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); }).listen(0);
  const base = `http://localhost:${srv.address().port}/`, browser = await (process.env.BROWSER === "webkit" ? webkit : chromium).launch(), links = new Set();
  for (const p of PAGES) {
    const bad = [], errors = [];
    for (const [width, height] of SIZES) {
      const page = await browser.newPage({ viewport: { width, height }, reducedMotion: "reduce" });
      page.on("pageerror", (e) => errors.push(String(e))); page.on("response", (r) => { if (r.status() >= 400 && !(p === "404.html")) errors.push(`${r.status()} ${r.url()}`); });
      await page.goto(base + p); await page.waitForTimeout(300);
      const got = await page.evaluate(async () => {
        const out = { bad: [], links: [], wide: document.documentElement.scrollWidth > innerWidth + 1 };
        for (const el of document.querySelectorAll("a[href], button, summary, input, label, [role=button]")) {
          if (el.tagName === "A") out.links.push(el.href);
          if (el.disabled || el.matches(".wk, .bk") /* (black keys lie over white ones) */ || !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) || (el.className + "").includes("skip")) continue;
          const fixed = el.closest(".top"); if (!fixed) el.scrollIntoView({ block: "center", behavior: "instant" });
          await new Promise((r) => requestAnimationFrame(r));
          for (const b of el.getClientRects()) { if (b.width < 4 || b.height < 4) continue;
            for (const [fx, fy] of [[.5, .5], [.12, .5], [.88, .5], [.5, .2], [.5, .8]]) {
              const x = b.left + b.width * fx, y = b.top + b.height * fy; const cut = el.closest(".crop")?.getBoundingClientRect(); // (a frame may reach past the picture's edge, which cuts it off)
              if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight || (cut && y < cut.top)) continue;
              const hit = document.elementFromPoint(x, y); if (hit && (el.contains(hit) || (el.tagName === "INPUT" && hit.contains(el)) || el.control === hit)) continue;
              out.bad.push(`"${(el.textContent || el.ariaLabel || el.id).trim().slice(0, 24)}" is under ${hit ? (hit.closest("a,button") || hit).outerHTML.slice(0, 60) : "nothing"}`); break;
            } }
        }
        return out;
      });
      got.bad.forEach((b) => bad.push(`${width}: ${b}`)); got.links.forEach((l) => links.add(l)); if (got.wide) bad.push(`${width}: wider than the screen`);
      await page.close();
    }
    check(`${p}: everything can be tapped where it is`, !bad.length, [...new Set(bad)].slice(0, 6).join("; "));
    check(`${p}: no errors`, !errors.length, errors.slice(0, 3).join("; "));
  }
  // the bar at the top, clicked for real
  const page = await browser.newPage({ viewport: { width: 1180, height: 820 } });
  await page.route("https://**", (r) => r.fulfill({ status: 200, contentType: "text/html", body: "elsewhere" }));
  for (const [name, want] of [["Practice", /#practice$/], ["Privacy", /#privacy$|privacy\.html$/], ["Support", /support\.html$/], ["Get the app", /^https:\/\/apps\.apple\.com\//]]) for (const p of ["", "privacy.html"]) {
    await page.goto(base + p); const b = await page.locator(".top nav a", { hasText: name }).boundingBox();
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await page.waitForTimeout(400);
    check(`${name} on ${p || "the front page"} leads to its own place`, want.test(page.url()), page.url().replace(base, "/"));
  }
  const gone = []; for (const l of links) if (l.startsWith(base)) { const [f, id] = l.slice(base.length).split("#"), file = path.join(ROOT, f || "index.html"); if (!fs.existsSync(file) || (id && !fs.readFileSync(file, "utf8").includes(`id="${id}"`))) gone.push(l.slice(base.length)); }
  check("every link within the site leads somewhere", !gone.length, gone.join(", ")); if (process.env.OUT) console.log([...links].filter((l) => !l.startsWith(base)).join("\n"));
  await browser.close(); srv.close(); console.log(failed ? `${failed} FAILED` : "all passed"); process.exit(failed ? 1 : 0);
})();
