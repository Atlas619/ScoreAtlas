// safari.mjs UDID KIND OUT: the real Safari in the simulator (safaridriver): the live website and web app, scrolled and looked at, with what goes wrong written down
import fs from "node:fs"; import { execFileSync } from "node:child_process";
const [ud, kind, out] = process.argv.slice(2), at = "http://localhost:4444", sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const wd = async (m, p, b) => { const r = await fetch(at + p, { method: m, headers: { "content-type": "application/json" }, body: b && JSON.stringify(b) }), j = await r.json(); if (j.value?.error) throw Error(p + ": " + j.value.error + " " + j.value.message); return j.value; };
let s; for (let i = 1; !s; i++) try { s = await wd("POST", "/session", { capabilities: { alwaysMatch: { browserName: "Safari", platformName: "iOS", "safari:useSimulator": true, "safari:deviceUDID": ud } } }); } catch (e) { console.log("no session yet:", String(e.cause || e).slice(0, 160)); if (i > 8) throw e; await sleep(20000); } // (the driver and the simulator's Safari need time)
const P = "/session/" + s.sessionId;
const js = (script, ...args) => wd("POST", P + "/execute/sync", { script, args }), shot = (n) => execFileSync("xcrun", ["simctl", "io", ud, "screenshot", `${out}/${kind}-${n}.png`], { stdio: "ignore" });
console.log(kind, JSON.stringify(s.capabilities).slice(0, 300)); const report = {};
try {
  await wd("POST", P + "/url", { url: "https://atlas619.com/" }); await sleep(5000); shot("site-0");
  report.site = await js("return { ua: navigator.userAgent, w: innerWidth, h: innerHeight, page: document.documentElement.scrollHeight, wide: document.documentElement.scrollWidth - innerWidth, timeline: CSS.supports('animation-timeline: view()'), schola: document.fonts.check('20px Schola'), live: !!document.querySelector('.live'), bar: document.querySelector('.live')?.textContent.match(/Bar \\d+/)?.[0] }");
  const H = report.site.page - report.site.h;
  for (let i = 1; i <= 12; i++) { await js("scrollTo({ top: arguments[0], behavior: 'instant' })", Math.round(H * i / 12)); await sleep(1500); shot(`site-${i}`); }
  for (const [n, y] of [["half", .25], ["most", .6]]) { await js("scrollTo({ top: innerHeight * arguments[0], behavior: 'instant' })", y); await sleep(900); shot("open-" + n); }
  // what a finger would hit in the middle of each button at the top, and where it leads (WebDriver's own tap ends as a long press on iPadOS 26: it opens a preview)
  report.links = []; const top = async (page, n) => { await wd("POST", P + "/url", { url: "https://atlas619.com/" + page }); await sleep(2500); const hit = await js("const a = document.querySelector(`.top nav a:nth-child(${arguments[0]})`); if (!a) return null; const r = a.getBoundingClientRect(), e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); const o = [a.textContent.trim(), Math.round(r.width) + 'x' + Math.round(r.height), a === e || a.contains(e)]; a.click(); return o", n); await sleep(2500); report.links.push([page || "front", ...(hit || ["none"]), await wd("GET", P + "/url"), await js("return Math.round(scrollY)")]); };
  if (kind === "pad") for (const page of ["", "privacy.html"]) for (const n of [1, 2, 3, 4]) await top(page, n); // (tapped as a finger would: what opens)
  for (const page of ["privacy", "support", "terms", "open-source", "no/such/page"]) { await wd("POST", P + "/url", { url: "https://atlas619.com/" + page + (page.includes("/") ? "" : ".html") }); await sleep(2500); shot("page-" + page.replace(/\//g, "-")); }
  await wd("POST", P + "/url", { url: "https://atlas619.github.io/ScoreAtlas/" }); await sleep(12000); shot("app-0");
  report.app = await js("return { page: document.querySelector('#pageNum')?.value, w: innerWidth, h: innerHeight, wide: document.documentElement.scrollWidth - innerWidth, version: window.pageTurner && Object.keys(window.pageTurner).length }");
  for (const id of ["#practiceBtn", "#libraryBtn", "#markBtn", "#viewBtn", "#helpBtn"]) { await js("document.querySelector(arguments[0])?.click()", id); await sleep(1500); shot("app-" + id.slice(1)); await js("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); if (document.querySelector('#markDone')?.offsetParent) document.querySelector('#markDone').click()"); await sleep(600); }
} catch (e) { report.error = String(e); shot("error"); }
fs.writeFileSync(`${out}/${kind}.json`, JSON.stringify(report, null, 1)); console.log(JSON.stringify(report)); await wd("DELETE", P).catch(() => {});
