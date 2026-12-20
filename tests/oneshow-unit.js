// What the one follower shows (engine/oneshow.js), with a made-up belief: 3 pages of 40 coarse places each.
//   node tests/oneshow-unit.js
import { OneShow } from "../engine/oneshow.js";

const results = [];
const check = (name, ok, extra = "") => results.push(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  (" + extra + ")" : ""}`);

const M = 120;
function belief() {
  const B = { M, page: new Int32Array(M), se: { first: new Int32Array(M), factor: 4 }, pm: new Float64Array(M) };
  for (let c = 0; c < M; c++) B.page[c] = 1 + Math.floor(c / 40);
  B.pageMass = () => { const m = new Map(); for (let c = 0; c < M; c++) m.set(B.page[c], (m.get(B.page[c]) || 0) + B.pm[c]); return m; };
  B.set = (spots) => { B.pm.fill(0); for (const [c, v] of spots) B.pm[c] += v; };
  return B;
}
const est = (c, conf = 0.9) => ({ coarse: c, conf, tempo: 1 });

{ // the belief wavering between two places for 20 s: the page never moves
  const B = belief(), S = new OneShow(B, 1);
  let moved = 0;
  for (let i = 0; i < 40; i++) {
    B.set(i % 2 ? [[10, 0.6], [90, 0.4]] : [[10, 0.4], [90, 0.6]]);
    if (S.step(i * 0.5, est(i % 2 ? 10 : 90)).changed) moved++;
  }
  check("a wavering belief never moves the page", moved === 0 && S.page === 1, `${moved} moves`);
}
{ // the next page: a little before it starts, not on its first place
  const B = belief(), S = new OneShow(B, 1);
  B.set([[20, 0.9], [60, 0.1]]);
  const a = S.step(0, est(20));
  B.set([[36, 0.85], [20, 0.15]]); // 4 coarse places (0.32 s) before page 2: within the lead
  const b = S.step(0.5, est(36));
  check("the next page turns a little before its first bar", a.page === 1 && b.page === 2 && b.changed === "turn", `${a.page} then ${b.page}`);
}
{ // copyStay: a jump to a page whose places have a copy on the page showing counts for staying
  const mk = () => { const B = belief(); const off = new Int32Array(M + 1), list = [];
    for (let c = 0; c < M; c++) { off[c] = list.length; if (B.page[c] === 3) list.push(c - 80); else if (B.page[c] === 1) list.push(c + 80); }
    off[M] = list.length; B.copyOff = off; B.copyList = Int32Array.from(list); return B; };
  const go = (copyStay) => { const B = mk(), S = new OneShow(B, 1, { copyStay }); B.set([[90, 0.8], [10, 0.2]]); let p; for (let i = 0; i <= 4; i++) p = S.step(i * 0.5, est(90)).page; return p; };
  const off = go(false), on = go(true);
  check("copyStay off: the page with more belief is shown", off === 3, `page ${off}`);
  check("copyStay on: the copy on the page showing keeps the page", on === 1, `page ${on}`);
}
{ // sharpOver: a sharper belief 90% sure of a place on another page shows that page at once
  const go = (sharpOver, conf) => { const B = belief(), S = new OneShow(B, 1, { sharpOver }); B.set([[10, 0.6], [90, 0.4]]); return S.step(0, est(10), est(90, conf)).page; };
  check("sharpOver off: the soft belief's page stays", go(0, 0.95) === 1);
  check("sharpOver 0.9: a sharp estimate 95% sure moves the page", go(0.9, 0.95) === 3);
  check("... but not one only 80% sure", go(0.9, 0.8) === 1);
}
{ // a leap two pages away waits dwellFar; one page back waits dwellNear
  const B = belief(), S = new OneShow(B, 3);
  B.set([[10, 0.9]]); // page 1, two pages away
  const seen = [];
  for (let i = 0; i <= 3; i++) seen.push(S.step(i * 0.5, est(10)).page);
  check("a leap two pages back waits 1.2 s", seen.join(",") === "3,3,3,1", seen.join(","));
  const S2 = new OneShow(B, 2);
  const seen2 = [];
  for (let i = 0; i <= 2; i++) seen2.push(S2.step(i * 0.5, est(10)).page);
  check("a page back waits 0.6 s", seen2.join(",") === "2,2,1", seen2.join(","));
}
{ // the pianist's own turn shows at once; the bar is the likeliest place on the page showing
  const B = belief(), S = new OneShow(B, 1);
  S.flipped(3);
  B.set([[85, 0.3], [95, 0.5], [10, 0.2]]);
  const r = S.step(0, est(95));
  check("a flip shows at once", r.page === 3);
  check("the place shown is the likeliest on the page showing", r.coarse === 95 && r.sure, `${r.coarse}`);
  B.set([[10, 0.6], [95, 0.4]]);
  const r2 = S.step(0.5, est(10));
  check("not sure while the likeliest place is on another page", r2.page === 3 && r2.coarse === 95 && !r2.sure);
}

console.log(results.join("\n"));
process.exit(results.some((r) => r.startsWith("FAIL")) ? 1 : 0);
