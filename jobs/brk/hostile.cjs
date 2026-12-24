// the front page under bad conditions: each one opened, everything tapped, errors and dead ends noted
const { chromium } = require("playwright"); const R = process.env.URL || "http://localhost:8932/"; const only = process.argv[2];
const C = {
  "no scripts": { ctx: { javaScriptEnabled: false } },
  "no sound possible": { init: () => { delete window.AudioContext; delete window.webkitAudioContext; } },
  "sound refused": { init: () => { AudioContext.prototype.resume = () => Promise.reject(new Error("NotAllowedError")); HTMLMediaElement.prototype.play = () => Promise.reject(new DOMException("no", "NotAllowedError")); } },
  "no microphone at all": { init: () => { Object.defineProperty(navigator, "mediaDevices", { value: undefined }); } },
  "microphone refused": { init: () => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("no", "NotAllowedError")); } },
  "no microphone plugged in": { init: () => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("no", "NotFoundError")); } },
  "microphone question never answered": { init: () => { navigator.mediaDevices.getUserMedia = () => new Promise(() => {}); } },
  "no storage": { init: () => { Object.defineProperty(window, "localStorage", { get() { throw new DOMException("no", "SecurityError"); } }); } },
  "pictures don't come": { route: ["**/*.{webp,png,svg}", (r) => r.abort()] },
  "recording doesn't come": { route: ["**/*.{m4a,mp3,wav}", (r) => r.abort()] },
  "recording never finishes": { route: ["**/*.{m4a,mp3,wav}", () => {}] },
  "play.js doesn't come": { route: ["**/play.js", (r) => r.abort()] },
  "the ear doesn't come": { route: ["**/ear/**", (r) => r.abort()] },
  "no IntersectionObserver": { init: () => { delete window.IntersectionObserver; } },
  "no pointer capture": { init: () => { Element.prototype.setPointerCapture = () => { throw new DOMException("x", "NotFoundError"); }; } },
};
(async () => { const b = await chromium.launch({ args: ["--use-fake-device-for-media-stream", "--autoplay-policy=user-gesture-required"] });
  await Promise.all(Object.entries(C).filter(([n]) => !only || n.includes(only)).map(async ([name, c]) => { const ctx = await b.newContext({ viewport: { width: 1180, height: 820 }, ...(c.ctx || {}) }), g = await ctx.newPage(), E = new Set(); if (c.init) await g.addInitScript(c.init); if (c.route) await g.route(...c.route);
    g.on("pageerror", (e) => E.add("ERROR " + e.message.slice(0, 160))); g.on("console", (m) => { if (m.type() === "error" && !/ERR_FAILED/.test(m.text())) E.add("console " + m.text().slice(0, 140)); });
    await g.goto(R, { waitUntil: "domcontentloaded" }); await g.waitForTimeout(500); const n = await g.locator("main button:visible").count(), says = [];
    if (name !== "no scripts") for (const sel of ["#demo .listen", "#demo .pause", "#demo .sheet", ".own .btn", ".found button >> nth=2", ".tools button >> nth=0", ".tools button >> nth=1"]) { const l = g.locator(sel).first(); if (!(await l.count())) { says.push(sel + " not there"); continue; } if (!(await l.isVisible())) { says.push(sel + " hidden"); continue; } const before = await l.textContent(); await l.click({ timeout: 3000, force: true }).catch((e) => says.push(sel + " can't be clicked")); await g.waitForTimeout(1200); const after = await l.textContent(); if (sel === ".own .btn" || before !== after) says.push(`${sel}: "${before.trim().slice(0, 24)}" -> "${after.trim().slice(0, 40)}"`); }
    if (await g.locator(".own .caption").count()) says.push("own says: " + (await g.locator(".own .caption").first().textContent()).trim().slice(0, 110));
    await g.screenshot({ path: `h-${name.replace(/\W+/g, "-")}.png`, fullPage: name === "no scripts" }); console.log(`## ${name}: ${n} buttons; ${says.join("; ")}${E.size ? "\n   " + [...E].join("\n   ") : ""}`); await ctx.close(); })); await b.close(); })();
