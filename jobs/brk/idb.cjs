// the iPad cuts the app's connection to its storage (WebKit: "Connection to Indexed Database server lost"): are things still saved afterwards?
const L = require("./lib.cjs"); (async () => { const a = await L.open({ init: () => { const o = indexedDB.open.bind(indexedDB); window.__dbs = []; IDBFactory.prototype.open = function (...x) { const r = o(...x); r.addEventListener("success", () => window.__dbs.push(r.result)); return r; }; } }), p = a.p;
  await L.add(p, [{ name: "one.pdf", buffer: L.pdf({ text: "one", pages: 3 }) }]);
  await p.evaluate(() => { for (const d of window.__dbs) d.close(); }); // (closed from outside: every transaction on it throws from now on, as after the cut)
  await L.add(p, [{ name: "two.pdf", buffer: L.pdf({ text: "two", pages: 2 }) }]); await p.reload(); await p.waitForTimeout(2500);
  const names = await p.evaluate(async () => { const s = await import("./store.js"); return (await s.listMeta()).map((m) => m.name); }); console.log("kept after the cut:", names.join(", "), "| open:", (await L.state(p)).file, a.E.slice(0, 3)); await a.close(); })();
